# NEREID — Full Requirements Audit

- **Source of truth:** `Final Exam FSWD Lab Fall 2026 Slot 2.pdf` (10 pages, 150 marks) over `doc/REQUIREMENTS.md`.
- **Audited revision:** `db70ff0` (`mission/release`; updated after Step 2 List A fixes). Note: `git diff 98c8deb --stat -- src/ web/ ops/ data/` is empty, so committed evidence from `98c8deb` still describes the current runtime code.
- **PDF vs `REQUIREMENTS.md` differences noted:**
  - PDF p. 1 says "Umbra repository"; supplied repo is Nereid (same artifact).
  - PDF p. 1 & p. 10 require a **PDF exam report**, **operations guide**, **file manifest**, and **`<rollno>.zip`** excluding credentials, `node_modules`, and generated builds (`dist`, `public`).
  - PDF p. 8 explicitly requires **triggering at least one alert** in the isolated environment, **dashboard evidence**, and a **concise incident report**.
  - PDF p. 9 explicitly requires a **reviewed pull request**, **remote CI run**, **self-review**, **work record**, **3+ ADRs (≥1 scientific)**, and **AI-assistance log**.
  - PDF p. 6 explicitly requires an **independent usability observation** and the change it caused.
  - Exam rule: `data/model.json` is kept at its current committed version (`logit-260244f05e99`); no supplied data files were altered.

## Verification Run in Step 1 (all read-only against `e50e0ca`)

| Check | Command | Result |
|---|---|---|
| Build | `npm.cmd run build` | PASS (`tsc` + Vite build, 3.67s) |
| Format + types | `npm.cmd run check` | PASS (Prettier clean, `tsc --noEmit` exit 0) |
| Unit tests | `npm.cmd test` | PASS (49/49 pass, exit 0) |
| Planner oracle | `npm.cmd run oracle` | PASS (seed `241911`, Mirror `3086` nodes, 12 synthetic trees, tol `1e-9`) |
| Model evaluation | `npm.cmd run evaluate` | PASS (logistic `0.163696`, table `0.173241`, constant `0.221341` on 480 final rows) |
| Browser E2E | `npm.cmd run e2e` | PASS (3/3 pass, clean exit in 18.7s) |
| Docker daemon | `docker info` | PASS (Server `27.2.0`, linux, 16 CPUs, 3.97 GB RAM) |
| Compose health & targets | `docker compose ps`, `/health`, Prometheus `/api/v1/targets` | PASS (all 7 running services healthy; `east` & `west` both `de9f21e` and `up`) |
| Compose integration | `node --env-file=.env --test tests/integration/*.test.cjs` (`BASE_URL=http://127.0.0.1:8180`) | PASS (8/8 pass, 2.78s) |
| Mirror rehearsal + replay | `SCENARIO=mirror` temp SQL.js + `scripts/field.cjs data/passage.json` + `scripts/replay.cjs` | PASS (v11, energy `0`, score `72`, `Ambiguous`, replay verified) |
| Janus rehearsal + replay | Compose `http://127.0.0.1:8180` + `scripts/field.cjs data/drift.json` + `scripts/replay.cjs` | PASS (v20, energy `0`, score `107`, `Delayed`, replay verified) |
| Tracked hygiene | `git ls-files` check | PASS (no `.env`, `node_modules/`, `dist/`, `public/`, `*.sqlite`, `exports/`) |
| Git remote & tags | `git remote -v`, `git tag` | `origin` = `https://github.com/syedshadan99/241911_FS_lab_final.git`; tags `baseline`, `nereid-v1.0.0` |

*Legend:* `PASS` = proven by command run in Step 1 (or current-code committed JSON evidence explicitly flagged as prior evidence from `98c8deb`). `PARTIAL` = implementation/evidence exists but missing a sub-requirement. `MISSING` = absent. `UNVERIFIED` = exists in repo, not executed or proven.

---

## 1. API, Security & Data Integrity — 20 marks (`D1–D10`, `S1–S3`)

