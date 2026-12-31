# Individual Work Record (`E2`)

Repository: `origin` = `https://github.com/syedshadan99/241911_FS_lab_final.git`  
Branch: `mission/release` (branched from tag `baseline`, release tag `nereid-v1.0.0` also present).  
Owner: `241911` (with AI assistance logged in [AI_USAGE.md](AI_USAGE.md)).

## Commit Timeline

| Commit | Summary | Area / Evidence |
|---|---|---|
| `0cfaca2` | Preserve supplied NEREID starter, exam and planning documents | Baseline (`tag: baseline`) |
| `cd79fb3` | Record starter build, eight tests and type checks | `docs/evidence/baseline.txt` |
| `8b13039` | Charge sends once, freeze validated inputs and verify exact routing, forecasting and acoustic fits | `src/dive.ts`, `src/domain/*`, `data/model.json`, `tests/{acoustics,forecast,planner,rules}.test.cjs`, `docs/evidence/{domain,forecast}.*` |
| `2aa4005` | Protect versions and replay across replicas with migrations, cache and authenticated APIs | `src/http/*`, `src/persistence/*`, `src/store.ts`, `ops/{nginx.conf,prometheus.yml,alerts.yml,board.json,Nereid.postman_collection.json}`, `tests/integration/api.test.cjs`, `docs/{BOARD,FORECAST,POLICY,SCIENCE,ALERTS}.md` |
| `ec9f937` | Deliver three responsive consoles, historical evidence, previews and retry recovery | `web/*`, `playwright.config.cjs`, `tests/e2e/mission.spec.cjs`, `docs/evidence/{desk,phone,login,mirror,published}.png` |
| `98c8deb` | Instrument recovery, verify persistence and gate release promotion by tested digest | `src/store.ts`, `tests/frozen.test.cjs`, `scripts/{database-check,load,outage,resilience}.cjs`, `ops/release.sh`, `.github/workflows/release.yml`, `docs/{DATABASE,DELIVERY,LOAD,RESILIENCE}.md`, `docs/evidence/{audit,database,resilience}.json` |
| `fbb96d6` | Remove build-only npm tools from runtime after scan and enforce reproducible checkouts | `Dockerfile`, `compose.yaml`, `scripts/{clean-check,stage}.cjs`, `docs/evidence/{container-before,staging-before}.json` |
| `de9f21e` | Commit clean-room evidence (`clean.json`, `clean-tests.txt`) | `docs/evidence/clean*` |
| `e50e0ca` | Dispose Playwright route fetch response and always close contexts in E2E | `tests/e2e/mission.spec.cjs` (verified 3/3 clean exit in 18.9s) |
| `df8ac1c` | Record healthy and replica-outage load runs, live alert drill and incident report | `docs/INCIDENT.md`, `docs/evidence/{load-healthy,load-interrupted,alert-fired}.json` |

## Pull Request & Release Trail Note
- Local commit trail is complete on `mission/release`.
- **Not yet completed on GitHub:** pushing `mission/release`, opening a reviewed PR into `main`, capturing the GitHub Actions `verify` run URL, and approving protected `staging`/`mission` deployments (tracked in `docs/AUDIT.md` List B1–B2).
