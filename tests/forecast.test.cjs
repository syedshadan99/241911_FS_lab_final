const { test } = require("node:test");
const assert = require("node:assert/strict");
const { probability } = require("../dist/domain/forecast");
const { train, split, fitModels } = require("../scripts/models.cjs");
const { summary, evaluate } = require("../scripts/evaluate.cjs");
const rows = require("../data/archive.json");
const saved = require("../data/model.json");

test("archive batches stay together and test labels cannot affect selection or weights", () => {
  const { fit, dev, test } = split(rows);
  assert.deepEqual([fit.length, dev.length, test.length], [1200, 240, 480]);
  assert.ok(fit.every((r) => r.batch <= 75));
  assert.ok(dev.every((r) => r.batch > 75 && r.batch <= 90));
  assert.ok(test.every((r) => r.batch > 90));
  const flipped = rows.map((r) =>
    r.batch > 90 ? { ...r, received: 1 - r.received } : r,
  );
  assert.deepEqual(train(rows).model, train(flipped).model);
});

test("development winner refits deterministically and evaluation reproduces all held-out scores", () => {
  const { methods } = evaluate(rows, saved);
  assert.equal(saved.type, "logit");
  assert.equal(saved.brier, Math.min(...saved.development.map((m) => m.brier)));
  for (const [name, expected] of Object.entries({
    constant: 0.22134114583333428,
    logit: 0.1636958293096035,
    table: 0.17324123789061135,
  })) {
    const result = methods[name];
    assert.equal(result.n, 480);
    assert.equal(result.short.n, 252);
    assert.equal(result.long.n, 228);
    assert.equal(result.observed, 322 / 480);
    assert.ok(Math.abs(result.brier - expected) < 1e-12);
  }
});

test("independent logistic equation agrees with serving on every link and evaluation row", () => {
  const [bias, noise, turbulence, range] = saved.w;
  const links = [
    ...require("../data/mission.json").windows,
    ...require("../data/mirror.json").windows,
    ...split(rows).test,
  ];
  for (const r of links) {
    const z =
      bias +
      (noise * r.noise) / 100 +
      (turbulence * r.turbulence) / 100 +
      (range * r.range) / 25;
    const reference = 1 / (1 + Math.exp(-z));
    assert.ok(Math.abs(reference - probability(r, saved)) < 1e-12);
  }
});

test("rare table cells shrink to the overall rate and unseen cells use it directly", () => {
  const quiet = { noise: 0, turbulence: 0, range: 1, received: 1 };
  const loud = { noise: 100, turbulence: 100, range: 25, received: 0 };
  const table = fitModels([quiet, loud]).find((m) => m.type === "table");
  assert.equal(probability(quiet, table), 5 / 9);
  assert.equal(probability(loud, table), 4 / 9);
  assert.equal(probability({ ...quiet, noise: 50 }, table), 0.5);
});

test("calibration intervals include their lower endpoints and one in the final bin", () => {
  for (const [i, p] of [0, 0.2, 0.4, 0.6, 0.8, 1].entries()) {
    const result = summary([{ received: 1 }], {
      type: "constant",
      constant: p,
    });
    assert.equal(result.bands[Math.min(i, 4)].n, 1);
  }
});