| ID | Status | Proof / Gap |
|---|---|---|
| D1 | PASS | NestJS DI structure verified in `src/main.ts`, `src/http/`, `src/domain/`, `src/persistence/`; `npm.cmd run integration` (strict DTO 400s, request-id header, consistent error shape) 8/8 PASS. |
| D2 | PASS | `tests/integration/api.test.cjs` on Compose (`http://127.0.0.1:8180`): 401 invalid credentials, 403 forbidden actor, 400 extra/wrong fields & bad `?at=`, 409 conflicts, failed commands don't consume keys. |
| D3 | PASS (prior evidence `98c8deb`) | `docs/evidence/database.json` (PostgreSQL `17.12`): `Starter1700000000001` & `Freeze1700000000002` applied, idempotent rerun `Applied []`, legacy v1 state preserved & retryable. Live Compose DB has `migrations = 2`. |
| D4 | PASS | Live Compose integration tests (`racing first launches...`, `original command and receipt...`) + `docs/evidence/database.json` confirm single transaction & version +1. |
| D5 | PASS | Live Compose integration test (`original command and receipt response replay verbatim`) + `tests/e2e/mission.spec.cjs` test 3 (same-key retry after reload). |
| D6 | PASS (prior evidence `98c8deb`) | Live Compose race test passed; `docs/evidence/database.json`: `pg_locks` holder 63 / waiter 60, `unrelatedMs: 57.10`, timeout SQLSTATE `55P03` at `2006.95 ms`, `blockedJournalRows: 0`, `afterRelease: {commits: 1, conflicts: 1}`. |
| D7 | PASS (prior evidence `98c8deb`) | `docs/DATABASE.md` + `docs/evidence/database.json`: 2,000 synthetic dives, 40,022 decisions, warm B-tree index scan documented (0.048 ms). Not re-run in Step 1. |
| D8 | PASS | Live Compose integration test (`historical cache isolation...`) + `database.json` `protectedBefore` / `protectedAfter` = `["update","delete","truncate","frozen"]`. |
| D9 | PASS | Step 1 `scripts/replay.cjs` passed on both Janus (`107`, `Delayed`) and Mirror (`72`, `Ambiguous`). `database.json` records `pg_dump -Fc` / `pg_restore` to distinct PG system ID with identical export & replay. |
| D10 | PASS (prior evidence `98c8deb`) | `database.json` + `tests/integration/api.test.cjs` (`InTransit` boundary, duplicate receipt returns original v3 response, `docs/DATABASE.md` documents sufficient vs derived records). |
| S1 | PASS | `tests/rules.test.cjs` + Step 1 live Janus (v20 `Published`) & Mirror (v11 `Published`) + Compose integration test (`immutable publication`). |
| S2 | PASS | `tests/integration/api.test.cjs` (403 on wrong actor) + `tests/e2e/mission.spec.cjs` test 1 (pilot, relay, scientist in 3 separate browser contexts). |
| S3 | PASS | JWT Bearer enforced; expired HS256 token tested in `tests/integration/api.test.cjs` on live Compose (`401`, `"Session expired. Sign in again."`, matching `X-Request-Id`). |
| Postman | PASS (via Node `pm` shim) | All **36/36** requests & assertions in `ops/Nereid.postman_collection.json` passed against live Compose `http://127.0.0.1:8180` (`docs/evidence/postman.json`, dive `pm-afba6c9f-6cde-46fb-b255-0a28a515b486`). Newman itself is not installed. |

---

## 2. Adaptive Routing & Simulation Rules — 20 marks (`P1–P10`, `R1–R8`)

