# NEREID — Implementation Plan

## 1. Principles
Repair the starter; do not rewrite it. One NestJS modular monolith. Science is pure TypeScript with no Nest, DB or HTTP imports. Order: correct rules → durable integrity → API → usable UI → operations → polish.

## 2. Target structure
```
src/
  main.ts  app.module.ts
  domain/        manifest.ts rules.ts scoring.ts forecast.ts planner.ts reconstruction.ts types.ts
  auth/          auth.controller.ts jwt.guard.ts roles.ts dto/
  dive/          dive.controller.ts dive.service.ts preview.service.ts dto/
  persistence/   entities/ migrations/ data-source.ts ledger.repository.ts
  cache/         cache.service.ts
  observability/ metrics.ts request-id.middleware.ts error.filter.ts health.controller.ts
web/src/         main.jsx api/ state/ hooks/ pages/ components/
tests/           unit/ oracle/ integration/ e2e/
scripts/         (existing names) + oracle.cjs lockdemo.cjs reconcile.cjs
docs/            report, operations, decisions, AI_USAGE, evidence/
```
Restructuring breaks three things; fix them in the same commit: `tsconfig.json` include (`src/*.ts` → `src/**/*.ts`), `require("../dist/…")` paths in scripts and tests, and test globs. Keep `dist/main.js`.

Names: files `kebab-case.ts`; classes `PascalCase`; functions and variables `camelCase`; React components `PascalCase.jsx`; hooks `useX`; DB `snake_case` for new columns; tests `*.test.cjs`.

Dependency direction: controller → service → domain + repository. Domain receives the manifest and model **as arguments**; no module-level globals.

## 3. Key design decisions
| # | Decision | Reason / reconsider if |
|---|---|---|
| D1 | Deduct energy in `send`; `resolve` only adds the copy and advances | R4 |
| D2 | Memo key = step, energy, holdings of all nodes as bitmasks | P1; reconsider if limits grow beyond 6 packets/4 nodes |
| D3 | Dive row stores frozen manifest, model and opening holdings. `SCENARIO` only chooses what **new** dives get | R7 |
| D4 | Advisory xact lock on `hashtext(dive)`, then row `FOR UPDATE`, `lock_timeout` about 2 s | Covers the no-row case; hash collisions only serialize, never corrupt |
| D5 | Command table stores actor, fingerprint, original response | D5 |
| D6 | Cache key `dive:{id}:v{version}:{modelId}`; live read gets current version from PostgreSQL, then the cache | No stale latest view; costs one cheap query. TTL about 60 s |
| D7 | Migrations: `001` = starter schema, `002` = new columns, constraints, append-only trigger on the journal. Backfill old dives from the deployment manifest. `synchronize` off for PostgreSQL | Demonstrates the upgrade |
| D8 | One model file: `{ type, version, featureOrder, divisors, weights or table, dataHash, seed }`; serving, training, evaluation import the same transform | Fixes the 20/25 mismatch |
| D9 | Choose among constant, logistic, table on batches 76–90 Brier; then refit on 1–90; then run 91–120 once | No leakage |
| D10 | Keep 5 s polling | Meets the 10 s rule |
| D11 | Scientific assumption: per-receiver matching is independent given point and delay | Sum of squares separates by receiver |

## 4. Validation and errors
- `manifest.validate()` returns all problems; runs at startup and before launch; failure writes nothing (R8). Also check 4–12 windows, ≤6 packets, energy 0–24, distinct anchors, positive speed.
- Per-action DTO validation; whitelist; reject forbidden fields.
- One exception filter gives the error shape in the contract. Domain throws typed errors; only the API layer maps them to HTTP.
- Never log bodies of `/login`, authorization headers or passwords.

