# NEREID — Final Examination Report

**Course:** CS-301L Full Stack Web Development Lab (Fall 2026, Slot 2)  
**Student Roll No:** `241911` · **Date:** December 31, 2026  
**Repository:** `https://github.com/syedshadan99/241911_FS_lab_final.git`  
**Branch / Release:** `mission/release` (from tag `baseline`, release tag `nereid-v1.0.0`, container image built at `de9f21e`)  
**Note:** The PDF briefly refers to the "Umbra repository"; the supplied starter is NEREID (same artifact). All supplied data files (`mission.json`, `mirror.json`, `drift.json`, `passage.json`, `archive.json`) remain unmodified from `baseline`. `data/model.json` is kept at its committed version `logit-260244f05e99`.

---

## 1. What Was Built

NEREID is a three-role mission control system (**pilot**, **relay**, **scientist**) built with NestJS 11, TypeORM, PostgreSQL 17, Redis 7, React 19, React Router (`HashRouter`), Redux Toolkit, Context, Bootstrap 5, Vite, NGINX, Prometheus, Grafana, and Docker Compose (with SQL.js for single-laptop local mode).

- **Simulation & Frozen Campaigns (`src/dive.ts`, `src/domain/manifest.ts`):** Validates manifests before writing anything; debits window energy on `send` acceptance even when lost; enforces `Ready → Open → InTransit → Review → Published` (immutable); freezes `manifestId`, `modelId`, holdings, and forecasts per dive.
- **Link Forecasting (`scripts/train.cjs`, `scripts/evaluate.cjs`, `src/domain/forecast.ts`):** Batch-grouped split (`1–75` fit, `76–90` dev, `91–120` final test; refit on `1–90`). Training and live serving share the exact `range/25` feature transform.
- **Exact Adaptive Planner (`src/domain/planner.ts`):** Full-holdings bitmask DP (`24`-bit holdings + `5`-bit energy per window) with `1e-6` tie-breaking (lower cost, then ASCII packet ID), two-window inspectable tree, greedy baseline comparison, Trace completion probability, and isolated scenario previews (`q=0`, `q=1`, removed window, bonus change).
- **Acoustic Reconstruction (`src/domain/acoustics.ts`):** Full-precision linear clock correction `20000·(r−a)/(b−a)`, ordered distinct 3-peak matching per receiver, inclusive `±12 ms` per-residual tolerance, all-survivor ranking, five verdicts (`Insufficient`, `Unresolved`, `Reflection`, `Delayed`, `Ambiguous`), closest-rejected analysis, and Mirror Basin extra-receiver prediction.
- **Transactional API & Integrity (`src/http/`, `src/persistence/`, `src/store.ts`):** JWT Bearer HS256 auth (45 min, role guard, expired-token `401`), strict action-specific DTOs (`400`), advisory lock + row lock + append-only immutable journal (`migrations` 001/002 + triggers), verbatim same-key replay (`409` on changed payload/version), versioned Redis read-through cache with DB fallback, `scripts/replay.cjs` verifier.
- **Responsive UI (`web/`):** Context (`Dive`), Redux Toolkit (`store` for draft/selection), custom hook (`useStation`), `HashRouter` (`/dive/:id/{network,signal,journal}?v=`), dynamic SVG contact network with text equivalent, raw/corrected pulse axis, Mirror coordinate grid, non-color state labels, reload-safe same-key retry, and printable/exportable evidence.
- **Operations (`compose.yaml`, `ops/`):** Two replicas (`east`, `west`) behind NGINX (`/metrics` blocked with `404`), PostgreSQL 17 & Redis 7 internal-only, Prometheus alert rules (`NereidRedundancyLost`, `NereidSlowResponses`), provisioned Grafana dashboard (`Nereid | Network`), and `scripts/{load,outage,resilience,database-check,clean-check}.cjs`.

---

## 2. How to Run

On Windows PowerShell where `npm.ps1` is blocked, use `npm.cmd`.

**Local SQL.js (Janus Trench):**
```powershell
npm.cmd ci
npm.cmd run build
npm.cmd test
npm.cmd start
```
Open `http://127.0.0.1:3000/` in three separate sessions: `pilot`/`pilot-local`, `relay`/`relay-local`, `scientist`/`scientist-local`. For **Mirror Basin**, set `$env:SCENARIO="mirror"; $env:DB_FILE="mirror.sqlite"; npm.cmd start`.

