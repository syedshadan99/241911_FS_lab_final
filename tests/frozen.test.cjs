const { test } = require("node:test");
const { execFileSync } = require("node:child_process");
const assert = require("node:assert/strict");
const { mkdtempSync, rmSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
test("persisted Janus state survives a process restart with a different default scenario", () => {
  const dir = mkdtempSync(join(tmpdir(), "nereid-restart-"));
  const run = (scenario, script) =>
    JSON.parse(
      execFileSync(
        process.execPath,
        [
          "-e",
          `
const {db}=require('./dist/persistence/database')
const {Ledger}=require('./dist/store')
const ledger=new Ledger()
db.initialize().then(async()=>{ ${script}; await db.destroy() })
`,
        ],
        {
          env: {
            ...process.env,
            SCENARIO: scenario,
            DB_FILE: join(dir, "check.sqlite"),
            DATABASE_URL: "",
            REDIS_URL: "",
          },
          encoding: "utf8",
        },
      ),
    );
  try {
    const first = run(
      "mission",
      `await ledger.apply('alpha',{action:'launch',key:'open',version:0},'pilot','test')
console.log(JSON.stringify(await ledger.context('alpha')))`,
    );
    const second = run(
      "mirror",
      `console.log(JSON.stringify([await ledger.context('alpha'),await ledger.context('beta'),await ledger.read('alpha',0)]))`,
    );
    assert.deepEqual(first, second[0]);
    assert.equal(second[1].manifest.name, "Mirror Basin");
    assert.equal(second[2].energy, 17);
    assert.equal(second[2].phase, "Ready");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
