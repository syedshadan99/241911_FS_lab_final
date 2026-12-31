const { test } = require("node:test"),
  assert = require("node:assert/strict");
const { opening, decide, view } = require("../dist/dive");
const { mission, freeze, value } = require("../dist/ocean");
const actor = (a) =>
  a === "resolve" ? "relay" : a === "publish" ? "scientist" : "pilot";
const step = (s, c, m = mission) =>
  decide(
    s,
    { ...c, version: s.version, key: "unit-" + s.version },
    actor(c.action),
    m,
  );
test("spends on acceptance even when lost and cannot interleave", () => {
  const launch = step(opening(), { action: "launch" }),
    send = step(launch, { action: "send", packet: "TX" });
  assert.equal(send.energy, 16);
  assert.deepEqual(view(send).available, []);
  assert.throws(() => step(send, { action: "wait" }));
  const lost = step(send, { action: "resolve", outcome: "lost" });
  assert.equal(lost.energy, 16);
  assert.deepEqual(lost.copies, launch.copies);
  assert.equal(lost.step, 1);
});
test("wait always advances, even at zero energy", () => {
  const s = step({ ...opening(), energy: 0 }, { action: "launch" });
  assert.deepEqual(view(s).available, []);
  assert.throws(() => step(s, { action: "send", packet: "LOG" }));
  assert.equal(step(s, { action: "wait" }).step, 1);
});
test("distinct surface score and incomplete collections", () => {
  const score = value(["TX", "TX", "LOG"]);
  assert.equal(score.total, 28);
  assert.deepEqual(score.bonuses[0].missing, ["B", "M"]);
});
for (const [file, record, total, verdict] of [
  ["mission", "drift", 107, "Delayed"],
  ["mirror", "passage", 72, "Ambiguous"],
]) {
  test(file + " full journal", () => {
    const m = freeze(require("../data/" + file + ".json"));
    let s = opening(m);
    for (const c of require("../data/" + record + ".json")) {
      s = step(s, c, m);
      if (file === "mission" && s.version === 7) {
        assert.deepEqual(s.copies.Ice, ["B"]);
        assert.equal(view(s, m).science.verdict, "Insufficient");
      }
      if (file === "mission" && s.version === 13)
        assert.equal(view(s, m).science.verdict, "Delayed");
    }
    assert.equal(s.energy, 0);
    assert.equal(s.phase, "Published");
    assert.equal(view(s, m).score.total, total);
    assert.equal(view(s, m).science.verdict, verdict);
    assert.throws(() => step(s, { action: "publish" }, m));
  });
}
for (const [problem, change] of Object.entries({
  energy: (m) => (m.energy = 25),
  cost: (m) => (m.windows[0].cost = 1.5),
  reference: (m) => (m.windows[0].receiver = "Mars"),
  windows: (m) => m.windows.push(m.windows[0]),
  packet: (m) => (m.packets[1].id = "TX"),
  anchor: (m) => (m.clocks.Bell = [1, 1]),
  membership: (m) => (m.sets[1].requires = ["unknown"]),
  range: (m) => (m.windows[0].noise = 101),
  clock: (m) => delete m.clocks.Moth,
})) {
  test("reject manifest " + problem, () => {
    const m = structuredClone(require("../data/mission.json"));
    change(m);
    assert.throws(() => freeze(m), /manifest/i);
  });
}
