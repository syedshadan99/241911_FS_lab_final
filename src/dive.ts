import {
  IsString,
  IsInt,
  IsIn,
  Length,
  Matches,
  IsOptional,
  Min,
} from "class-validator";
import {
  ConflictException,
  ForbiddenException,
  BadRequestException,
} from "@nestjs/common";
import {
  Position,
  mission,
  available,
  advance,
  value,
  reconstruct,
} from "./ocean";
export class Login {
  @IsIn(["pilot", "relay", "scientist"]) name!: string;
  @IsString() @Length(8, 120) password!: string;
}
export class Command {
  @Matches(/^[A-Za-z0-9_-]{1,80}$/) key!: string;
  @IsInt() @Min(0) version!: number;
  @IsIn(["launch", "send", "resolve", "wait", "publish"]) action!: string;
  @IsOptional() @IsString() packet?: string;
  @IsOptional() @IsIn(["received", "lost"]) outcome?: string;
}
type Receipt = { window: string; packet: string; result: string };
export type State = Position & {
  version: number;
  phase: string;
  pending: string;
  receipts: Receipt[];
};
export function opening(): State {
  const copies: Record<string, string[]> = {};
  for (const n of Object.keys(mission.nodes))
    copies[n] = mission.packets.filter((p) => p.source === n).map((p) => p.id);
  return {
    copies,
    step: 0,
    energy: mission.energy,
    phase: "Ready",
    version: 0,
    pending: "",
    receipts: [],
  };
}
export function decide(before: State, c: Command, actor: string) {
  const role =
    c.action === "resolve"
      ? "relay"
      : c.action === "publish"
        ? "scientist"
        : "pilot";
  if (actor !== role) throw new ForbiddenException();
  if (c.version !== before.version)
    throw new ConflictException("Version conflict");
  const s = structuredClone(before);
  const w = mission.windows[s.step];
  if (c.action === "launch" && s.phase === "Ready") s.phase = "Open";
  else if (c.action === "send" && s.phase === "Open" && w) {
    if (!c.packet || !available(s).includes(c.packet))
      throw new BadRequestException("Packet unavailable");
    s.pending = c.packet;
    s.phase = "InTransit";
  } else if (
    (c.action === "wait" && s.phase === "Open") ||
    (c.action === "resolve" && s.phase === "InTransit")
  ) {
    if (!w || (c.action === "resolve" && !c.outcome))
      throw new BadRequestException("Invalid receipt");
    s.receipts.push({
      window: w.id,
      packet: s.pending,
      result: c.outcome || "skipped",
    });
    Object.assign(s, advance(s, s.pending, c.outcome === "received"));
    s.pending = "";
    s.phase = s.step === mission.windows.length ? "Review" : "Open";
  } else if (c.action === "publish" && s.phase === "Review")
    s.phase = "Published";
  else throw new ConflictException("Action not available");
  s.version++;
  return s;
}
export function view(s: State) {
  return {
    ...s,
    window: mission.windows[s.step] || null,
    available: available(s),
    score: value(s.copies.Ice),
    science: reconstruct(s.copies.Ice),
  };
}
