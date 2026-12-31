const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  mission,
  probability,
  value,
  reconstruct,
  advise,
  calibrate,
} = require("../dist/ocean");
const { opening, decide } = require("../dist/dive");
test("surface starts empty", () => assert.deepEqual(opening().copies.Ice, []));
test("local origin", () =>
  assert.equal(calibrate("Kite", mission.clocks.Kite[0]), 0));
test("local end", () =>
  assert.equal(calibrate("Bell", mission.clocks.Bell[1]), 20000));
test("bundle value", () => assert.equal(value(["MAP", "ICE"]).total, 35));
test("empty record", () =>
  assert.equal(reconstruct([]).verdict, "Insufficient"));
test("link range", () =>
  mission.windows.forEach((w) =>
    assert.ok(probability(w) > 0 && probability(w) < 1),
  ));
test("available policy", () => assert.ok(advise(opening()).choices.length));
test("launch", () =>
  assert.equal(
    decide(opening(), { action: "launch", version: 0 }, "pilot").phase,
    "Open",
  ));
