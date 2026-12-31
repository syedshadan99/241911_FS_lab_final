const os = require("node:os");
const { mkdirSync, writeFileSync } = require("node:fs");
const { login } = require("./rehearsal.cjs");
const base = process.env.BASE_URL || "http://127.0.0.1:3000";
const seed = 7741;
const clients = 20;
const now = () => new Date().toISOString();

// One writer per fixture. A lost response cannot cascade into stale later writes.
function workload(prefix) {
  let state = seed;
  const pick = (n) => (state = (state * 16807) % 2147483647) % n;
  return Array.from({ length: clients }, (_, client) => {
    const name = (i) => prefix + "-" + client + "-" + i;
    const ops = Array.from({ length: 6 }, (_, i) => ({
      kind: "decision",
      dive: name(i),
      body: { key: "wait-" + client + "-" + i, action: "wait", version: 1 },
    }));
    ops.push({
      kind: "conflict",
      dive: name(0),
      body: { key: "stale-" + client, action: "wait", version: 0 },
    });
    while (ops.length < 50) ops.push({ kind: "read", dive: name(pick(6)) });
    for (let i = ops.length - 1; i > 0; i--) {
      const j = pick(i + 1);
      [ops[i], ops[j]] = [ops[j], ops[i]];
    }
    return ops.map((op, index) => ({ client, index, ...op }));
  });
}

async function sample(token, op) {
  const result = { ...op, at: now(), node: "unknown", status: 0 };
  const start = performance.now();
  try {
    const res = await fetch(base + "/api/dive/" + op.dive, {
      method: op.body ? "POST" : "GET",
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
      },
      body: op.body && JSON.stringify(op.body),
      signal: AbortSignal.timeout(5000),
    });
    result.node = res.headers.get("x-node") || "unknown";
    result.requestId = res.headers.get("x-request-id");
    result.status = res.status;
    const text = await res.text();
    result.ms = performance.now() - start;
    const data = JSON.parse(text);
    result.version = data.version;
    if (op.kind === "journal") {
      result.bytes = Buffer.byteLength(text);
      result.events = data;
    }
  } catch (error) {
    result.ms ??= performance.now() - start;
    result.error = error.name;
  }
  return result;
}

function summarize(samples, elapsedMs) {
  const tally = (key) =>
    Object.fromEntries(
      [...new Set(samples.map((s) => s[key]))].map((v) => [
        v,
        samples.filter((s) => s[key] === v).length,
      ]),
    );
  function latency(kind) {
    const times = samples
      .filter((s) => !s.unexpected && s.kind === kind)
      .map((s) => s.ms)
      .sort((a, b) => a - b);
    const percentile = (p) => times[Math.ceil(times.length * p) - 1] ?? null;
    return { n: times.length, p50ms: percentile(0.5), p95ms: percentile(0.95) };
  }
  const reads = latency("read");
  const unexpected = samples.filter((s) => s.unexpected).length;
  return {
    elapsedMs,
    operationsPerSecond: (samples.length * 1000) / elapsedMs,
    mix: tally("kind"),
    byNode: tally("node"),
    byStatus: tally("status"),
    reads,
    decisions: latency("decision"),
    deliberate409: samples.filter((s) => s.kind === "conflict" && !s.unexpected)
      .length,
    timeouts: samples.filter((s) => s.error === "TimeoutError").length,
    unexpected,
    withinTarget:
      reads.n > 0 && reads.p95ms < 500 && unexpected / samples.length < 0.01,
  };
}

