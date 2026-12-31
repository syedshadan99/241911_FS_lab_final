import type { MigrationInterface, QueryRunner } from "typeorm";
import { randomUUID } from "node:crypto";
import { mission } from "../ocean";
import { opening, view } from "../dive";
import { readFileSync } from "node:fs";
export class Starter1700000000001 implements MigrationInterface {
  async up(q: QueryRunner) {
    await q.query(readFileSync("ops/schema.sql", "utf8"));
  }
  async down() {
    throw new Error("Restore a backup to reverse the baseline");
  }
}
export class Freeze1700000000002 implements MigrationInterface {
  async up(q: QueryRunner) {
    await q.query(`ALTER TABLE dive ADD COLUMN manifest text, ADD COLUMN opening text, ADD COLUMN version integer, ADD COLUMN generation varchar;
ALTER TABLE decision ADD COLUMN "manifestId" varchar, ADD COLUMN "modelId" varchar, ADD COLUMN "requestId" varchar, ADD COLUMN response text, ADD COLUMN release varchar;`);
    // Legacy rows did not store their input revision. Upgrade with the corresponding scenario selected.
    for (const d of await q.query("SELECT id,state FROM dive")) {
      const state = JSON.parse(d.state);
      await q.query(
        "UPDATE dive SET manifest=$1,opening=$2,version=$3,generation=$4 WHERE id=$5",
        [
          JSON.stringify(mission),
          JSON.stringify(opening()),
          state.version,
          randomUUID(),
          d.id,
        ],
      );
      for (const row of await q.query(
        "SELECT seq,snapshot FROM decision WHERE dive=$1",
        [d.id],
      )) {
        const response = view(JSON.parse(row.snapshot));
        await q.query(
          'UPDATE decision SET "manifestId"=$1,"modelId"=$2,"requestId"=$3,response=$4,release=$5 WHERE seq=$6',
          [
            mission.manifestId,
            mission.model.version,
            "legacy-" + row.seq,
            JSON.stringify(response),
            "legacy",
            row.seq,
          ],
        );
      }
    }
    await q.query(`ALTER TABLE dive ALTER COLUMN manifest SET NOT NULL, ALTER COLUMN opening SET NOT NULL, ALTER COLUMN version SET NOT NULL, ALTER COLUMN generation SET NOT NULL,
ADD CHECK(id ~ '^[a-z0-9-]{1,40}$'), ADD CHECK(version >= 0 AND version=(state::json->>'version')::int);
ALTER TABLE decision ALTER COLUMN "manifestId" SET NOT NULL, ALTER COLUMN "modelId" SET NOT NULL, ALTER COLUMN "requestId" SET NOT NULL, ALTER COLUMN response SET NOT NULL, ALTER COLUMN release SET NOT NULL,
ADD CHECK(version>0 AND (snapshot::json->>'version')::int=version), ADD CHECK(actor IN ('pilot','relay','scientist')),
ADD CHECK(key ~ '^[A-Za-z0-9_-]{1,80}$');
CREATE FUNCTION prevent_evidence_edit() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Frozen mission evidence is immutable'; END; $$;
CREATE TRIGGER protect_journal BEFORE UPDATE OR DELETE OR TRUNCATE ON decision FOR EACH STATEMENT EXECUTE FUNCTION prevent_evidence_edit();
CREATE TRIGGER protect_inputs BEFORE UPDATE OF manifest,opening,generation ON dive FOR EACH ROW WHEN (OLD.manifest IS DISTINCT FROM NEW.manifest OR OLD.opening IS DISTINCT FROM NEW.opening OR OLD.generation IS DISTINCT FROM NEW.generation) EXECUTE FUNCTION prevent_evidence_edit();`);
  }
  async down() {
    throw new Error(
      "Append-only migration. Restore the pre-upgrade backup instead.",
    );
  }
}