| ID | Status | Proof / Gap |
|---|---|---|
| R1–R6 | PASS | `npm.cmd test` 49/49 (`rules.test.cjs`, `mission.test.cjs`): lost send spends energy, WAIT free, distinct surface score, Janus `107`, Mirror `72`, manifest limits. |
| R7 | PASS | `tests/frozen.test.cjs` passed in `npm.cmd test` (persisted Janus state survives restart with different default scenario). |
| R8 | PASS | `tests/rules.test.cjs` (9 invalid-manifest rejection tests: energy, cost, reference, windows, packet, anchor, membership, range, clock). |
| P1–P3 | PASS | `tests/planner.test.cjs` (full holdings state, send cost shared, 1e-6 tie-break to lower cost / ASCII id, WAIT free, pending receipt). |
| P4 | PASS | `tests/e2e/mission.spec.cjs` test 2 (`Inspect WAIT`, `.tree`, preview, version link `v1 · launch`) + live advice shape. |
| P5 | PASS | `docs/POLICY.md` + `scripts/policy.cjs` (run in earlier turn; optimal vs greedy advantage, states evaluated, ms, peak RSS bytes, equal-score explanation). |
| P6 | PASS | `npm.cmd run oracle` PASS in Step 1 (`seed: 241911`, `mirrorNodes: 3086`, 12 synthetic trees, `tolerance: 1e-9`). |
| P7 | PASS | `docs/POLICY.md` + `scripts/policy.cjs` + live Compose integration test (`previews are isolated...`, q=0/q=1/removed window/bonus). Note: `scripts/policy.cjs` wasn't re-run inside Step 1 command, only earlier in session. |
| P8 | PASS | `docs/POLICY.md` reports constant vs logistic comparison (`W4` at v7 first divergence: constant picks `LOG` 81.523, logistic picks `WAIT` 94.387 vs `LOG` 94.137). |
| P9 | PASS | `docs/POLICY.md` + `tests/e2e/mission.spec.cjs` (`?v=7` historical revisit). |
| P10 | PASS | Step 1 Mirror rehearsal (`72`, `Ambiguous`) + `docs/POLICY.md` (Mirror TX `40.968` vs WAIT `31.007`; R3 vs Janus W5 contrast). |

---

## 3. Interactive State & Evidence Views — 16 marks (`U1–U7` shared with Console)

| ID | Status | Proof / Gap |
|---|---|---|
| U1 | PASS | `web/` uses `HashRouter`, functional components, controlled forms, Context (`Dive`), Redux Toolkit (`store`), and custom hook (`useStation`). Division of responsibilities documented in `docs/OPERATIONS.md` (`88d474d`). |
| U2 | PASS | `web/Network.jsx` (`role="img"`, dynamic SVG, keyboard-accessible text) + `web/Signal.jsx` (raw/corrected toggle, common axis SVG, Mirror grid) + E2E test 1 & 2. |
| U3 | PASS | Bootstrap 5 imported (`web/main.jsx`), E2E test 1 asserts no horizontal overflow at `390x844` (relay) & `1366x900` (desk). Text labels verified in `web/*.jsx` for `Packet draft`, `Pending receipt`, `Accepted`, `Disconnected`, `Historical`. |
| U4 | PASS | E2E test 1 (`reload` + multi-session convergence), test 2 (`Return to live` refetches v2), test 3 (lost send survives reload + same-key retry, energy stays 16). |
| U5 | PASS | Machine-readable export verified in E2E test 1 (`[20, 107, "Delayed"]`). Print stylesheet verified visually via headless Chrome (`docs/evidence/print-check.pdf`, 3-page Signal room statement on `audit-print-1798714223230`). |
| U6 | PASS | E2E test 1 verifies `Pilot send v12`, `Signal room`, omit-`M` preview (`Insufficient`), and matching `v7` across scientist & pilot sessions. |
| U7 | **MISSING** | No independent usability observation from another person and no documented change motivated by it (`docs/USABILITY.md` absent). |

---

## 4. Responsive Console & Navigation — 14 marks
Covered by `U1–U4` above (5 role journeys PASS, 4 responsive/accessible PASS except written U1 architecture note, 5 visualisation PASS; evidence screenshots exist in `docs/evidence/{login,desk,phone,published,mirror}.png`).

---

## 5. Scientific Reconstruction — 14 marks (`A1–A9`)

