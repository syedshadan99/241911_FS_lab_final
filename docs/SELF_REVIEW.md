# Self-Review (`E2`)

Checklist performed on branch `mission/release` at `df8ac1c` (after independent re-verification of code and evidence).

## What Holds Up Well
- **Rules & domain correctness:** Energy debits on `send` acceptance even when lost; Drift publishes v20 with energy `0`, score `107`, verdict `Delayed`; Passage publishes v11 with energy `0`, score `72`, verdict `Ambiguous`. `data/mission.json`, `mirror.json`, `drift.json`, `passage.json`, and `archive.json` are unchanged from `baseline`.
- **Science & planner independence:** `scripts/oracle.cjs` (`seed: 241911`, 3,086 Mirror nodes, 12 synthetic trees, tol `1e-9`) and exhaustive 6-peak acoustics enumeration (`tests/acoustics.test.cjs`) independently confirm the runtime algorithms. Logistic model training and serving share the `range/25` feature transform (`0.9728336171103893` on Janus W1).
- **Integrity across replicas:** Live Compose integration tests (`8/8` on `http://127.0.0.1:8180`) confirm strict DTOs, RBAC, racing commands committing once, verbatim same-key replay, isolated previews, and `?at=` historical cache isolation. `docs/evidence/database.json` proves advisory lock serialization (`55P03`), 40,022-row index scan, immutability triggers, and `pg_dump`/`pg_restore` replay agreement.
- **Measured resilience:** Live `load.cjs healthy` (`660.6 ops/s`, `west: 500`/`east: 500`, read p95 `56.92 ms`, `0` unexpected) and `outage.cjs` (`381.7 ops/s`, `east: 1000`, read p95 `51.48 ms`, `0` unexpected, `NereidRedundancyLost` fired & cleared in `30.3 s`, `120/120` reconciled).
- **Hygiene:** No `.env`, secrets, `node_modules/`, `dist/`, `public/`, or `*.sqlite` files are tracked in Git.

## Known Weaknesses & Honest Limitations
1. **No remote PR / CI run / GHCR promotion yet:** `.github/workflows/release.yml` and `ops/release.sh` exist and `staging-before.json` tested the script against a local registry (`127.0.0.1:5123`), but real GitHub PR review, CI run URL, and protected environment approval are still pending.
2. **No independent usability study (`U7`):** Requires a real second person to test the UI and motivate a change.
3. **Single-host Docker VM:** Both replicas, PostgreSQL, and Redis share one host laptop (4 GB Docker VM), so load metrics reflect local container contention rather than multi-node network latency or DB failover.
4. **3 moderate `npm audit --omit=dev` advisories:** Inside TypeORM's dependency tree; `npm audit fix --force` introduces a breaking major upgrade and was deliberately skipped.
5. **Original Playwright hang non-reproducible:** Cleaned up undisposed `route.fetch()` and unguarded context closes in `e50e0ca`; 3 subsequent runs exited cleanly, though the initial one-off hang cannot be guaranteed eliminated solely by that edit.
6. **`NereidSlowResponses` alert:** Verified synthetically via `promtool`, not triggered live under artificial latency.

## Student Personal Review Note
- [ ] Before viva, walk through one click in `web/Network.jsx` → `web/session.jsx` → `src/http/api.ts` → `src/store.ts` → PostgreSQL `decision` row → `scripts/replay.cjs`.
- [ ] Practice editing one manifest value (e.g., Trace bonus or window cost) and verifying the updated policy/score live.
