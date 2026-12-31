import type { Mission } from "./types";

const recordings = ["TX", "B", "M"];
const epsilon = 1e-9; // milliseconds, for inclusive boundaries after floating-point conversion
type Point = { x: number; y: number };
type Candidate = Point & { delay: number };
type Reading = { id: string; node: string; raw: number[]; times: number[] };
type Path = { peaks: number[]; cost: number };

export function calibrate(node: string, t: number, m: Mission) {
  const [a, b] = m.clocks[node];
  return (20000 * (t - a)) / (b - a);
}

function predict(m: Mission, tx: Reading, c: Candidate, [x, y]: number[]) {
  const [sx, sy] = m.nodes[tx.node];
  const metres = Math.hypot(c.x - sx, c.y - sy) + Math.hypot(c.x - x, c.y - y);
  return tx.times.map((t) => t + c.delay + (1000 * metres) / m.speed);
}

function earlier(a: number[], b: number[]) {
  const i = a.findIndex((v, j) => v !== b[j]);
  return i >= 0 && a[i] < b[i];
}

// best[k] matches the first k emissions using the peaks seen so far.
// Descending k prevents reusing the current peak. With no threshold, find
// the least tolerance that would admit a rejected explanation instead.
function match(times: number[], targets: number[], threshold?: number) {
  const best: (Path | undefined)[] = [{ peaks: [], cost: 0 }];
  for (let i = 0; i < times.length; i++) {
    for (let k = targets.length; k > 0; k--) {
      const prefix = best[k - 1];
      if (!prefix) continue;
      const error = Math.abs(times[i] - targets[k - 1]);
      if (threshold !== undefined && error > threshold + epsilon) continue;
      const cost =
        threshold === undefined
          ? Math.max(prefix.cost, error)
          : prefix.cost + error * error;
      const current = best[k];
      const peaks = [...prefix.peaks, i + 1];
      if (
        !current ||
        cost < current.cost ||
        (cost === current.cost && earlier(peaks, current.peaks))
      ) {
        best[k] = { peaks, cost };
      }
    }
  }
  return best[targets.length];
}

function fit(
  c: Candidate,
  receivers: Reading[],
  targets: number[][],
  tolerance: number,
) {
  const records = [];
  let sum = 0;
  for (const [i, r] of receivers.entries()) {
    const result = match(r.times, targets[i], tolerance);
    if (!result) return null;
    sum += result.cost;
    const matches = result.peaks.map((peak, j) => {
      const observed = r.times[peak - 1];
      const target = targets[i][j];
      return { target, observed, residual: observed - target };
    });
    records.push({ id: r.id, peaks: result.peaks, matches });
  }
  return { ...c, rms: Math.sqrt(sum / 6), records };
}

function compare(a: Candidate, b: Candidate) {
  return a.delay - b.delay || a.x - b.x || a.y - b.y;
}

function search(m: Mission, tx: Reading, receivers: Reading[]) {
  const fits = [];
  let nearest: { c: Candidate; targets: number[][]; limit: number } | undefined;
  for (const x of m.grid)
    for (const y of m.grid)
      for (const delay of m.delays) {
        const c = { x, y, delay };
        const targets = receivers.map((r) =>
          predict(m, tx, c, m.nodes[r.node]),
        );
        const result = fit(c, receivers, targets, m.tolerance);
        if (result) fits.push(result);
        else if (fits.length < 2) {
          const limit = Math.max(
            ...receivers.map(
              (r, i) => match(r.times, targets[i])?.cost ?? Infinity,
            ),
          );
          if (
            Number.isFinite(limit) &&
            (!nearest ||
              limit < nearest.limit ||
              (limit === nearest.limit && compare(c, nearest.c) < 0))
          ) {
            nearest = { c, targets, limit };
          }
        }
      }
  fits.sort((a, b) => a.rms - b.rms || compare(a, b));
  const rejected =
    fits.length === 1 && nearest
      ? fit(nearest.c, receivers, nearest.targets, nearest.limit)
      : null;
  if (!rejected) return { fits, closestRejected: null };
  const exclusion = rejected.records
    .flatMap((r) =>
      r.matches.map((v, i) => ({
        id: r.id,
        peak: r.peaks[i],
        residual: v.residual,
      })),
    )
    .reduce((a, b) => (Math.abs(a.residual) >= Math.abs(b.residual) ? a : b));
  return { fits, closestRejected: { ...rejected, exclusion } };
}

function propose(m: Mission, tx: Reading, pair: Candidate[]) {
  let best: (Point & { arrivals: number[][]; separation: number }) | null =
    null;
  for (const x of m.grid)
    for (const y of m.grid) {
      if (Object.values(m.nodes).some(([a, b]) => a === x && b === y)) continue;
      const arrivals = pair.map((c) => predict(m, tx, c, [x, y]));
      const separation = Math.abs(arrivals[0][0] - arrivals[1][0]);
      if (!best || separation > best.separation)
        best = { x, y, arrivals, separation };
    }
  return best;
}

export function reconstruct(ids: string[], m: Mission) {
  const readings: Reading[] = [];
  for (const id of recordings) {
    const p = m.packets.find((v) => v.id === id);
    if (!ids.includes(id) || !p?.peaks) continue;
    readings.push({
      id,
      node: p.source,
      raw: p.peaks,
      times: p.peaks.map((t) => calibrate(p.source, t, m)),
    });
  }
  const missing = recordings.filter((id) => !readings.some((r) => r.id === id));
  const [tx, ...receivers] = readings;
  const { fits, closestRejected } = missing.length
    ? { fits: [], closestRejected: null }
    : search(m, tx, receivers);
  const hasZero = fits.some((f) => f.delay === 0);
  const hasDelay = fits.some((f) => f.delay > 0);
  const verdict = missing.length
    ? "Insufficient"
    : !fits.length
      ? "Unresolved"
      : hasZero && hasDelay
        ? "Ambiguous"
        : hasZero
          ? "Reflection"
          : "Delayed";
  function range(axis: keyof Point) {
    const coords = fits.map((f) => f[axis]);
    return [Math.min(...coords), Math.max(...coords)];
  }
  return {
    readings,
    fits,
    verdict,
    missing,
    bounds: fits.length ? { x: range("x"), y: range("y") } : null,
    closestRejected,
    proposal: fits.length > 1 ? propose(m, tx, fits.slice(0, 2)) : null,
  };
}
