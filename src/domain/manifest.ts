import { createHash } from "node:crypto";
import { probability } from "./forecast";
import type { Mission } from "./types";
const finite = Number.isFinite;
const positive = (n: number) => finite(n) && n >= 0;
const vector = (v: unknown): v is number[] =>
  Array.isArray(v) && v.length > 0 && v.every(finite);
const unique = (ids: string[]) =>
  new Set(ids).size === ids.length &&
  ids.every((id) => typeof id === "string" && id.trim().length > 0);
function check(ok: unknown, field: string): asserts ok {
  if (!ok) throw new Error("Invalid manifest: " + field);
}
export function prepare(raw: Mission, model: any): Mission {
  const m = structuredClone(raw);
  check(
    m &&
      typeof m.name === "string" &&
      m.name.trim() &&
      Number.isInteger(m.energy) &&
      positive(m.energy) &&
      m.energy <= 24,
    "name or energy",
  );
  check(
    m.nodes &&
      Object.keys(m.nodes).length === 4 &&
      ["Kite", "Bell", "Moth", "Ice"].every(
        (n) => vector(m.nodes[n]) && m.nodes[n].length === 2,
      ),
    "nodes",
  );
  check(
    m.clocks &&
      ["Kite", "Bell", "Moth"].every((n) => {
        const a = m.clocks[n];
        return vector(a) && a.length === 2 && a[1] > a[0];
      }),
    "clock anchors",
  );
  check(
    positive(m.tolerance) &&
      finite(m.speed) &&
      m.speed > 0 &&
      vector(m.grid) &&
      vector(m.delays) &&
      m.delays.every(positive),
    "grid, delay or acoustic parameters",
  );
  check(
    Array.isArray(m.packets) &&
      m.packets.length &&
      m.packets.length <= 6 &&
      unique(m.packets.map((p) => p?.id)),
    "packet ids",
  );
  const sources: Record<string, string> = { TX: "Kite", B: "Bell", M: "Moth" };
  for (const p of m.packets) {
    check(
      !["WAIT", "TERMINAL"].includes(p.id) &&
        Object.hasOwn(m.nodes, p.source) &&
        p.source !== "Ice" &&
        positive(p.value),
      "packet source or value",
    );
    if (Object.hasOwn(sources, p.id)) {
      check(
        p.source === sources[p.id] &&
          vector(p.peaks) &&
          (p.id !== "TX" || p.peaks.length === 3) &&
          p.peaks.every((t, i, a) => !i || a[i - 1] <= t),
        "recording " + p.id,
      );
    }
  }
  check(
    Array.isArray(m.sets) &&
      unique(m.sets.map((s) => s?.id)) &&
      m.sets.every(
        (s) =>
          positive(s.bonus) &&
          Array.isArray(s.requires) &&
          s.requires.length &&
          unique(s.requires) &&
          s.requires.every((id) => m.packets.some((p) => id === p.id)),
      ),
    "collections",
  );
  check(
    Array.isArray(m.windows) &&
      m.windows.length >= 4 &&
      m.windows.length <= 12 &&
      unique(m.windows.map((w) => w?.id)),
    "windows",
  );
  for (const w of m.windows) {
    check(
      Object.hasOwn(m.nodes, w.sender) &&
        Object.hasOwn(m.nodes, w.receiver) &&
        w.sender !== w.receiver &&
        Number.isInteger(w.cost) &&
        positive(w.cost),
      "contact " + w.id,
    );
    check(
      [w.noise, w.turbulence].every((v) => positive(v) && v <= 100) &&
        positive(w.range),
      "measurements " + w.id,
    );
    w.p = probability(w, model);
    check(positive(w.p) && w.p <= 1, "forecast " + w.id);
  }
  m.model = structuredClone(model);
  m.manifestId = createHash("sha256").update(JSON.stringify(raw)).digest("hex");
  return m;
}
