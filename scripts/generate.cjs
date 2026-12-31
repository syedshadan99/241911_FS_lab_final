let n = 7741;
const uniform = () => (n = (n * 16807) % 2147483647) / 2147483647;
const data = [];
for (let batch = 1; batch <= 120; batch++) {
  const sea = uniform() - 0.5;
  for (let seq = 0; seq < 16; seq++) {
    const noise = Math.floor(101 * uniform()),
      turbulence = Math.floor(101 * uniform()),
      range = 1 + Math.floor(25 * uniform());
    const chance =
      1 /
      (1 +
        Math.exp(
          -(5.1 - noise * 0.041 - turbulence * 0.018 - range * 0.095 + sea),
        ));
    data.push({
      batch,
      noise,
      turbulence,
      range,
      received: +(uniform() < chance),
    });
  }
}
require("node:fs").writeFileSync(
  "data/archive.json",
  JSON.stringify(data, null, 2),
);
