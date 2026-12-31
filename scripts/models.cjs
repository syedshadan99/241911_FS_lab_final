const { createHash } = require("node:crypto");
const { probability, cell, features } = require("../dist/domain/forecast");

const hash = (value) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");
const mean = (numbers) =>
  numbers.reduce((sum, value) => sum + value, 0) / numbers.length;
const shortLimit = 13; // Specified before evaluating the held-out batches.

function split(rows) {
  return {
    fit: rows.filter((r) => r.batch >= 1 && r.batch <= 75),
    dev: rows.filter((r) => r.batch >= 76 && r.batch <= 90),
    test: rows.filter((r) => r.batch >= 91 && r.batch <= 120),
  };
}

function fitModels(rows) {
  const base = {
    trainingRows: rows.length,
    featureOrder: ["noise", "turbulence", "range"],
    divisors: [100, 100, 25],
    constant: mean(rows.map((r) => r.received)),
  };
  const logit = {
    ...base,
    type: "logit",
    w: [0, 0, 0, 0], // Intercept then slopes in feature order.
    epochs: 160,
    learningRate: 0.025,
  };
  for (let epoch = 0; epoch < logit.epochs; epoch++)
    for (const row of rows) {
      const error = row.received - probability(row, logit);
      features(row, logit).forEach((x, i) => {
        logit.w[i] += logit.learningRate * x * error;
      });
    }

  const table = { ...base, type: "table", bins: 4, prior: 8, table: {} };
  const counts = {};
  for (const row of rows) {
    const bin = (counts[cell(row, table)] ??= { n: 0, successes: 0 });
    bin.n++;
    bin.successes += row.received;
  }
  for (const [key, bin] of Object.entries(counts))
    table.table[key] =
      (bin.successes + table.prior * base.constant) / (bin.n + table.prior);
  return [{ ...base, type: "constant" }, logit, table];
}

function train(rows) {
  const { fit, dev } = split(rows);
  const development = fitModels(fit).map((candidate) => ({
    type: candidate.type,
    brier: mean(dev.map((r) => (probability(r, candidate) - r.received) ** 2)),
  }));
  const best = development.reduce((a, b) => (a.brier <= b.brier ? a : b));
  const refit = rows.filter((r) => r.batch >= 1 && r.batch <= 90);
  const candidates = fitModels(refit);
  const selected = candidates.find((c) => c.type === best.type);
  const parameters = {
    ...selected,
    trainingCommand: "npm run train",
    dataHash: hash(refit),
    seed: null,
    order: "archive order, batches 1-90",
    brier: best.brier,
    brierSplit: "development batches 76-90 after fitting batches 1-75",
    development,
  };
  const version = selected.type + "-" + hash(parameters).slice(0, 12);
  return { candidates, model: { version, ...parameters } };
}

module.exports = { train, fitModels, mean, split, hash, shortLimit };