| ID | Status | Proof / Gap |
|---|---|---|
| A1 | PASS | `tests/acoustics.test.cjs` (`clock correction preserves the fractional milliseconds at Bell`: `8154 → 11488.465`) + `web/Signal.jsx` shows raw & corrected with units. |
| A2–A6 | PASS | `npm.cmd test` (`acoustics.test.cjs`: 11/11 tests including 12 ms inclusive, 13 ms reject, no peak reuse, ordered matching, tie-breaking, independent 6-peak enumeration of both manifests) + Step 1 Janus (`Delayed`) & Mirror (`Ambiguous`). |
| A7 | PASS | `docs/SCIENCE.md` + `web/Signal.jsx` display all survivors, peak indices, 6 residuals, bounds, clock reversal paradox (Kite 11820→10000.000, Bell 8154→11488.465), non-intelligence caveat, alternative cause (shared receiver latency) & discriminating test. |
| A8 | PASS | `docs/SCIENCE.md` + `web/Signal.jsx` + `tests/acoustics.test.cjs` (`Mirror preserves both explanations and separates hypothetical arrivals`; extra receiver at `(300,900)` m gives 696.073 ms separation; Janus closest rejected `(1200,900)` delay 0, `-112.037 ms`). |
| A9 | PASS | `docs/SCIENCE.md` + `web/Signal.jsx` + `tests/e2e/mission.spec.cjs` (omit `M` → `Insufficient`, `v7` shows `B` only at Ice, remaining contact info). |

---

## 6. Distributed Service Operation — 14 marks (`O1–O5`)

| ID | Status | Proof / Gap |
|---|---|---|
| O1 | PASS | Step 1 `docker compose ps` all 7 running services healthy (`migrate` exited `0`); `east` & `west` on `nereid:local` (`de9f21e`), alternating `/health` responses; Postgres & Redis have no host ports; NGINX blocks `/metrics` (404). |
| O2 | PASS (prior evidence `98c8deb`) | `docs/RESILIENCE.md` + `docs/evidence/resilience.json` (`verified: true`, 33 samples: cold miss, warm hit, post-send v2 miss, Redis-stopped commit & fallback read, Redis restart recovery, DB-stopped 503 vs unopened v0, full 20-command journal check on both replicas). Live Compose cache hit/miss verified earlier in session. Not re-run against `de9f21e` image in Step 1. |
| O3 | PASS | Prometheus targets `east:3000` & `west:3000` both `up`; Grafana dashboard `Nereid | Network` (`uid: "nereid"`) captured visually in `docs/evidence/grafana.png` showing traffic split, `west` scrape dip to `0` & recovery, cache hit ratio, decisions, `0%` 5xx, latency, and RSS. |
| O4 | PASS (1 alert live) | Structured JSON logs (no secrets); `NereidRedundancyLost` **triggered live and cleared** during `scripts/outage.cjs` (`docs/evidence/alert-fired.json`: active `10:47:37Z`, firing `10:47:59Z`, cleared `10:48:10Z`). `NereidSlowResponses` verified synthetically via `promtool` (`docs/ALERTS.md`). |
| O5 | PASS | `docs/INCIDENT.md`, `docs/evidence/load-healthy.json` (`660.62 ops/s`, `west:500`/`east:500`, read p95 `56.92 ms`, `0` unexpected, `120/120` reconciled) & `docs/evidence/load-interrupted.json` (`381.74 ops/s`, `east:1000`, read p95 `51.48 ms`, `0` unexpected, `120/120` reconciled, `30,308 ms` loss). |

---

## 7. Testing & Release Engineering — 14 marks (`E3–E6`)

| ID | Status | Proof / Gap |
|---|---|---|
| E3 | PASS | 49 unit + 9 live PG/Redis Compose integration + 3 Playwright E2E = **61 automated tests** (≥24 required), plus 36/36 Postman checks, seeded oracle (`241911`) & acoustics exhaustive checks (`1e-9`). |
| E4 | PARTIAL | `.github/workflows/release.yml` exists (lockfile install, format/types, build, tests, audit, Trivy scan, artifact retention). Local `docs/evidence/audit.json` (3 moderate, 0 high/critical) and `container-before.json` exist. **Gap:** no actual **GitHub Actions run URL** proving CI executed and blocked a failing check remotely. |
| E5 | PARTIAL | `ops/release.sh` + `docs/DELIVERY.md` + local `docs/evidence/staging-before.json` (local registry `127.0.0.1:5123` staging/rollback record from `98c8deb`). **Gap:** no remote GHCR digest, no protected GitHub `staging`/`mission` environment approval, and no live failed-release + rollback run recorded against `de9f21e`/`e50e0ca`. |
| E6 | PASS (prior evidence `fbb96d6`) | `docs/evidence/clean.json` + `docs/evidence/clean-tests.txt` + `scripts/clean-check.cjs`: clean-room launch (`unchanged` → 107, `bonus-plus-ten` → 117, `passage` → 72, all `replay: true`). Note: `docs/evidence/clean.json` recorded revision `98c8deb`, not `e50e0ca`. |

