import { readFileSync } from "node:fs";
export type Link = {
  id: string;
  sender: string;
  receiver: string;
  cost: number;
  noise: number;
  turbulence: number;
  range: number;
};
type Packet = { id: string; source: string; value: number; peaks?: number[] };
type Mission = {
  name: string;
  energy: number;
  speed: number;
  clocks: Record<string, number[]>;
  nodes: Record<string, number[]>;
  grid: number[];
  delays: number[];
  tolerance: number;
  packets: Packet[];
  windows: Link[];
  sets: { id: string; requires: string[]; bonus: number }[];
};
const read = (id: string) =>
  JSON.parse(readFileSync("data/" + id + ".json", "utf8"));
export const mission: Mission = read(
  process.env.SCENARIO === "mirror" ? "mirror" : "mission",
);
export const model = read("model");
export type Position = {
  step: number;
  energy: number;
  copies: Record<string, string[]>;
};
export function probability(s: Pick<Link, "noise" | "range" | "turbulence">) {
  const x = [1, s.noise / 100, s.turbulence / 100, s.range / 20];
  return 1 / (1 + Math.exp(-x.reduce((a, v, i) => a + v * model.w[i], 0)));
}
export function value(ids: string[]) {
  const items = mission.packets.filter((p) => ids.includes(p.id));
  const base = items.reduce((sum, p) => sum + p.value, 0);
  const bonuses = mission.sets.map((s) => ({
    id: s.id,
    points: s.requires.every((id) => ids.includes(id)) ? s.bonus : 0,
  }));
  return {
    base,
    bonuses,
    total: base + bonuses.reduce((v, b) => v + b.points, 0),
  };
}
export function available(s: Position) {
  const link = mission.windows[s.step];
  if (!link || link.cost > s.energy) return [];
  return s.copies[link.sender].filter(
    (p) => !s.copies[link.receiver].includes(p),
  );
}
export function advance(s: Position, p: string, ok: boolean): Position {
  const link = mission.windows[s.step],
    copies = { ...s.copies };
  if (ok && p) copies[link.receiver] = [...copies[link.receiver], p];
  return {
    step: s.step + 1,
    energy: s.energy - (ok && p ? link.cost : 0),
    copies,
  };
}
export function advise(root: Position) {
  const cache = new Map<string, number>();
  function rank(
    s: Position,
  ): { packet: string; expected: number; success: number; failure: number }[] {
    const w = mission.windows[s.step];
    if (!w) return [];
    const q = probability(w);
    return [...available(s), ""]
      .map((packet) => {
        const success = solve(advance(s, packet, true));
        const failure = solve(advance(s, packet, false));
        return {
          packet: packet || "WAIT",
          success,
          failure,
          expected: q * success + (1 - q) * failure,
        };
      })
      .sort(
        (a, b) => b.expected - a.expected || a.packet.localeCompare(b.packet),
      );
  }
  function solve(s: Position): number {
    if (s.step === mission.windows.length) return value(s.copies.Ice).total;
    const key = JSON.stringify([s.step, s.energy, [...s.copies.Ice].sort()]);
    if (cache.has(key)) return cache.get(key)!;
    const best = rank(s)[0].expected;
    cache.set(key, best);
    return best;
  }
  const choices = rank(root);
  return { choices, explored: cache.size };
}
export function calibrate(node: string, t: number) {
  const [a, b] = mission.clocks[node];
  return Math.round(((t - a) * 20000) / (b - a));
}
export function reconstruct(ids: string[]) {
  const readings = mission.packets
    .filter((p) => p.peaks && ids.includes(p.id))
    .map((p) => ({
      id: p.id,
      node: p.source,
      raw: p.peaks!,
      times: p.peaks!.map((t) => calibrate(p.source, t)),
    }));
  const tx = readings.find((r) => r.id === "TX");
  const receivers = readings.filter((r) => r.id !== "TX");
  const fits = [];
  if (tx && receivers.length) {
    for (const x of mission.grid)
      for (const y of mission.grid)
        for (const delay of mission.delays) {
          const distance = (id: string) =>
            Math.hypot(x - mission.nodes[id][0], y - mission.nodes[id][1]);
          const records = receivers.map((r) => {
            const shift =
              ((distance(tx.node) + distance(r.node)) * 1000) / mission.speed +
              delay;
            const matches = tx.times.map((t) => {
              const target = t + shift;
              const observed = r.times.reduce((a, b) =>
                Math.abs(a - target) < Math.abs(b - target) ? a : b,
              );
              return { target, observed, residual: observed - target };
            });
            return { id: r.id, matches };
          });
          const errors = records.flatMap((r) =>
            r.matches.map((v) => v.residual),
          );
          const rms = Math.sqrt(
            errors.reduce((a, v) => a + v * v, 0) / errors.length,
          );
          if (rms <= mission.tolerance)
            fits.push({ x, y, delay, rms, records });
        }
  }
  fits.sort((a, b) => a.rms - b.rms);
  const verdict =
    !tx || receivers.length < 2
      ? "Insufficient"
      : !fits.length
        ? "Unresolved"
        : fits[0].delay === 0
          ? "Reflection"
          : "Delayed";
  return { readings, fits, verdict };
}