## 5. Algorithms
- **Planner:** recursive expectation with memo; compare with tolerance 1e-6, then cost, then code-point order (not `localeCompare`). Greedy baseline is evaluated by the same recursion with its fixed choice.
- **Trace probability:** follow the chosen policy and return 1 if B, M, TX are at Ice at the end, weighted by q. Exact, no simulation needed.
- **Reconstruction:** per grid point, delay and receiver, try all order-preserving 3-peak combinations; drop any with a residual over tolerance. Add a tiny epsilon only for floating-point equality at exactly 12.
- **Oracle:** separate enumeration in `tests/oracle/` that imports nothing from `domain/planner`.

## 6. Tests (≥24; write failing test first for each defect)
| Layer | Min | Covers |
|---|---|---|
| Unit (domain) | 14 | energy on loss, illegal sends, scoring, tie-break, clock precision, order/distinct peaks, inclusive tolerance, all five verdicts, manifest rejection |
| Oracle | 2 | ≤5 windows from recorded seeds; values within 1e-9, identical actions |
| Integration (real PostgreSQL + Redis) | 8 | 401/403/409, replay of same key, changed payload, two concurrent commands, no-row race, rollback, historical cache, Redis down, migration upgrade |
| Browser (Playwright, proposed) | 3 | full three-role dive; history preview and return to live; lost response retry without double spend |

## 7. Order of implementation
Each phase ends with a commit and passing checks.

| Phase | Work | Acceptance |
|---|---|---|
| 0 Baseline | Private repo, tag `baseline`, board, run baseline | 8 tests pass, tag pushed |
| 1 Rules | D1, legality, score, manifest validation | Drift log ends energy 0, score 107; passage 72 |
| 2 Science | Reconstruction, planner, oracle | All §5 model-independent values; `npm run oracle` agrees; launch advice matches your oracle |
| 3 Model | Split, three methods, report, shared transform | Live `p` equals evaluation output; metrics reproducible |
| 4 Integrity | Freeze, idempotency, locks, migrations, journal, replay | Two clients on one version: exactly one 201; same key returns identical body; replay has no divergence |
| 5 API + cache | Contract, errors, preview, export, cache | Contract tests pass; reads correct with Redis stopped |
| 6 UI | Routes, three consoles, tree, grid, history, previews, export/print, accessibility | Full dive from three browsers at 390 and 1366 px; keyboard only |
| 7 Operations | Compose, metrics, dashboard, alerts, load, outage, restore | Both `X-Node` values seen; p95 and errors recorded; restored replay agrees |
| 8 Release | CI gates, one image promoted, staging, rollback, clean-room launch | Digest identical across environments; rollback keeps records |
| 9 Submission | Reports, ZIP, rehearsal of the viva | Deliverables checklist complete |

Start CI (checks only) in phase 1 and write evidence as you go.

## 8. If time is limited
The paper slot is 90 minutes, which is very tight for the full brief. The budgets below are limits for cutting scope, not predictions. Confirm the real deadline first.

| Budget (min) | Do | Cut line |
|---|---|---|
| 0–5 | Phase 0 | |
| 5–35 | Phases 1–2 **in the existing files**, no restructure; tests with each fix | Most important |
| 35–50 | Idempotency fingerprint + stored response, cache key, Prometheus `job_name`, three-method evaluation | |
| 50–65 | UI: missing advice detail, deep link, omit/alternate-q preview | |
| 65–75 | Compose run, one load run, screenshots | Skip if Docker fails |
| 75–90 | PDF report, honest "not done" list, ZIP | Never skip |

In this mode, extend `schema.sql` carefully and defer migrations only if you must, and say so in the report.

## 9. Risks
| Risk | Response |
|---|---|
| Examiner changes inputs | No hardcoding; manifest validation; UI derives nodes and windows from data |
| Docker/registry/runner unavailable | Demonstrate locally; mark release items unverified |
| SQL.js passes but PostgreSQL fails | Integration tests on PostgreSQL only for concurrency claims |
| Viva: cannot explain generated code | Small commits; explain each algorithm in your own words |
