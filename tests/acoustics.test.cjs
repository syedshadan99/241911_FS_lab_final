const { test } = require("node:test");
const assert = require("node:assert/strict");
const { reconstruct, calibrate } = require("../dist/domain/acoustics");
const { enumerate } = require("../scripts/science.cjs");
const janus = require("../data/mission.json");
const mirror = require("../data/mirror.json");
const ids = ["TX", "B", "M"];
const near = (actual, expected) =>
  assert.ok(Math.abs(actual - expected) < 1e-9, actual + " vs " + expected);

// Co-located instruments and identity clocks isolate matching from geometry.
function laboratory(b, tx = [100, 200, 300], m = tx) {
  const nodes = ["Kite", "Bell", "Moth"];
  return {
    ...janus,
    speed: 1000,
    nodes: Object.fromEntries(nodes.map((n) => [n, [0, 0]])),
    clocks: Object.fromEntries(nodes.map((n) => [n, [0, 20000]])),
    packets: ids.map((id, i) => ({
      id,
      source: nodes[i],
      peaks: [tx, b, m][i],
    })),
    grid: [0],
    delays: [0],
  };
}

test("clock correction preserves the fractional milliseconds at Bell", () => {
  near(calibrate("Kite", 11820, janus), 10000);
  near(calibrate("Bell", 8154, janus), (11454 * 20000) / 19940);
});

test("only delivered packets yield readings, with no partial fits", () => {
  for (const absent of ids) {
    const delivered = ids.filter((id) => id !== absent);
    const a = reconstruct([...delivered, "ICE"], janus);
    assert.equal(a.verdict, "Insufficient");
    assert.deepEqual(a.missing, [absent]);
    assert.deepEqual(
      a.readings.map((r) => r.id),
      delivered,
    );
    assert.deepEqual(a.fits, []);
    assert.equal(a.bounds, null);
    assert.equal(a.proposal, null);
  }
});

test("exactly 12 ms is inclusive at both edges", () => {
  const a = reconstruct(ids, laboratory([88, 212, 300]));
  assert.equal(a.verdict, "Reflection");
  assert.deepEqual(
    a.fits[0].records[0].matches.map((m) => m.residual),
    [-12, 12, 0],
  );
});

test("a single 13 ms miss excludes even a low RMS fit", () => {
  const a = reconstruct(ids, laboratory([113, 200, 300]));
  assert.equal(a.verdict, "Unresolved");
  assert.equal(a.fits.length, 0);
});

test("one peak cannot stand in for several nearby emissions", () => {
  const a = reconstruct(ids, laboratory([0, 101, 500], [100, 101, 102]));
  assert.equal(a.verdict, "Unresolved");
});

test("ordered matching leaves a shared peak for the later emission", () => {
  const a = reconstruct(ids, laboratory([99, 100, 201], [100, 101, 201]));
  assert.deepEqual(a.fits[0].records[0].peaks, [1, 2, 3]);
  near(a.fits[0].rms, Math.sqrt(2 / 6));
});

test("minimum squares precede the lexicographically earliest peak numbers", () => {
  const b = [98, 99, 101, 199, 201, 299, 301];
  const a = reconstruct(ids, laboratory(b, undefined, b));
  for (const r of a.fits[0].records) assert.deepEqual(r.peaks, [2, 4, 6]);
});

test("equal RMS fits sort by delay, x, y, independent of grid order", () => {
  const peaks = [106, 206, 306];
  const m = laboratory(peaks, undefined, peaks);
  Object.assign(m, { delays: [6, 0], grid: [3, 0], tolerance: 0 });
  const a = reconstruct(ids, m);
  assert.deepEqual(
    a.fits.map((f) => [f.delay, f.x, f.y]),
    [
      [0, 0, 3],
      [0, 3, 0],
      [6, 0, 0],
    ],
  );
  assert.equal(a.verdict, "Ambiguous");
});

test("Janus has a single delayed fit and a distinct excluded alternative", () => {
  const a = reconstruct(ids, janus);
  assert.equal(a.verdict, "Delayed");
  assert.deepEqual(a.bounds, { x: [900, 900], y: [600, 600] });
  assert.equal(a.fits.length, 1);
  assert.equal(a.fits[0].delay, 320);
  assert.deepEqual(
    a.fits[0].records.map((r) => r.peaks),
    [
      [2, 3, 5],
      [2, 3, 5],
    ],
  );
  assert.ok(Math.abs(a.closestRejected.exclusion.residual) > janus.tolerance);
  assert.equal(a.proposal, null);
});

test("Mirror preserves both explanations and separates hypothetical arrivals", () => {
  const a = reconstruct(ids, mirror);
  assert.equal(a.verdict, "Ambiguous");
  assert.deepEqual(
    a.fits.map((f) => [f.x, f.y, f.delay]),
    [
      [300, 900, 0],
      [600, 600, 480],
    ],
  );
  assert.deepEqual(a.bounds, { x: [300, 600], y: [600, 900] });
  assert.ok(
    mirror.grid.includes(a.proposal.x) && mirror.grid.includes(a.proposal.y),
  );
  assert.equal(a.readings.length, 3);
  assert.equal(a.proposal.arrivals.length, 2);
  assert.ok(a.proposal.separation > 2 * mirror.tolerance);
});

test("complete six-peak enumeration independently checks both manifests", () => {
  for (const m of [janus, mirror]) {
    const actual = reconstruct(ids, m).fits;
    const expected = enumerate(m);
    assert.equal(actual.length, expected.length);
    expected.forEach(({ x, y, delay, peaks, residuals, rms }, i) => {
      const f = actual[i];
      assert.deepEqual([f.x, f.y, f.delay], [x, y, delay]);
      assert.deepEqual(
        f.records.flatMap((r) => r.peaks),
        peaks,
      );
      f.records
        .flatMap((r) => r.matches)
        .forEach((v, j) => near(v.residual, residuals[j]));
      near(f.rms, rms);
    });
  }
});
