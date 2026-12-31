const { test, before } = require("node:test");
const assert = require("node:assert/strict");
const { login, field } = require("../../scripts/rehearsal.cjs");
const { replay } = require("../../scripts/replay.cjs");
const base = process.env.BASE_URL || "http://127.0.0.1:3000",
  prefix = "it-" + Date.now();
const creds = {};
before(async () => {
  for (const role of ["pilot", "relay", "scientist"])
    creds[role] = await login(role);
});
const path = (suffix = "") => "/api/dive/" + prefix + suffix;
const command = (action, version = 0, extra = {}) => ({
  action,
  version,
  key: "cmd" + version,
  ...extra,
});
async function call(url, body, role = "pilot", expected = body ? 201 : 200) {
  const res = await fetch(base + url, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: "Bearer " + creds[role],
      "Content-Type": "application/json",
    },
    body: body && JSON.stringify(body),
  });
  const data = await res.json();
  assert.ok(res.headers.get("x-request-id"));
  assert.ok(res.headers.get("x-node"));
  assert.equal(res.status, expected, JSON.stringify(data).slice(0, 160));
  if (!res.ok) {
    assert.equal(res.headers.get("x-request-id"), data.requestId);
    assert.equal(data.statusCode, expected);
  }
  return data;
}
test("missing credentials and forbidden actor", async () => {
  await call(path(), null, "invalid", 401);
  await call(path(), command("launch"), "relay", 403);
  assert.equal((await call(path())).version, 0);
});
test("expired JWT returns clear 401 message", async (t) => {
  if (!process.env.JWT_SECRET) {
    t.skip("JWT_SECRET not set in test environment");
    return;
  }
  const jwt = require("jsonwebtoken");
  const now = Math.floor(Date.now() / 1000);
  const expired = jwt.sign(
    { iat: now - 3600, exp: now - 60 },
    process.env.JWT_SECRET,
    {
      algorithm: "HS256",
      issuer: "nereid",
      audience: "console",
      subject: "pilot",
    },
  );
  const res = await fetch(base + path(), {
    headers: { Authorization: "Bearer " + expired },
  });
  const data = await res.json();
  assert.equal(res.status, 401);
  assert.equal(data.message, "Session expired. Sign in again.");
  assert.equal(res.headers.get("x-request-id"), data.requestId);
});
test("strict dto and dive and version syntax", async () => {
  for (const bad of [
    { extra: true },
    { packet: "B" },
    { outcome: null },
    { outcome: "lost" },
    { version: "0" },
    { key: "" },
  ]) {
    await call(path(), command("launch", 0, bad), "pilot", 400);
  }
  for (const tail of ["?at=1", "?at=-1", "?at=", "?at=0.0", "?at=0&at=0", "X"])
    await call(path(tail), null, "pilot", 400);
  assert.deepEqual(await call(path("/events")), []);
});
test("served forecast matches independently evaluated logistic equation", async () => {
  const m = await call("/api/mission");
  const [b, n, t, r] = m.model.w;
  for (const w of m.windows)
    assert.ok(
      Math.abs(
        w.p -
          1 /
            (1 +
              Math.exp(
                -(
                  b +
                  (n * w.noise) / 100 +
                  (t * w.turbulence) / 100 +
                  (r * w.range) / 25
                ),
              )),
      ) < 1e-12,
    );
});
test("racing first launches and subsequent commands commit exactly once", async () => {
  const url = path("-race");
  for (const [version, action] of [
    [0, "launch"],
    [1, "wait"],
  ]) {
    const codes = await Promise.all(
      ["left", "right"].map(async (key) => {
        const r = await fetch(base + url, {
          method: "POST",
          headers: {
            Authorization: "Bearer " + creds.pilot,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(
            command(action, version, { key: key + version }),
          ),
        });
        await r.text();
        return r.status;
      }),
    );
    assert.deepEqual(codes.sort(), [201, 409]);
  }
  assert.equal((await call(url + "/events")).length, 2);
});
test("unknown packet, not held and no extra payloads. Rejections do not consume keys", async () => {
  const url = path("-validation");
  await call(url, command("launch"));
  for (const [packet, status] of [
    ["BOGUS", 400],
    ["B", 409],
    [undefined, 400],
  ])
    await call(url, command("send", 1, { packet }), "pilot", status);
  await call(url, command("send", 1, { packet: "TX" }));
  await call(url, command("resolve", 2), "relay", 400);
  await call(url, command("wait", 2), "pilot", 409);
  assert.equal((await call(url)).version, 2);
});
test("original command and receipt response replay verbatim after later writes", async () => {
  const url = path("-retry"),
    send = command("send", 1, { packet: "TX" }),
    receipt = command("resolve", 2, { outcome: "lost" });
  await call(url, command("launch"));
  const sent = await call(url, send);
  assert.equal(sent.energy, 16);
  const lost = await call(url, receipt, "relay");
  await call(url, command("wait", 3));
  assert.deepEqual(await call(url, send), sent);
  assert.deepEqual(await call(url, receipt, "relay"), lost);
  await call(url, { ...send, packet: "LOG" }, "pilot", 409);
  await call(url, { ...receipt, outcome: "received" }, "relay", 409);
  await call(url, { ...receipt, key: "new" }, "relay", 409);
  assert.equal((await call(url + "/events")).length, 4);
});
test("previews are isolated, validate identifiers and report changes", async () => {
  const url = path("-preview");
  await call(url, command("launch"));
  for (const input of [
    { probabilities: { W4: 1 } },
    { probabilities: { W8: 0 } },
    { forecast: "constant" },
    { bonuses: { Trace: 80 } },
    { removeWindows: ["W6"] },
  ]) {
    const result = await call(url + "/preview", input, "scientist");
    assert.equal(result.sourceVersion, 1);
    assert.ok(result.preview.choices.length);
    assert.notEqual(result.delta, 0);
  }
  for (const input of [
    { probabilities: { W3: 2 } },
    { removeWindows: ["no"] },
    { bonuses: { wrong: 1 } },
  ])
    await call(url + "/preview", input, "relay", 400);
  assert.equal((await call(url + "/events")).length, 1);
});
test("historical cache isolation, receipt boundary, replay and immutable publication", async () => {
  const name = prefix + "-field",
    url = path("-field");
  await field(require("../../data/drift.json"), name);
  for (const v of [20, 0, 7, 13, 2, 7, 13, 20]) {
    const data = await call(url + "?at=" + v);
    assert.equal(data.version, v);
    assert.equal(data.science.verdict, v < 13 ? "Insufficient" : "Delayed");
  }
  const cut = await call(url + "/export?at=2");
  assert.equal(cut.events.length, 2);
  assert.equal(cut.state.phase, "InTransit");
  assert.equal(cut.state.energy, 16);
  assert.equal(cut.state.receipts.length, 0);
  assert.deepEqual(replay(cut), cut.state);
  assert.equal((await call(url + "/analysis?omit=M")).verdict, "Insufficient");
  const all = await call(url + "/export");
  assert.equal(all.state.score.total, 107);
  assert.equal(all.state.energy, 0);
  assert.equal(all.state.science.verdict, "Delayed");
  assert.deepEqual(replay(all), all.state);
  assert.equal(
    all.events.some((e) => e.response || e.token),
    false,
  );
  await call(url, command("publish", 20), "scientist", 409);
  all.events[3].snapshot.energy++;
  assert.throws(() => replay(all), /Divergence at v4/);
});