**Docker Compose stack (uses untracked `.env` created by `node scripts/setup.cjs`):**
```powershell
$rev = (git rev-parse --short HEAD).Trim()
docker build --build-arg "RELEASE_ID=$rev" -t nereid:local .
docker compose up --no-build -d --wait
```
Endpoints (current lab `.env` sets `EDGE_PORT=8180`): app `http://127.0.0.1:8180/`, Prometheus `http://127.0.0.1:9090/`, Grafana `http://127.0.0.1:3100/`. Stop without losing PostgreSQL data via `docker compose down`. See `docs/OPERATIONS.md` for full runbooks and UI state ownership.

---

## 3. Verification Results (Actually Run)

| Check | Result |
|---|---|
| `npm.cmd ci` | Exit `0` (282 packages added in 19s; 3 moderate TypeORM advisories left untouched) |
| `npm.cmd run build` & `npm.cmd run check` | PASS (`tsc` + Vite build, Prettier clean, `tsc --noEmit` exit `0`) |
| `npm.cmd test` | **49/49 PASS** (`acoustics`, `forecast`, `frozen`, `mission`, `planner`, `rules`) |
| `npm.cmd run oracle` | PASS (`seed: 241911`, Mirror `3,086` nodes, 12 synthetic trees, max diff `≤ 1e-9`) |
| `npm.cmd run evaluate` | PASS (Logistic `0.163696`, Table `0.173241`, Constant `0.221341`, `n=480`) |
| `npm.cmd run e2e` | **3/3 PASS**, clean exit (`18.7s`, 3-role Drift, keyboard/tree/preview, lost-send retry) |
| Compose integration (`http://127.0.0.1:8180`) | **9/9 PASS** (incl. expired JWT `401`, RBAC, strict DTO, racing writes, replay, previews, `?at=` cache) |
| Postman collection (`ops/Nereid.postman_collection.json`) | **36/36 PASS** via Node `pm` shim against live Compose (`docs/evidence/postman.json`) |
| Janus Drift & Mirror Passage rehearsals + `replay.cjs` | PASS: Janus v20, energy `0`, score **`107`**, **`Delayed`**; Mirror v11, energy `0`, score **`72`**, **`Ambiguous`** |
| Load: healthy (`load.cjs`, `seed: 7741`, 1,000 ops) | **`660.62 ops/s`**, `west: 500` / `east: 500`, read p50/p95 `24.34 / 56.92 ms`, `0` unexpected, `120/120` reconciled |
| Load: `west` stopped (`outage.cjs`, same seed) | **`381.74 ops/s`**, `east: 1000`, read p50/p95 `26.98 / 51.48 ms`, `0` unexpected, `120/120` reconciled, **`30,308 ms`** loss |
| Live alert drill (`NereidRedundancyLost`) | **FIRED** at `10:47:59Z` (`value: 1`), **CLEARED** at `10:48:10Z` (`docs/evidence/alert-fired.json`) |
| Prior evidence at unchanged code (`98c8deb`) | `database.json` (PG 17 upgrade, lock wait `55P03` at `2,006.95 ms`, 40,022-row index scan `0.048 ms`, triggers, `pg_dump`/`pg_restore`), `resilience.json` (Redis offline fallback, DB `503`), `clean.json` (`107`/`117`/`72`) |

---

## 4. Scientific Findings, Planner Insights & Limits

