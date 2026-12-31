# NEREID — Project Context

## 0. Instructions for coding agents
1. Read in order: this file → `REQUIREMENTS.md` → `API_CONTRACT.md` → `IMPLEMENTATION_PLAN.md` → `TASKS.md`.
2. Work one task at a time. A task is done only when its acceptance check passes.
3. Do not edit `data/mission.json`, `mirror.json`, `drift.json`, `passage.json`, `archive.json` to make tests pass.
4. Never hardcode ids, values, window count or energy: the examiner changes inputs.
5. Do not claim anything works (Docker, CI, restore, load) without having run it. Record output as evidence.
6. Append significant AI assistance to `docs/AI_USAGE.md`: claim, how it was checked, decision.
7. Never commit `.env`, passwords, tokens or databases.

## 1. Starter repository (`Nereid/`)
| Path | Content |
|---|---|
| `src/main.ts` | Controllers, guard, JWT login, metrics, logging, static files |
| `src/dive.ts` | DTOs, state machine |
| `src/ocean.ts` | Manifest loading, forecast, score, planner, reconstruction |
| `src/store.ts` | TypeORM entities, ledger, lock, cache |
| `web/main.jsx`, `style.css` | Whole React client |
| `scripts/` | setup, field, rehearsal, replay, train, evaluate, load, generate |
| `tests/mission.test.cjs` | 8 shallow tests |
| `compose.yaml`, `ops/`, `.github/workflows/release.yml`, `Dockerfile` | Deployment |

Stack (fixed by brief and starter): TypeScript, NestJS 11, TypeORM, PostgreSQL 17, Redis 7, React 19, React Router, Redux Toolkit, Context, Bootstrap 5, Vite, NGINX, Prometheus, Grafana, Docker Compose, GitHub Actions, `node:test`. Node 22.12+ or 24. Local profile: SQL.js.

The ZIP has **no Git history**. Commit it unchanged and tag `baseline` before any edit.

## 2. Baseline run (Node 22.24, on a copy)
`npm ci`, build, 8/8 tests and `npm run check` pass. `npm audit --omit=dev` reports 3 moderate findings; the offered forced fix is a breaking TypeORM upgrade, so assess it and do not use `--force`. Docker, PostgreSQL, Redis, the browser UI and CI were **not** run.

## 3. Defects

### Reproduced by running the starter
| # | Defect | Evidence |
|---|---|---|
| 1 | Lost send costs no energy | Lost W1 send left energy 17, must be 16 |
| 2 | Planner advice wrong | Launch: LOG = TX = 91.03. Independent: TX 99.18, LOG 90.88 |
| 3 | Reused command key with another packet is accepted | 200 instead of 409 |
| 4 | Mirror verdict wrong | `Reflection`; delays 0 and 480 both survive → `Ambiguous` |
| 5 | Training scales range by 25, serving by 20 | Test Brier: serving 0.17342, stored model 0.16370 |

### Found by reading the code (write a failing test before fixing)
- Planner memo key omits underwater holdings; tie-break ignores cost and 1e-6, uses `localeCompare`.
- Corrected times are rounded. Matching takes the nearest peak (no order or distinctness), filters on RMS not each residual, never yields `Ambiguous`, and allows a verdict path that ignores mixed delays.
- Cache key ignores `?at=`, so historical reads can return another version; delete-after-commit can leave stale data; no invalidation is tied to version.
- Replay returns current state, not the original response; no request fingerprint.
- Manifest and model are process-global, not frozen per dive. No manifest validation.
- No migrations (`schema.sql` + SQL.js `synchronize`), journal is mutable and lacks model/catalogue identity.
- `ops/prometheus.yml` uses `dive_name` where `job_name` is required; dashboard queries `up{dive=…}` instead of `job`.
- CI rebuilds the image for publish (not the tested one); no audit, scan, retained results or staging.
- UI: `HashRouter` without dive/version links; Redux only holds an omit selection; no preview, tree or grid; coordinates and node set are hardcoded in `Network`.
- DTO allows `packet`/`outcome` on any action. Postman collection lacks send, resolve, publish.

## 4. Key domain facts
- Clock anchors: local readings at mission time 0 and 20,000 ms.
- Briefing paradox: Kite 11820 → **10000.000**; Bell 8154 → **11488.465**. The reply is *after* the question. This Bell peak (index 2) **is** used in the surviving fit.
- Exam report must separate model output from claims about life.

## 5. Reference values
Computed by a separate Python script during planning, not by the starter. Re-derive them in your own test oracle before relying on them; you must be able to explain them.

Model-independent:
| Case | Expected |
|---|---|
| Janus, TX+B+M | one survivor: (900,600), delay 320, RMS 1.9280, Bell peaks 2,3,5, Moth 2,3,5 → `Delayed` |
| Mirror, TX+B+M | (300,900) d=0 RMS 0.3138 Bell 1,3,5 Moth 1,2,5; (600,600) d=480 RMS 0.3910 Bell 2,4,6 Moth 3,4,6 → `Ambiguous` |
| Drift log | 20 commands; after W3 = v7 (Ice: B, `Insufficient`); after W6 = v13 (Ice: B, M, TX, `Delayed`); final energy **0**, score 51 + Trace 38 + Terrain 18 = **107**; Provenance lacks LOG |
| Passage (mirror) | 11 commands; final energy 0; Ice TX, B, M; score **72**; `Ambiguous` |

Valid only for the shipped weights with range/25 (recompute if the model changes):
| Dive | Forecast | First action | Alternatives |
|---|---|---|---|
| Janus | logistic | TX 99.176590 | WAIT 92.071218, LOG 90.875547 |
| Janus | constant 0.647917 | TX 79.015556 | WAIT 78.767604, LOG 77.689855 |
| Mirror | logistic | TX 40.967929 | WAIT = LOG 31.007426 |
| Mirror | constant | TX 32.280266 | WAIT = LOG 28.736426 |

The first action does not differ between the constant and logistic models; P8 needs a later divergence or the margin. Full-holdings memo on Janus: about 50k entries, well under 1 s. Count your own states.

## 6. Course reference (`CLOUDPILOT-VIVA-PREP-40MIN.html`)
It describes a **different project**. Use it for viva vocabulary, not requirements.

| Topic | Verdict |
|---|---|
| Idempotency with request hash + saved response; transactions and locks; checksum-style safe migrations; append-only audit; strict DTOs; adapter separation; Context vs Redux vs hooks; honest limitations | Useful, applies here |
| Session cookies + CSRF | **Conflicts**: brief requires JWT bearer. Be ready to explain the XSS trade-off of `sessionStorage` |
| Raw `pg`, no ORM | **Conflicts**: brief requires TypeORM |
| Gemini/AI, outbox/worker, Bloom filter, money BigInt, Neon, Railway | Not required |

## 7. Ambiguities and assumptions
| Item | Assumption |
|---|---|
| PDF says "Umbra repository"; supplied one is Nereid | Same thing (title and content are Nereid). Mention to instructor if possible |
| Actual submission deadline | On Google Classroom, unknown here. Plan is priority-ordered so it can be cut |
| Short/long link boundary | **Declared now:** short ≤ 13, long > 13 (midpoint of 1–25). No per-range result was inspected; only overall test metrics of the starter model were seen |
| Third model | Smoothed probability table (the brief explicitly allows it) |
| `scripts/generate.cjs` reveals the data generator | Never use its coefficients for model choice (leakage) |
| Git remote, registry, runner, Docker availability, independent usability tester | Needed from the student; no assumption |