async function reconcile(token, sampleRow) {
  const { dive, body, unexpected } = sampleRow;
  const journal = () =>
    sample(token, { kind: "journal", dive: dive + "/events" });
  const first = await journal();
  const committed =
    Array.isArray(first.events) && first.events.some((e) => e.key === body.key);
  let retry;
  if (unexpected) retry = await sample(token, { kind: "decision", dive, body });
  const final = retry ? await journal() : first;
  const events = Array.isArray(final.events) ? final.events : [];
  const [initial, event] = events;
  const ok =
    events.length === 2 &&
    initial.key === "setup" &&
    event.version === 2 &&
    event.key === body.key &&
    event.actor === "pilot" &&
    event.command.action === "wait" &&
    event.command.version === 1 &&
    (unexpected || event.requestId === sampleRow.requestId) &&
    (!retry || (retry.status === 201 && retry.version === 2));
  return {
    dive,
    key: body.key,
    acknowledged: !unexpected,
    beforeRetry: Array.isArray(first.events)
      ? committed
        ? "committed"
        : "absent"
      : "unknown",
    retry,
    ok,
    seq: event?.seq,
    at: event?.at,
    requestId: event?.requestId,
    release: event?.release,
    manifestId: event?.manifestId,
    modelId: event?.modelId,
    rows: events.length,
    bytes: final.bytes || 0,
  };
}

async function measureClient(token, ops, samples) {
  const versions = new Map();
  for (const op of ops) {
    const row = await sample(token, op);
    const expected = versions.get(op.dive) ?? 1;
    if (op.kind === "read")
      row.unexpected =
        row.status !== 200 ||
        (expected ? row.version !== expected : ![1, 2].includes(row.version));
    if (op.kind === "decision") {
      row.unexpected = row.status !== 201 || row.version !== 2;
      versions.set(op.dive, row.unexpected ? 0 : 2);
    }
    if (op.kind === "conflict")
      row.unexpected = row.status !== 409 || Boolean(row.error);
    samples.push(row);
  }
}

async function run(mode = "healthy", exercise = (measure) => measure()) {
  const token = await login("pilot");
  const prefix = "load-" + Date.now().toString(36);
  const plan = workload(prefix);
  const report = {
    mode,
    prefix,
    seed,
    clients,
    started: now(),
    hardware: {
      cpu: os.cpus()[0]?.model,
      logicalCpus: os.cpus().length,
      memoryBytes: os.totalmem(),
      platform: os.platform(),
      node: process.version,
    },
    warm: [],
    samples: [],
    journal: [],
    incident: {},
  };
  const directory = "docs/evidence";
  mkdirSync(directory, { recursive: true });
  try {
    await Promise.all(
      plan.map(async (ops) => {
        for (const { dive } of ops.filter((op) => op.kind === "decision")) {
          const row = await sample(token, {
            dive,
            body: { action: "launch", key: "setup", version: 0 },
          });
          if (row.status !== 201 || row.version !== 1)
            throw Error("Launch fixture failed for " + dive);
        }
      }),
    );
    await Promise.all(
      plan.map(async (ops) => {
        for (const op of ops.filter((o) => o.kind === "decision").slice(0, 5)) {
          const row = await sample(token, { dive: op.dive, kind: "warm" });
          report.warm.push(row);
          if (row.status !== 200 || row.version !== 1)
            throw Error("Warm read failed for " + op.dive);
        }
      }),
    );
    await exercise(async () => {
      report.measurementStart = now();
      const start = performance.now();
      await Promise.all(
        plan.map((ops) => measureClient(token, ops, report.samples)),
      );
      const elapsed = performance.now() - start;
      report.measurementEnd = now();
      report.summary = summarize(report.samples, elapsed);
    }, report);
    await Promise.all(
      plan.map(async (_, client) => {
        for (const row of report.samples.filter(
          (s) => s.kind === "decision" && s.client === client,
        ))
          report.journal.push(await reconcile(token, row));
      }),
    );
    report.summary.reconciled = report.journal.filter((j) => j.ok).length;
    report.summary.committedBeforeRetry = report.journal.filter(
      (j) => j.beforeRetry === "committed",
    ).length;
    report.summary.journalRows = report.journal.reduce(
      (total, j) => total + j.rows,
      0,
    );
    report.summary.journalJsonBytes = report.journal.reduce(
      (total, j) => total + j.bytes,
      0,
    );
    console.log(report.summary);
    if (
      report.summary.reconciled !== 120 ||
      (mode === "healthy" && !report.summary.withinTarget)
    )
      process.exitCode = 1;
  } finally {
    report.finished = now();
    writeFileSync(
      directory + "/load-" + mode + ".json",
      JSON.stringify(report, null, 2) + "\n",
    );
  }
}

module.exports = { workload, summarize, run };
if (require.main === module) run();