- **Clock reversal resolved:** Using `20000·(r−a)/(b−a)` at full precision, Kite `11,820 ms` corrects to **`10,000.000 ms`** and Bell `8,154 ms` corrects to **`11,488.465 ms`** — Bell peak #2 arrived **1,488.465 ms after** Kite's first pulse.
- **Janus Trench (`Delayed`, 1 fit):** `(900, 600)` m, delay **`320 ms`**, Bell peaks `2, 3, 5`, Moth peaks `2, 3, 5`, RMS **`1.928 ms`**. Closest rejected candidate `(1200, 900)` m at `0 ms` fails Bell peak #5 by **`−112.037 ms`**.
- **Mirror Basin (`Ambiguous`, 2 fits):** `(300, 900)` m delay **`0 ms`** (RMS `0.314 ms`) and `(600, 600)` m delay **`480 ms`** (RMS `0.391 ms`). Both survive ±12 ms; selecting only the lowest RMS would falsely report `Reflection`. A proposed additional receiver at `(300, 900)` m separates the two hypotheses by **`696.073 ms`** per pulse (prediction only, separate from delivered evidence).
- **Non-intelligence caveat & limits:** A positive delay does **not** prove intelligence or life. Shared processing latency in receiving instruments could mimic a pause; a calibrated direct pulse to an independently timed receiver would discriminate. Models assume linear clock drift, constant sound speed, fixed 2D positions, and independent link failures.
- **Forecast calibration (`logit-260244f05e99`):** Selected on development batches `76–90` (`0.189505` vs table `0.195856`, constant `0.239150`). On held-out batches `91–120` (`n=480`, observed `0.671`): short links `≤13` (`n=252`) Brier `0.1370` (obs `0.774`, mean `0.748`); long links `>13` (`n=228`) Brier `0.1932` (obs `0.557`, mean `0.521`). Only 30 batches contribute, so range differences are descriptive, not causal.
- **Planner & dilemma:** At Janus launch, `TX` scores **`99.177`** vs `WAIT` `92.071`, `LOG` `90.876`, greedy `71.745` (`+27.432` advantage, `96.833%` Trace probability). At Mirror launch, `TX` scores `40.968` vs `WAIT = LOG` `31.007`. Constant vs logistic forecasts first disagree at Drift **W4 (v7)**: constant picks `LOG` (`81.523`), logistic picks `WAIT` (`94.387` vs `LOG` `94.137`). Dropping the Trace bonus from `38` to `0` at W6 shifts preference from `TX` (`62.031`) to `ICE` (`63.830`).

---

## 5. Key Screenshots

### Pilot Desk (1366 px) & Relay Phone (390 px)
![Pilot desk view](evidence/desk.png)

![Relay mobile view](evidence/phone.png)

### Published Janus Statement & Mirror Basin View
![Published Signal room](evidence/published.png)

![Mirror Basin view](evidence/mirror.png)

### Live Grafana Dashboard (`Nereid | Network`)
![Grafana dashboard](evidence/grafana.png)

---

## 6. AI Assistance Used

Recorded in full in `docs/AI_USAGE.md`. OpenAI Codex implemented commits `8b13039`–`fbb96d6` (domain fixes, API/persistence, UI, Compose/CI, evidence). Antigravity verified the codebase, rebuilt `nereid:local` at `de9f21e`, fixed test cleanup in `tests/e2e/mission.spec.cjs` (`e50e0ca`), executed live load/outage/alert drills (`df8ac1c`), added `OPERATIONS.md` + expired-JWT test (`88d474d`), captured `grafana.png` and `print-check.pdf` (`8fb6db4`), verified all 36 Postman requests (`db70ff0`), and compiled this report. No secrets or `.env` values were provided to AI tools.

---

## 7. What Is NOT Done

1. **GitHub PR, CI run URL & remote GHCR promotion (`E1`, `E4`, `E5`):** `.github/workflows/release.yml`, `ops/release.sh`, and local `staging-before.json` (`127.0.0.1:5123`) exist, but pushing `mission/release`, opening a reviewed PR, obtaining a real GitHub Actions run URL, and approving protected `staging`/`mission` self-hosted runners have not been performed.
2. **Independent usability observation (`U7`):** No second person has tested the UI and motivated a documented change.
3. **Individual viva & personal sign-off (`E2`, 20 defence marks):** Student `241911` must review/sign `docs/AI_USAGE.md` and `docs/SELF_REVIEW.md` and defend the system live.
4. **Live `NereidSlowResponses` alert drill:** Validated synthetically via `promtool`; only `NereidRedundancyLost` was triggered live.
5. **Newman CLI & 3 moderate audit advisories:** Postman collection ran via a Node `pm` shim (Newman not installed). `npm audit --omit=dev` retains 3 moderate advisories in TypeORM's tree (`--force` would perform a breaking major upgrade).
6. **Submission ZIP:** Left for the student to package (`241911.zip`, excluding `node_modules`, `dist`, `public`, `.env`, `*.sqlite`, `exports/`).