---

## 8. Link Prediction — 12 marks (`M1–M6`)

| ID | Status | Proof / Gap |
|---|---|---|
| M1–M2 | PASS | `tests/forecast.test.cjs` (archive batches kept together; test labels cannot affect weights; deterministic refit; rare table shrinkage explained in `docs/FORECAST.md`). |
| M3–M4 | PASS | Step 1 `npm.cmd run evaluate` output + `docs/FORECAST.md` (n=480, observed `0.670833`, Brier: logistic `0.163696`, table `0.173241`, constant `0.221341`; 5 equal bins `[0,.2)…[.8,1]`; predeclared short ≤13 `n=252` vs long >13 `n=228` with limits). |
| M5 | PASS | `data/model.json` (`logit-260244f05e99`) stores params, transform, training command, archive hash; Step 1 `tests/forecast.test.cjs` + Compose `api.test.cjs` prove live API `p` equals independent equation (`0.9728336171103893`). |
| M6 | PASS | `docs/FORECAST.md` confirms only pre-transmission `noise`, `turbulence`, `range` are used; `range` ≠ acoustic geometry. |

---

## 9. Individual Engineering Practice — 6 marks (`E1–E2`) & PDF Deliverables

| ID | Status | Proof / Gap |
|---|---|---|
| E1 | PARTIAL | Git repo with `origin`, `baseline` & `nereid-v1.0.0` tags, `docs/BOARD.md` with outcomes/criteria/owners/dependencies/DoD. **Gap:** no **reviewed PR** on GitHub moving a story board → branch → PR → CI → release; repo visibility (private) not verified. |
| E2 | PASS (pending student sign-off) | `docs/DECISIONS.md` (4 ADRs incl. scientific assumption), `docs/AI_USAGE.md`, `docs/WORK_RECORD.md`, `docs/SELF_REVIEW.md` created (`0738e8c`). Student sign-off lines left for `241911`. |
| Exam PDF | PASS | `docs/REPORT.md` exported to `docs/REPORT.pdf` via headless Chrome (Step 3). |
| Ops Guide | PASS | Consolidated in `docs/OPERATIONS.md` (`88d474d`) covering local SQL.js, Mirror Basin, Docker Compose, UI state division, and recovery commands. |
| Submission ZIP | SKIPPED (user) | Per user instruction, no ZIP was generated; user will create `<rollno>.zip` excluding `node_modules`, `dist`, `public`, `.env`, `*.sqlite`, `exports/`. |

---

## 10. Individual Practical Defence — 20 marks
Not automatable (live viva): tracing/adapting a UI interaction (8) and explaining/changing/verifying a server-side decision on unfamiliar input (12).

---

## List A — Gaps Fixable in 1–15 Minutes Each (ordered by marks gained per minute)

