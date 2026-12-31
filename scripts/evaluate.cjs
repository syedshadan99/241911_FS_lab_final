const assert = require("node:assert/strict");
const { probability } = require("../dist/domain/forecast");
const { train, mean, split, hash, shortLimit } = require("./models.cjs");

function summary(rows, model) {
  const forecasts = rows.map((r) => ({
    p: probability(r, model),
    y: r.received,
  }));
  function describe(group) {
    if (!group.length) return { n: 0 };
    return {
      n: group.length,
      predicted: mean(group.map((r) => r.p)),
      observed: mean(group.map((r) => r.y)),
      brier: mean(group.map((r) => (r.p - r.y) ** 2)),
    };
  }
  const bins = Array.from({ length: 5 }, () => []);
  for (const r of forecasts) bins[Math.min(4, Math.floor(r.p * 5))].push(r);
  return {
    ...describe(forecasts),
    bands: bins.map((b, i) => ({
      lower: i / 5,
      upper: (i + 1) / 5,
      ...describe(b),
    })),
  };
}

function evaluate(rows, saved) {
  const { candidates, model } = train(rows);
  assert.deepEqual(
    saved,
    model,
    "Model differs from refit. Run npm run train.",
  );
  const { test } = split(rows);
  const short = test.filter((r) => r.range <= shortLimit);
  const long = test.filter((r) => r.range > shortLimit);
  const example = require("../data/mission.json").windows[0];
  return {
    archiveHash: hash(rows),
    version: model.version,
    development: model.development,
    finalBatches: [91, 120],
    shortRangeInclusive: shortLimit,
    example: { ...example, p: probability(example, model) },
    methods: Object.fromEntries(
      candidates.map((c) => [
        c.type,
        {
          ...summary(test, c),
          short: summary(short, c),
          long: summary(long, c),
        },
      ]),
    ),
  };
}

if (require.main === module)
  console.log(
    JSON.stringify(
      evaluate(require("../data/archive.json"), require("../data/model.json")),
      null,
      2,
    ),
  );
module.exports = { summary, evaluate };
