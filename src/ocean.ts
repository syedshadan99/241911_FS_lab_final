import { readFileSync } from "node:fs";
import { prepare } from "./domain/manifest";
import { probability as forecast } from "./domain/forecast";
import { plan } from "./domain/planner";
import { calibrate as clock, reconstruct as analyze } from "./domain/acoustics";
import type { Mission, Position, Link } from "./domain/types";
export type { Mission, Position, Link };
const read = (id: string) =>
  JSON.parse(readFileSync("data/" + id + ".json", "utf8"));
export const model = read("model");
export const freeze = (raw: Mission) => prepare(raw, model);
export const mission = freeze(
  read(process.env.SCENARIO === "mirror" ? "mirror" : "mission"),
);
export const probability = (
  w: Pick<Link, "noise" | "turbulence" | "range">,
  m = mission,
) => forecast(w, m.model);
export const calibrate = (node: string, t: number, m = mission) =>
  clock(node, t, m);
export const reconstruct = (ids: string[], m = mission) => analyze(ids, m);
export const advise = (s: Position, m = mission) => plan(s, m);
export function value(ids: string[], m = mission) {
  const base = m.packets.reduce(
    (n, p) => n + (ids.includes(p.id) ? p.value : 0),
    0,
  );
  const bonuses = m.sets.map((s) => {
    const missing = s.requires.filter((id) => !ids.includes(id));
    return { id: s.id, points: missing.length ? 0 : s.bonus, missing };
  });
  return {
    base,
    bonuses,
    total: base + bonuses.reduce((sum, b) => sum + b.points, 0),
  };
}
export function available(s: Position, m = mission) {
  const w = m.windows[s.step];
  return !w || w.cost > s.energy
    ? []
    : s.copies[w.sender].filter((id) => !s.copies[w.receiver].includes(id));
}
