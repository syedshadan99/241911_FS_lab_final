# NEREID — Requirements

Source of truth: *Final Exam FSWD Lab Fall 2026 Slot 2.pdf* (10 pages, "operating agreement"). CS-301L, 150 marks, paper time 31 Dec 2026, 14:30–16:00. If this file and the PDF disagree, the PDF wins.

## 1. Task

Turn the supplied starter repository into a three-role mission control system (pilot, relay, scientist). The pilot decides which packets to relay through a fixed sequence of contact windows. The scientist states only what the delivered evidence supports. Preserve the published interfaces and a reproducible path from the starter to the release.

## 2. Mandatory requirements

### 2.1 Simulation rules (R)
- R1 Process windows in file order. Links are one-way. Four nodes, up to 6 packets, 4–12 windows, energy up to 24. Read all values from the manifest.
- R2 A packet starts at its source. Success adds a copy at the receiver; the sender keeps its copy.
- R3 A legal send names one packet the sender holds and the receiver lacks, with cost ≤ remaining energy. WAIT is always allowed and free.
- R4 Energy is spent **when the send is accepted**, whether later received or lost. Only one packet in transit. Either receipt advances the window.
- R5 After the last window: Review. No window may be inserted, repeated or moved.
- R6 Score = value of each distinct packet at Ice + each completed set bonus once. Show base, each bonus, and missing packets per incomplete set.
- R7 Dive name: 1–40 of `a-z 0-9 -`, unique. Manifest, model revision and opening holdings are frozen per dive.
- R8 Validate node references, unique packet and window ids, integer costs, energy, set membership and clock anchors before launch. An invalid manifest writes nothing.

### 2.2 State and roles (S)
- S1 `Ready(v0) → launch → Open → send → InTransit → resolve → Open | Review → publish → Published` (immutable). `wait`: Open → Open or Review.
- S2 Pilot: launch, send, wait. Relay: resolve. Scientist: publish. All read manifest, advice, history, export.
- S3 JWT sessions, server-side permissions, clear feedback for expired, forbidden and stale.

### 2.3 Link prediction (M)
- M1 `data/archive.json`: fit batches 1–75, develop 76–90, final evaluation 91–120. Never split a batch. Final refit on 1–90 is allowed after selection.
- M2 Compare a constant forecast, logistic regression, and a third method. Explain behaviour on rare condition combinations.
- M3 Report n, observed success rate, Brier score for all three; five equal bins `[0,.2) … [.8,1]` with count, mean forecast, observed rate for populated bins.
- M4 Compare reliability on short and long links with a boundary declared **before** seeing final results, with sample sizes and limits of the conclusion.
- M5 Save parameters, feature order, transforms, training command, data revision, seed. Live API and independent evaluation must agree.
- M6 Use only pre-transmission readings. The link `range` is not the acoustic-event geometry.

### 2.4 Planner (P)
- P1 State = next window, energy, distinct packets at **every** node. Frozen forecasts; outcomes independent.
- P2 Terminal value = score at Ice. Send value = `q·S + (1−q)·F`; both branches spend window and energy. WAIT = value of next window. Never add the current score twice.
- P3 Within 1e-6 of the maximum: lower cost, then ASCII-smallest packet id. WAIT costs 0.
- P4 For each legal action show q, cost, expected points, both outcome values, follow-up per branch; label terminal branches. Draw a two-window decision tree with non-committing inspection, linked to the source dive version.
- P5 Baseline: highest catalogue value legal packet, tie ascending id, wait only if none. Evaluate both under the same forecasts. Report advantage at launch, states evaluated, time, peak memory. Explain why equal surface scores can have different optimal actions.
- P6 Exact solution (DP/memo) for the full range. Independent full enumeration for ≤5 windows with one command.
- P7 Previews that never change the record: alternate q for one future window (show action change and expected-point effect); q=0 at one window and q=1 at another, stating how far back each changes the recommendation and the effect on Trace recovery (reproducible calculation, or simulation with seed, trials, uncertainty); remove one future window and explain the effect on an earlier relay.
- P8 Compare the constant-model and chosen-model policies from the same state; report first differing decision, or the margin at one contested window.
- P9 Revisit the recommendation preceding a loss using only information then available.
- P10 Run `mirror.json` separately; report first action value and best alternative; contrast one decision with the Janus Trench.