| # | Gap & Req ID | Est. Time | Marks / Impact | Action |
|---|---|---|---|---|
| A1 | Live load runs (healthy + replica outage), live `NereidRedundancyLost` alert trigger & clearance, journal reconciliation, and concise incident report (`O4`, `O5`) | 8–10 min | High (~5–7 marks) | Run `node --env-file=.env scripts/load.cjs healthy` and `node --env-file=.env scripts/outage.cjs` against `http://127.0.0.1:8180` (`PROMETHEUS_URL=http://127.0.0.1:9090`), save `load-healthy.json`, `load-interrupted.json`, `alert-fired.json`, and write `docs/INCIDENT.md`. |
| A2 | Engineering records: `docs/DECISIONS.md` (4 ADRs incl. scientific assumption), `docs/AI_USAGE.md`, `docs/WORK_RECORD.md`, `docs/SELF_REVIEW.md` (`E2`) | 8–10 min | High (~4–6 marks) | Write factual records grounded strictly in git commits (`0cfaca2`..`e50e0ca`) and real checks; leave placeholders clearly marked for student sign-off/personal observations. |
| A3 | Consolidated `docs/OPERATIONS.md` + U1 React state division note (Context vs Redux vs `useStation`) + expired-JWT test (`U1`, `S3`, Ops Guide deliverable) | 5–6 min | Medium (~2–4 marks) | Document Context/Redux/`useStation` responsibilities, add one expired-token test to `tests/integration/api.test.cjs` (or `tests/rules.test.cjs`), and consolidate clean-launch + ops runbook into `docs/OPERATIONS.md`. |
| A4 | Capture Grafana dashboard screenshot (`O3`) and verify print stylesheet via headless Chrome PDF of Signal/Journal view (`U5`) | 4–5 min | Medium (~1–2 marks) | Use Chrome/Playwright to save `docs/evidence/grafana.png` from `http://127.0.0.1:3100/d/nereid` and `docs/evidence/print-check.pdf` for print layout verification. |
| A5 | Run Postman collection checks via Node/Newman-equivalent script or `npx newman` (`D1` / Postman deliverable) | 3–5 min | Low–Med (~1 mark) | If `newman` is cached/installable without altering `package.json`, run `ops/Nereid.postman_collection.json` against `http://127.0.0.1:8180`; otherwise verify the collection JSON variables/requests match `http://127.0.0.1:8180` and record exact result. |
| A6 | Build `file-manifest.txt` and submission `<rollno>.zip` excluding `node_modules`, `dist`, `public`, `.env`, `*.sqlite`, `exports/` (PDF p. 1/10 deliverable) | 3–4 min | Deliverable gate | After Step 3 `docs/REPORT.pdf` is generated, create `241911.zip` and verify contents list (no secrets/deps/builds). |

*(Note: Step 3 already covers writing `docs/REPORT.md` and exporting it to PDF via Chrome headless, ~8–10 min.)*

---

## List B — Bigger or Blocked Gaps (need you / external access / another person)

| # | Gap & Req ID | Reason / What Is Needed From You |
|---|---|---|
| B1 | GitHub private repo verification, reviewed PR, branch protection, story board → PR → CI → release trail (`E1`, `E4`) | Requires your GitHub account, a reviewer/collaborator (or documented solo-course constraint), pushing `mission/release`, opening/reviewing a PR, and capturing the real GitHub Actions run URL. |
| B2 | Remote GHCR publish, protected `staging`/`mission` environments, self-hosted runners, approval gate, and remote rollback drill (`E5`) | Requires GitHub Actions runners (`nereid-staging`, `nereid-mission`), `RELEASE_DIR` secrets/credentials, GHCR write permission, and separate environment approval. Local `staging-before.json` proves the script logic only. |
| B3 | Independent usability observation & resulting UI change (`U7`) | Requires a real second person to use the app and report an observation, then implementing and testing one small UI change based on their feedback. |
| B4 | Individual practical defence / viva (`20 marks`) | Live oral/practical exam: tracing/adapting a UI interaction (8) and changing/verifying a server-side decision on unfamiliar input (12). Student must own and practice explaining every decision personally. |
| B5 | Final Google Classroom submission & personal ownership sign-off (`E2`, PDF p. 1) | Only you can sign off `docs/SELF_REVIEW.md` / `docs/AI_USAGE.md` accurately as your own work, confirm repo privacy, and upload `<rollno>.zip` + repo/release URLs to GCR before the deadline. |
| B6 | Refreshing `docs/evidence/database.json` and `docs/evidence/clean.json` at final HEAD (optional, low priority) | Code under `src/`, `web/`, `ops/`, `data/` is unchanged since `98c8deb`, so existing evidence still applies, but re-running `database-check.cjs` and `clean-check.cjs` would take ~2–3 min each (and `clean-check.cjs` clones the committed tag in a temp dir). |
| B7 | 3 moderate `npm audit --omit=dev` advisories | Pre-existing in TypeORM's dependency tree; `npm audit fix --force` is a breaking TypeORM upgrade (explicitly avoided per `doc/PROJECT_CONTEXT.md`). Document as accepted risk with reasoning. |
