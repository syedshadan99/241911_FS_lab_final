# Engineering & Scientific Decision Records (`E2`)

Four significant decisions governing NEREID (`mission/release`).

## ADR-01 — Full-precision clock correction & all-survivor acoustic classification (Scientific Assumption)
- **Constraint:** Explorer recorders drifted linearly between mission times `0` and `20,000 ms`, producing an apparent reversal (Kite `11820` vs Bell `8154`). Only 3 ordered distinct peaks per receiver may explain Kite's 3 emissions within `±12 ms` inclusive per residual.
- **Competing options:**
  1. Starter approach: round corrected timestamps to integer milliseconds, pick nearest peak (allowing reuse), filter on RMS, classify Mirror as `Reflection` (lowest-RMS survivor).
  2. Strict model (chosen): keep full IEEE-754 floating-point precision in `20000·(r−a)/(b−a)`, enforce ordered distinct peak matching minimizing SSE per receiver, reject any candidate with `|residual| > 12 ms`, and classify over the **entire** admissible set.
- **Selected approach:** Option 2 in `src/domain/acoustics.ts`. Bell `8154` corrects to `11488.465 ms` (after Kite `10000.000 ms`). Janus yields 1 fit (`Delayed`, `(900,600)`, delay `320 ms`, RMS `1.928001 ms`). Mirror yields 2 fits (`(300,900)` delay `0 ms` and `(600,600)` delay `480 ms`) → **`Ambiguous`**.
- **Assumption & reconsideration trigger:** Assumes constant linear clock drift, fixed 2D positions, constant sound speed, and no cross-recorder matching constraint. Reconsider if calibrated direct-pulse experiments show nonlinear drift, variable sound speed, or shared instrument processing latency (which can mimic a positive delay without indicating intelligence).

## ADR-02 — Charge energy on send acceptance & freeze manifest/model per dive
- **Constraint:** An accepted transmission consumes an acoustic slot and battery energy before the relay outcome is known; historical dives must remain reproducible even if files change later.
- **Competing options:**
  1. Starter approach: charge only on `received`, read global `data/mission.json` / `data/model.json`.
  2. Atomic commit & freeze (chosen): debit full window cost on `send` acceptance (`InTransit`), advance window on either `received` or `lost`, and persist `manifestId`, `modelId`, frozen manifest, and forecasts per dive at launch.
- **Selected approach:** Option 2 (`src/dive.ts`, `src/persistence/migrations.ts`). Rehearsals reproduce exact scores (Janus `107`, Mirror `72`), and `tests/frozen.test.cjs` confirms a persisted Janus dive survives restart under `SCENARIO=mirror`.
- **Reconsideration trigger:** Only if the exam operating agreement changes refund semantics or permits mid-dive recalibration.

## ADR-03 — Exact DP planner over full holdings + energy state
- **Constraint:** Up to 12 windows, 6 packets, 4 nodes, and 24 energy units. Equal surface scores can hide different underwater holdings (e.g., TX at Bell after W1 vs lost W1).
- **Competing options:**
  1. Greedy highest-value packet heuristic (fast, suboptimal by `27.432` points at Janus launch).
  2. Surface-score-only memoization (incorrectly collapses distinct relay topologies).
  3. Full bitmask DP memoization (`24`-bit holdings + `5`-bit energy per window, chosen).
- **Selected approach:** Option 3 (`src/domain/planner.ts`). Verified against an independent brute-force tree oracle (`scripts/oracle.cjs`, seed `241911`, 3,086 Mirror nodes, 12 synthetic trees, max diff `≤ 1e-9`). Solves Janus (`49,962` states) in ~65 ms and 12-window synthetic max (`107,866` states) in ~70 ms.
- **Reconsideration trigger:** If link outcomes become correlated (requiring failure-history state) or node/packet counts grow enough to exceed memory/time budgets.

## ADR-04 — Transaction-scoped advisory lock + versioned Redis read-through cache
- **Constraint:** Two API replicas (`east`, `west`) share PostgreSQL and Redis. Concurrent commands on the same dive — including an unopened dive with no row — must not both commit the same version, and historical `?at=n` reads must never collide in cache.
- **Competing options:**
  1. Row-level `SELECT ... FOR UPDATE` only (cannot serialize racing first launches on an absent row).
  2. Unversioned cache key with delete-after-commit (risks stale reads and cross-version pollution).
  3. Advisory lock on dive name hash + row lock + immutable append-only journal + versioned Redis keys (`dive + generation + version + release`, 60s TTL) with DB fallback (chosen).
- **Selected approach:** Option 3 (`src/store.ts`, `src/persistence/cache.ts`, `src/persistence/migrations.ts`). Verified via `docs/evidence/database.json` (lock wait `55P03` at `2,006.95 ms`, unrelated dive `57.10 ms`, 0 blocked rows) and `docs/evidence/resilience.json` (commits succeed with Redis stopped; DB outage returns `503`, distinct from unopened `v0`).
- **Reconsideration trigger:** Hash collisions causing contention across unrelated dive names, or high-churn deployments needing longer retention / replica read scaling.
