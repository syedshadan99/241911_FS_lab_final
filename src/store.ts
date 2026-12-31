import {
  Injectable,
  BadRequestException,
  ConflictException,
} from "@nestjs/common";
import { LessThanOrEqual } from "typeorm";
import { Counter } from "prom-client";
import { randomUUID } from "node:crypto";
import { Command, authorize } from "./http/dto";
import { mission } from "./ocean";
import { opening, decide, view } from "./dive";
import { db, network } from "./persistence/database";
import { Dive, Decision } from "./persistence/entities";
import { readThrough } from "./persistence/cache";
import { release } from "./config";
const commits = new Counter({
  name: "nereid_decisions_total",
  help: "Committed decisions",
  labelNames: ["action"],
});
const fingerprint = (c: Command) =>
  JSON.stringify([c.version, c.action, c.packet, c.outcome]);
function version(cut: number | undefined, latest: number) {
  if (
    cut !== undefined &&
    (!Number.isSafeInteger(cut) || cut < 0 || cut > latest)
  )
    throw new BadRequestException("Unknown version");
  return cut ?? latest;
}
@Injectable()
export class Ledger {
  private tail = Promise.resolve();
  private async ready() {
    if (!network) await this.tail;
  }
  async events(id: string, at?: number) {
    await this.ready();
    return db
      .getRepository(Decision)
      .find({
        where: {
          dive: id,
          ...(at !== undefined ? { version: LessThanOrEqual(at) } : {}),
        },
        order: { version: "ASC" },
      });
  }
  async context(id: string, cut?: number) {
    await this.ready();
    const d = await db.getRepository(Dive).findOneBy({ id });
    const n = version(cut, d?.version ?? 0);
    if (!d) return { manifest: mission, opening: opening(), state: opening() };
    const state =
      n === d.version
        ? d.state
        : n === 0
          ? d.opening
          : (
              await db
                .getRepository(Decision)
                .findOneByOrFail({ dive: id, version: n })
            ).snapshot;
    return { manifest: d.manifest, opening: d.opening, state };
  }
  async read(id: string, cut?: number) {
    await this.ready();
    const header = await db
      .getRepository(Dive)
      .findOne({ where: { id }, select: { version: true, generation: true } });
    const n = version(cut, header?.version ?? 0);
    if (!header) return view(opening());
    return readThrough(
      ["dive", id, header.generation, n, release].join(":"),
      async () => {
        const { state, manifest } = await this.context(id, n);
        return view(state, manifest);
      },
    );
  }
  async apply(id: string, c: Command, actor: string, requestId: string) {
    authorize(c, actor);
    const run = () =>
      db.transaction(async (tx) => {
        const dives = tx.getRepository(Dive),
          journal = tx.getRepository(Decision);
        if (network) {
          await tx.query("SET LOCAL lock_timeout = '2s'");
          await tx.query("SELECT pg_advisory_xact_lock(hashtext($1))", [id]);
        }
        const old = await dives.findOne({
          where: { id },
          ...(network ? { lock: { mode: "pessimistic_write" as const } } : {}),
        });
        const prev = await journal
          .createQueryBuilder("j")
          .addSelect("j.response")
          .where("j.dive = :id AND j.key = :key", { id, key: c.key })
          .getOne();
        if (prev) {
          if (
            prev.actor !== actor ||
            fingerprint(prev.command) !== fingerprint(c)
          )
            throw new ConflictException("Key already used for another command");
          return { response: prev.response, replayed: true };
        }
        const manifest = old?.manifest ?? mission,
          state = decide(old?.state ?? opening(manifest), c, actor, manifest);
        const response = view(state, manifest);
        if (old) await dives.update({ id }, { state, version: state.version });
        else
          await dives.insert({
            id,
            state,
            version: state.version,
            generation: randomUUID(),
            manifest,
            opening: opening(manifest),
          });
        await journal.insert({
          dive: id,
          key: c.key,
          version: state.version,
          actor,
          command: c,
          snapshot: state,
          at: new Date().toISOString(),
          requestId,
          release,
          manifestId: manifest.manifestId,
          modelId: manifest.model.version,
          response,
        });
        return { response, replayed: false };
      });
    // SQL.js has one connection. Queue local writers without serializing independent PostgreSQL transactions.
    const operation = network ? run() : this.tail.then(run);
    if (!network)
      this.tail = operation.then(
        () => {},
        () => {},
      );
    const result = await operation;
    if (!result.replayed) commits.inc({ action: c.action });
    return result;
  }
}
