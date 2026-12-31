# NEREID | CS-301L

Use the final examination paper as the operating agreement. The ocean, vehicles, signals and link history are fictional. Import this directory into a private repository and retain the baseline revision.

## Launch on one computer

Install Node.js 22.12 or later in the 22 series, or Node.js 24, with npm. In the directory containing package.json run the following commands.

    npm ci
    npm run build
    npm test
    npm start

Open http://127.0.0.1:3000/ in separate browser sessions. Sign in with one role per session and open the same lowercase dive name.

| Role | Local password | Console |
|---|---|---|
| pilot | pilot-local | Launch, transmit and wait |
| relay | relay-local | Report received or lost |
| scientist | scientist-local | Inspect signals and publish |

The laptop profile uses one process and a local SQL.js file named nereid.sqlite. Sign in again after restarting. The Contacts screen shows the network. Signal room displays recordings at Ice. Black box displays versions and exports a journal. Choose a new dive name for each rehearsal.

## Janus Trench

Use a second terminal in the same directory while the service runs.

    npm run smoke
    node scripts/field.cjs data/drift.json first-dive
    node scripts/replay.cjs exports/first-dive.json 7
    npm run load

The field script requires a fresh dive name. For subsequent runs change first-dive in both commands. Omit the number in the replay command for the entire history. The load script prints a read sample. The collection in ops uses Postman variables for the base URL, dive, credentials and session.

## Mirror Basin

Stop the first server. Use a separate shell for the second scenario. In bash or zsh run the following command.

    SCENARIO=mirror DB_FILE=mirror.sqlite npm start

In PowerShell use these lines.

    $env:SCENARIO="mirror"
    $env:DB_FILE="mirror.sqlite"
    npm start

In another terminal run the second rehearsal against the Mirror Basin service.

    node scripts/field.cjs data/passage.json passage

For offline replay set SCENARIO to mirror in the replay shell as well. Use a distinct working database per manifest. The default smoke client targets Janus Trench.

## Sources

- data/mission.json and data/mirror.json define separate dives. Coordinates are measured in metres and acoustic timestamps in milliseconds.
- data/archive.json contains synthetic transmission records. Running node scripts/generate.cjs recreates the archive from a fixed seed. Running npm run train rewrites data/model.json. Work on a copy when experimenting and restart the server after changing the model.
- npm run evaluate reports held-out measurements. npm run check checks formatting and TypeScript. Run npm run build after source changes.
- src contains NestJS controllers, the dive state machine, analysis and storage. web contains React views and client state. scripts contains the command-line clients. tests contains starter tests.

## Network deployment in the lab

Use Docker with Compose v2. In a fresh working copy run these commands.

    node scripts/setup.cjs
    docker build -t nereid:local .
    docker compose up --no-build -d --wait
    docker compose ps

Setup generates an untracked .env file once. Use its role passwords for the network profile. The NGINX address is http://127.0.0.1:8080/. The two services use PostgreSQL and Redis. Open Grafana at http://127.0.0.1:3100/ using admin and GRAFANA_PASSWORD. Open the Nereid dashboard. Prometheus runs at http://127.0.0.1:9090/. PostgreSQL runs ops/schema.sql when its named volume is first created. Stop the stack with docker compose down to retain the database.

Set BASE_URL to http://127.0.0.1:8080 using export BASE_URL=http://127.0.0.1:8080 in bash or $env:BASE_URL="http://127.0.0.1:8080" in PowerShell. Run network clients as follows.

    node --env-file=.env scripts/rehearsal.cjs
    node --env-file=.env scripts/field.cjs
    node --env-file=.env scripts/load.cjs

## Release environment

Retain .github when importing the repository. GitHub Actions uses GHCR on main. Use a private repository with package publishing permission. Configure the mission environment with approvals and an isolated trusted Linux runner labelled nereid with Docker Compose, curl and registry pull access. RELEASE_DIR points to a private directory outside the checkout with a separately generated .env. Set ENABLE_RELEASE to yes only on the intended repository. The script uses the nereid Compose project and the local ports above.

Use an isolated lab environment. Exclude private credentials, access tokens, development databases and dependency folders from submissions.