### 2.5 Reconstruction (A)
- A1 Corrected time `20000·(r−a)/(b−a)` at full precision. Show local and corrected with units.
- A2 Only packets at Ice at the selected version count.
- A3 Per receiver choose 3 **distinct peaks in original order**, matched to the 3 emissions.
- A4 Every grid x, y and listed delay: `predicted = emit + delay + 1000·(|Kite−P| + |P−receiver|)/speed`; residual = observed − predicted.
- A5 Admissible: **every** |residual| ≤ tolerance (12 ms, inclusive) at both receivers. Keep the minimum sum of squares matching per receiver; tie by earliest peak indices (Bell, then Moth). Rank by RMS over 6, delay, x, y.
- A6 Verdict: any of TX/B/M missing → `Insufficient`; none admissible → `Unresolved`; all delay 0 → `Reflection`; all >0 → `Delayed`; mixed → `Ambiguous`.
- A7 Show every survivor, peak indices, 6 residuals, location uncertainty. State that positive delay does not prove intelligence; give an alternative cause and a discriminating observation. Explain the apparent time reversal with original and corrected times.
- A8 Mirror Basin: path grid, select any survivor, trace to original peak numbers; with ≥2 survivors pick two and propose one extra receiver on the grid and compare predictions (else compare with closest rejected). Keep predictions separate from evidence.
- A9 If evidence is incomplete, report the absent recording, last node holding it, and whether any legal contact remained.

### 2.6 API, data, integrity (D)
- D1 NestJS with DI; separate validation, authorisation, science, persistence. Guard, DTOs, request id, consistent errors. Reject unknown fields and fields not belonging to the action.
- D2 400 malformed, 401 bad/absent credentials, 403 forbidden, 409 state conflict. A failed command changes nothing.
- D3 PostgreSQL + TypeORM, constraints, versioned migrations, fresh init, demonstrated upgrade with existing data.
- D4 One transaction for command, state, journal entry and replay response. Version +1 per accepted command.
- D5 Same actor + dive + key + identical command → original response. Same key, different meaning → 409.
- D6 Stale version → 409. Two commands on one version cannot both succeed across replicas, including a dive with no row. Document lock scope/order; demonstrate bounded wait with two connections; other dives progress.
- D7 Actual query plan for history/lookup on a large synthetic set; explain index effect and write cost.
- D8 Journal: version, command identity, actor, action, timestamp, input, catalogue and model identities; protected from ordinary edits. `at=n` = first n commands; beyond latest is invalid; omitted = live.
- D9 Separate replay command from opening data + journal; report earliest divergence. Backup → restore to separate instance → replay agrees. No secrets/tokens in evidence.
- D10 Reproduce an InTransit version without the later outcome; show pilot options, usable surface packets, duplicate-receipt behaviour; state which records are needed to resume and which values are derived.

### 2.7 Frontend (U)
- U1 React Router: contact network, signal room, journal; direct link to dive and version. Functional components, controlled forms, Context, Redux, a custom hook, each with an explained role.
- U2 Network view (active direction, holdings, remaining windows, energy, history) plus keyboard-accessible text equivalent. Pulse trains on a common axis with raw/corrected switch.
- U3 Bootstrap + responsive; demonstrate 390 px relay and 1366 px desk. Draft, pending, accepted, disconnected and historical states not signalled by colour alone.
- U4 Other sessions see accepted actions within 10 s; leaving history refetches; an interrupted response is recoverable without double spending.
- U5 Printable statement and machine-readable package (manifest, model id, decisions, receipts, holdings, score, acoustic evidence).
- U6 Any published statement traceable to peaks → packets → receipts → decisions in the UI.
- U7 One usability observation from an independent person and the change it caused.

