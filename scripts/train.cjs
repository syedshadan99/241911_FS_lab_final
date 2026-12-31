const { writeFileSync } = require("node:fs");
const { train } = require("./models.cjs");
const { model } = train(require("../data/archive.json"));
writeFileSync("data/model.json", JSON.stringify(model, null, 2) + "\n");
console.table(model.development);
console.log(
  "Selected and refitted",
  model.version,
  "on",
  model.trainingRows,
  "rows",
);
