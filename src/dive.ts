import { ConflictException, BadRequestException } from "@nestjs/common";
import { mission, available, value, reconstruct } from "./ocean";
import { Command, authorize } from "./http/dto";
import type { State } from "./domain/types";
export type { State };
export { Command, Login } from "./http/dto";
export function opening(m = mission): State {
  const copies = Object.fromEntries(
    Object.keys(m.nodes).map((n) => [
      n,
      m.packets.filter((p) => p.source === n).map((p) => p.id),
    ]),
  );
  return {
    copies,
    step: 0,
    energy: m.energy,
    phase: "Ready",
    version: 0,
    pending: "",
    receipts: [],
  };
}
export function decide(before: State, c: Command, actor: string, m = mission) {
  authorize(c, actor);
  if (c.version !== before.version)
    throw new ConflictException("Version conflict");
  const s = structuredClone(before),
    w = m.windows[s.step];
  if (c.action === "launch" && s.phase === "Ready") s.phase = "Open";
  else if (c.action === "send" && s.phase === "Open" && w) {
    if (!c.packet || !m.packets.some((p) => p.id === c.packet))
      throw new BadRequestException("Unknown packet");
    if (!available(s, m).includes(c.packet))
      throw new ConflictException("Packet unavailable on this contact");
    s.energy -= w.cost;
    s.pending = c.packet;
    s.phase = "InTransit";
  } else if (
    w &&
    ((c.action === "wait" && s.phase === "Open") ||
      (c.action === "resolve" && s.phase === "InTransit"))
  ) {
    s.receipts.push({
      window: w.id,
      packet: s.pending,
      result: c.outcome || "skipped",
    });
    if (c.outcome === "received") s.copies[w.receiver].push(s.pending);
    s.pending = "";
    s.step++;
    s.phase = s.step === m.windows.length ? "Review" : "Open";
  } else if (c.action === "publish" && s.phase === "Review")
    s.phase = "Published";
  else throw new ConflictException("Action unavailable in " + s.phase);
  s.version++;
  return s;
}
// Earliest affordable path for each missing recording, assuming future receipts succeed.
function reachability(s: State, id: string, m: typeof mission) {
  const holders = Object.keys(s.copies).filter((n) => s.copies[n].includes(id));
  const costs = new Map(holders.map((n) => [n, 0]));
  for (let i = s.step; i < m.windows.length; i++) {
    const w = m.windows[i],
      pending = i === s.step && s.phase === "InTransit";
    if (pending && s.pending !== id) continue;
    const cost = (costs.get(w.sender) ?? Infinity) + (pending ? 0 : w.cost);
    if (cost <= s.energy && cost < (costs.get(w.receiver) ?? Infinity))
      costs.set(w.receiver, cost);
  }
  return {
    id,
    holders,
    reachable: costs.has("Ice"),
    minimumEnergy: costs.get("Ice") ?? null,
  };
}
export function view(s: State, m = mission) {
  const science = reconstruct(s.copies.Ice, m);
  return {
    ...s,
    window: m.windows[s.step] || null,
    available: ["Ready", "Open"].includes(s.phase) ? available(s, m) : [],
    score: value(s.copies.Ice, m),
    science,
    absent: science.missing.map((id: string) => reachability(s, id, m)),
    manifestId: m.manifestId,
    modelId: m.model.version,
  };
}