### 2.8 Operations (O)
- O1 Compose: one app image ×2 with distinct instance ids, NGINX, PostgreSQL, Redis, Prometheus, Grafana; health checks, persistence, external config; DB/Redis not public; monitoring restricted.
- O2 Redis on a measured read path: keys, expiry, invalidation, fallback; cold, warm, post-commit reads; latest view matches acknowledged version; decisions continue without Redis; DB-down differs from unopened dive.
- O3 Metrics: requests, status classes, latency, cache, replica availability, accepted decisions; bounded labels. Provisioned dashboard: traffic by replica, p95, failure rate, hit ratio, decisions, health.
- O4 Structured logs linking request → replica → outcome → journal; no secrets. Two alerts (redundancy loss, degraded experience) with window, threshold, evidence, response, recovery; trigger one.
- O5 100 warm reads, then 1,000 operations, 20 clients, ≥100 decisions over independent dives; repeat with one replica removed; reconcile keys with journal. Report hardware, data size, mix, throughput, p50, p95 (rank `ceil(.95n)`), errors, conflicts separately. Target live-read p95 < 500 ms, unexpected failures < 1%.

### 2.9 Engineering and release (E)
- E1 Private Git repo, Agile board (outcome, criteria, owner, dependencies, review state), starter kept as baseline, definition of done, one story shown board → branch → reviewed PR → check → release.
- E2 ≥3 recorded decisions (one about a scientific assumption), self-review, work record linked to commits/PRs, AI-assistance log with evidence.
- E3 ≥24 meaningful automated tests (science, API/persistence, concurrency, browser), ≥3 browser journeys, seeded differential tests with stated tolerance, real PostgreSQL and Redis in integration tests. Per material change: reproducer, expected vs observed, reasoning, repeatable check.
- E4 GitHub Actions: lockfile install, format + types, build, tests, dependency audit, container scan, retained results; failures block promotion.
- E5 Immutable image in registry (commit + digest); **same** image to staging then approved examination environment; controlled migration; health, authenticated rehearsal, release id check; failed release and rollback demonstrated.
- E6 Clean launch from empty directory with the release tag, again after a permitted config change.

## 3. Useful (directly supports the activity)
- Golden tests from `PROJECT_CONTEXT.md` §5.
- `scripts/reconcile.cjs` for the load exercise; a seeded small-dive generator.
- One `npm` script per demonstration (replay, oracle, lock demo, query plan).

## 4. Optional (only after all mandatory items)
- Server-sent events (5 s polling already meets U4).
- Heatmap of residuals, animated pulses, extra theming.
- Refresh/revocation of tokens.

## 5. Avoid
- Microservices, queues, workers, outbox, Kubernetes, cloud hosting.
- Replacing NestJS, TypeORM, React, Redux, Vite or JWT.
- LLM or paid AI features; hardware or external datasets.
- Sign-up, user management, password reset.
- CQRS or event-sourcing frameworks, generic repository layers, Bloom filters.
- Items in the CloudPilot viva sheet that the PDF does not ask for (see `PROJECT_CONTEXT.md` §6).

## 6. Deliverables
One ZIP named with the roll number, on Google Classroom, containing:
- [ ] PDF explaining what was done
- [ ] Source, lockfile, data, tests, Postman collection
- [ ] Training and replay commands, deployment config, operations guide
- [ ] Scientific report, individual work record, AI-assistance log
- [ ] Release evidence (board item, revision, test run, digest, deployment, rollback) and exact clean-launch commands
- [ ] Workload generator, raw results, dashboard evidence, incident report
- [ ] File manifest; repository and release references
- Exclude `node_modules`, `dist`, `public`, `.env`, databases, tokens.

## 7. Marks
| Area | Marks | Breakdown |
|---|---|---|
| API, security, integrity | 20 | validated role services 5, transactions/locks 7, command identity 4, history/restore 4 |
| Adaptive routing | 20 | legal transitions 5, optimal decisions 8, independent check 4, revised contact 3 |
| Interactive state views | 16 | state/forms 6, recovery/feedback 5, history/compare 5 |
| Console and navigation | 14 | role journeys 5, responsive/accessible 4, visualisation 5 |
| Reconstruction | 14 | clocks/matching 6, verdict 4, independent reproduction 4 |
| Distributed operation | 14 | balancing/cache 4, telemetry/alerts 5, performance/recovery 5 |
| Testing and release | 14 | tests 5, pipeline 5, deploy/rollback 4 |
| Link prediction | 12 | data/repro 4, evaluation 4, consistent use 4 |
| Engineering practice | 6 | traceability 2, self-review 2, decisions 2 |
| Individual defence | 20 | trace/adapt UI 8, explain/change/verify server decision 12 |

