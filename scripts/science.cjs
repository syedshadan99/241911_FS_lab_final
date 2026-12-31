// Exhaustive six-peak reference for the small supplied recordings.
// This check is independent of the production matcher and clock conversion.
function enumerate(m) {
  function clock(id) {
    const p = m.packets.find((p) => p.id === id);
    const [localZero, localEnd] = m.clocks[p.source];
    const ratio = (localEnd - localZero) / 20000;
    return p.peaks.map((v) => (v - localZero) / ratio);
  }
  function triples(n) {
    const results = [];
    for (let a = 1; a <= n - 2; a++)
      for (let b = a + 1; b <= n - 1; b++)
        for (let c = b + 1; c <= n; c++) results.push([a, b, c]);
    return results;
  }
  const tx = clock("TX"),
    bell = clock("B"),
    moth = clock("M");
  const pairs = triples(bell.length).flatMap((b) =>
    triples(moth.length).map((a) => [...b, ...a]),
  );
  const fits = [];
  for (const delay of m.delays)
    for (const x of m.grid)
      for (const y of m.grid) {
        function time([a, b]) {
          return Math.sqrt((x - a) ** 2 + (y - b) ** 2) / (m.speed / 1000);
        }
        const emitted = tx.map((t) => t + time(m.nodes.Kite) + delay);
        const predicted = [m.nodes.Bell, m.nodes.Moth].flatMap((node) =>
          emitted.map((t) => t + time(node)),
        );
        let best;
        for (const peaks of pairs) {
          const residuals = peaks.map(
            (p, i) => (i < 3 ? bell : moth)[p - 1] - predicted[i],
          );
          if (residuals.some((e) => Math.abs(e) > m.tolerance + 1e-9)) continue;
          const rms = Math.sqrt(residuals.reduce((s, e) => s + e * e, 0) / 6);
          if (!best || rms < best.rms)
            best = { x, y, delay, peaks, residuals, rms };
        }
        if (best) fits.push(best);
      }
  return fits.sort(
    (a, b) => a.rms - b.rms || a.delay - b.delay || a.x - b.x || a.y - b.y,
  );
}
module.exports = { enumerate };

if (require.main === module) {
  for (const name of ["mission", "mirror"]) {
    const m = require("../data/" + name + ".json");
    console.log(
      JSON.stringify({ name: m.name, fullEvidenceFits: enumerate(m) }, null, 2),
    );
  }
}
