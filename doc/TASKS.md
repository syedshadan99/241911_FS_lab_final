# NEREID — Tasks

Do in order. Tick only after the **Check** passes. IDs in brackets refer to `REQUIREMENTS.md`. `P#` = priority: 1 essential, 2 important, 3 if time.

## Phase 0 — Baseline
- [ ] T01 P1 Private repo, commit ZIP unchanged, tag `baseline`. **Check:** tag on remote.
- [ ] T02 P1 `npm ci && npm run build && npm test && npm run check`. **Check:** output saved.
- [ ] T03 P2 Board with stories, criteria, owner, dependencies, review state; definition of done [E1]. **Check:** board visible.

## Phase 1 — Rules
- [ ] T10 P1 Spend energy on send [R4]. **Check:** lost W1 → 16.
- [ ] T11 P1 Action-specific DTO; legality errors [D1, D2]. **Check:** extra field → 400; wrong role → 403.
- [ ] T12 P1 Score with missing ids [R6]. **Check:** drift → 107; passage → 72.
- [ ] T13 P1 Manifest validation [R8]. **Check:** each invalid case rejected, nothing written.

## Phase 2 — Science
- [ ] T20 P1 Full-precision clock [A1]. **Check:** 8154 → 11488.465.
- [ ] T21 P1 Ordered distinct matching, per-residual tolerance, ranking, five verdicts [A3–A7]. **Check:** Janus `Delayed` (1 fit), Mirror `Ambiguous` (2 fits).
- [ ] T22 P1 Planner memo and tie-break [P1–P3]. **Check:** unit ties pass.
- [ ] T23 P1 Independent oracle + `npm run oracle` [P6]. **Check:** seeded ≤5-window dives agree.
- [ ] T24 P1 Follow-ups, probability, cost, resource stats [P4, P5]. **Check:** contract shape.
- [ ] T25 P2 Greedy baseline and Trace probability [P5, P7]. **Check:** optimal ≥ greedy on every seed.

## Phase 3 — Model
- [ ] T30 P1 One shared feature transform [M5]. **Check:** API `p` equals script `p`.
- [ ] T31 P2 Batch split; constant, logistic, table; choose on 76–90 [M1, M2]. **Check:** rerun gives identical model file.
- [ ] T32 P2 Brier, bins, short (≤13) vs long report, rare-combination note [M3, M4, M6]. **Check:** `npm run evaluate`.

## Phase 4 — Integrity
- [ ] T40 P1 Command fingerprint and stored response [D5]. **Check:** same key same body; new packet → 409.
- [ ] T41 P1 Transaction, lock order, version conflict, lock timeout [D4, D6]. **Check:** two-connection demo; other dive proceeds.
- [ ] T42 P1 Frozen manifest/model per dive [R7]. **Check:** changing files does not alter an existing dive.
- [ ] T43 P2 Migrations 001/002, append-only journal [D3, D8]. **Check:** upgrade keeps old dive.
- [ ] T44 P2 Replay with divergence report; backup/restore; InTransit inquiry [D9, D10]. **Check:** restored replay agrees.
- [ ] T45 P3 Query plan on large synthetic history [D7].

## Phase 5 — API and cache
- [ ] T50 P1 Error filter, request id, health [D1, O2]. **Check:** DB down → 503, unopened dive → v0.
- [ ] T51 P1 Versioned cache key and fallback [O2]. **Check:** `?at=` correct; works without Redis.
- [ ] T52 P2 Preview endpoint: alternate q, outage, perfect, removed window, bonus, forecast [P7, P8]. **Check:** journal unchanged.
- [ ] T53 P2 Export; complete Postman collection [U5]. **Check:** collection runs a full dive.

## Phase 6 — UI
- [ ] T60 P1 `/dive/:id/{network,signal,journal}?v=` with data-driven network and text equivalent [U1, U2, R7].
- [ ] T61 P1 Role consoles; draft/pending/accepted/offline/history labels; retry with same key [U3, U4].
- [ ] T62 P2 Advice table, two-window tree, previews [P4].
- [ ] T63 P2 Pulse axis, residuals, Mirror grid and path tracing [A7, A8].
- [ ] T64 P2 Printable statement, traceability view, incomplete-evidence explanation [U5, U6, A9].
- [ ] T65 P3 390/1366 px and keyboard pass; independent usability observation and fix [U3, U7].

## Phase 7 — Operations
- [ ] T70 P1 Compose with instance ids, migration job, fixed Prometheus job [O1]. **Check:** targets up; both replicas answer.
- [ ] T71 P2 Metrics, dashboard, logs, two alerts [O3, O4]. **Check:** one alert fired.
- [ ] T72 P2 Load generator, healthy and one-replica-down runs, reconciliation, incident report [O5].

## Phase 8 — Testing and release
- [ ] T80 P1 ≥24 tests including 3 browser journeys [E3]. Grow these with every task above.
- [ ] T81 P2 CI gates, audit, scan, artifacts [E4]. **Check:** a failing test blocks publish.
- [ ] T82 P2 Promote one digest; staging → approval; rollback [E5].
- [ ] T83 P2 Clean-room launch, then after a config change [E6].

## Phase 9 — Evidence and submission
- [ ] T90 P1 Exam report PDF: work done, **what is not done**, scientific finding and limits.
- [ ] T91 P2 Operations guide, ≥3 decision records, self-review, work record, `docs/AI_USAGE.md` [E2].
- [ ] T92 P2 Written answers: director's dilemma (contested contact, Trace bonus change), good decision vs lucky outcome, Janus vs Mirror choice [P7, P9, P10].
- [ ] T93 P1 ZIP `<rollno>.zip` with file manifest, no secrets/`node_modules`/builds. **Check:** unzip and inspect.
- [ ] T94 P1 Viva rehearsal: trace one click to the journal; change one input and verify.
