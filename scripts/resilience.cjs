const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { writeFileSync } = require("node:fs");
const { setTimeout: pause } = require("node:timers/promises");
const { login } = require("./rehearsal.cjs");
const commands = require("../data/drift.json");
const base = process.env.BASE_URL || "http://127.0.0.1:3000";
const id = "resilience-" + Date.now();
const path = "/api/dive/" + id;
const evidence = { id, samples: [], deltas: [] };
const compose = (...args) =>
  execFileSync("docker", ["compose", ...args], { encoding: "utf8" });

function metrics() {
  const script =
    "fetch('http://127.0.0.1:3000/metrics').then(r=>r.text()).then(t=>console.log(t))";
  const totals = { hit: 0, miss: 0, offline: 0 };
  for (const replica of ["east", "west"]) {
    const output = compose("exec", "-T", replica, "node", "-e", script);
    for (const [, kind, value] of output.matchAll(
      /nereid_cache_reads_total\{result="(hit|miss|offline)"\} (\d+)/g,
    ))
      totals[kind] += Number(value);
  }
  return totals;
}

async function stopped(service, check) {
  try {
    compose("stop", "-t", "5", service);
    await check();
  } finally {
    compose("start", service);
    for (let i = 0; i < 40; i++) {
      if (compose("ps", "--status", "running", service).includes("(healthy)"))
        break;
      if (i === 39) throw Error(service + " failed to recover");
      await pause(500);
    }
  }
}

async function run() {
  assert.match(base, /^http:\/\/127\.0\.0\.1:\d+$/);
  const tokens = {
    pilot: await login("pilot"),
    relay: await login("relay"),
    scientist: await login("scientist"),
  };
  async function call(
    label,
    url = path,
    body,
    role = "pilot",
    status = body ? 201 : 200,
  ) {
    const at = new Date().toISOString(),
      start = performance.now();
    const res = await fetch(base + url, {
      headers: {
        Authorization: "Bearer " + tokens[role],
        "Content-Type": "application/json",
      },
      method: body ? "POST" : "GET",
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(8000),
    });
    const raw = await res.text();
    const ms = performance.now() - start;
    const data =
      raw.startsWith("{") || raw.startsWith("[") ? JSON.parse(raw) : {};
    const node = res.headers.get("x-node");
    evidence.samples.push({
      label,
      at,
      ms,
      node,
      release: res.headers.get("x-release"),
      requestId: res.headers.get("x-request-id"),
      status: res.status,
      version: data.version,
      energy: data.energy,
      phase: data.phase,
      score: data.score?.total,
      verdict: data.science?.verdict,
    });
    assert.equal(res.status, status, label);
    assert.ok(node, label);
    return data;
  }
  function send(version) {
    const cmd = commands[version];
    const role =
      cmd.action === "publish"
        ? "scientist"
        : cmd.action === "resolve"
          ? "relay"
          : "pilot";
    return call(
      cmd.action,
      path,
      { ...cmd, version, key: "c" + version },
      role,
    );
  }
  let counters = metrics();
  async function read(label, version, kind) {
    const data = await call(label);
    assert.equal(data.version, version);
    const after = metrics(),
      delta = { label };
    for (const key of Object.keys(counters))
      delta[key] = after[key] - counters[key];
    evidence.deltas.push(delta);
    counters = after;
    assert.ok(delta[kind] >= 1, label + " expected " + kind);
  }
  await send(0);
  await read("cold", 1, "miss");
  await read("warm", 1, "hit");
  await send(1);
  await read("after send", 2, "miss");
  await stopped("cache", async () => {
    await send(2);
    await read("offline", 3, "offline");
  });
  await read("reconnected", 3, "miss");
  await read("rewarmed", 3, "hit");
  await stopped("db", async () => {
    await call("database offline health", "/health", undefined, "pilot", 503);
    await pause(200);
    await call("database offline warm read", path, undefined, "pilot", 503);
  });
  await call("database recovered", "/health");
  const rows = await call("journal after restart", path + "/events");
  assert.deepEqual(
    rows.map((e) => e.key),
    ["c0", "c1", "c2"],
  );
  let published;
  for (let v = 3; v < commands.length; v++) published = await send(v);
  assert.equal(published.phase, "Published");
  assert.equal(published.score.total, 107);
  assert.equal(published.science.verdict, "Delayed");
  const nodes = new Set();
  for (let i = 0; i < 10 && nodes.size < 2; i++) {
    const result = await call(
      "historical publication",
      path + "?at=" + commands.length,
    );
    assert.deepEqual(result, published);
    nodes.add(evidence.samples.at(-1).node);
  }
  assert.deepEqual(nodes, new Set(["east", "west"]));
  const final = await call("final journal", path + "/events");
  assert.deepEqual(
    final.map((e) => e.key),
    commands.map((c, i) => "c" + i),
  );
  evidence.journal = final.map(({ requestId, key, version, actor }) => ({
    requestId,
    key,
    version,
    actor,
  }));
  evidence.verified = true;
  console.log(id, evidence.deltas, "Both replicas verified");
}
run().finally(() =>
  writeFileSync(
    "docs/evidence/resilience.json",
    JSON.stringify(evidence, null, 2) + "\n",
  ),
);
