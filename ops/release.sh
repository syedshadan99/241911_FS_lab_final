#!/usr/bin/env bash
set -euo pipefail
umask 077
: "${IMAGE:?provide the tested registry digest}"
: "${RELEASE_DIR:?use a private path outside the checkout}"
: "${GITHUB_SHA:?set the expected source revision}"
: "${TARGET:?select staging or mission}"
[[ $TARGET == staging || $TARGET == mission ]]
[[ $IMAGE =~ ^ghcr.io/[a-z0-9_.-]+/[a-z0-9_.-]+@sha256:[a-f0-9]{64}$ ]]
[[ $GITHUB_SHA =~ ^[a-f0-9]{40}$ ]]
[[ $RELEASE_DIR == /* && -f $RELEASE_DIR/.env ]]
RELEASE_DIR=$(realpath "$RELEASE_DIR")
[[ $RELEASE_DIR != "$PWD" && $RELEASE_DIR != "$PWD/"* ]]
exec 9>"$RELEASE_DIR/lock"
flock -n 9
export BASE_URL=http://127.0.0.1:8080
export TARGET
active="$RELEASE_DIR/active.json"
candidate="$RELEASE_DIR/candidate.json"
drill=${ROLLBACK_DRILL:-false}
: > delivery.jsonl

record() {
  jq -nc --arg target "$TARGET" --arg event "$1" --arg revision "$2" --arg image "$3" \
    --arg run "${GITHUB_RUN_ID:-local}" --slurpfile proof "${4:-/dev/null}" \
    '{at:(now|todate),target:$target,event:$event,revision:$revision,image:$image,
      run:$run,board:"T82",publication:$proof[0]}' | tee -a delivery.jsonl "$RELEASE_DIR/history.jsonl"
}

if [[ -f $active ]]; then
  prior_image=$(jq -er '.image' "$active")
  prior_sha=$(jq -er '.revision' "$active")
  [[ $prior_sha =~ ^[a-f0-9]{40}$ && $prior_image =~ @sha256:[a-f0-9]{64}$ ]]
fi
if [[ $drill == true ]]; then
  [[ $TARGET == staging && -f $active && $prior_image != "$IMAGE" ]] || {
    echo "A drill needs a different, already verified staging release." >&2
    exit 1
  }
fi

# Keep bind mounts alive across runner checkouts. Each host has its own project and secrets.
config="$RELEASE_DIR/releases/$GITHUB_SHA"
mkdir -p "$config"
cp -R compose.yaml ops "$config/"
record starting "$GITHUB_SHA" "$IMAGE"
docker pull "$IMAGE"
compose() {
  docker compose -p "nereid-$TARGET" --env-file "$RELEASE_DIR/.env" \
    -f "$RELEASE_DIR/releases/$revision/compose.yaml" "$@"
}

launch() {
  local revision=$1
  local -x IMAGE=$2
  # Compose waits for the one-shot migration before starting either application.
  compose up -d --no-build --wait --wait-timeout 240 || return 1
  local migration
  migration=$(compose ps -a -q migrate) || return 1
  [[ $(docker inspect -f '{{.State.Status}} {{.State.ExitCode}}' "$migration") == "exited 0" ]] || return 1
  compose exec -T edge nginx -s reload || return 1
  timeout 120 node --env-file="$RELEASE_DIR/.env" - "$revision" "$active" "$candidate" "$3" <<'NODE'
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { createHash } = require("node:crypto");
const { setTimeout: pause } = require("node:timers/promises");
const { login, field, request } = require("./scripts/rehearsal.cjs");
const [revision, active, destination, mode] = process.argv.slice(2);
async function verify() {
  const replicas = new Set();
  for (let i=0; i<30 && replicas.size<2; i++) {
    const response = await fetch(process.env.BASE_URL+"/health", {signal:AbortSignal.timeout(3000)});
    assert.ok(response.ok);
    const status = await response.json();
    assert.ok(status.ok);
    assert.equal(status.release, revision);
    assert.equal(status.node, response.headers.get("x-node"));
    replicas.add(status.node);
    await pause(250);
  }
  assert.deepEqual([...replicas].sort(), ["east","west"]);
  const token = await login("scientist");
  async function evidence(dive) {
    const { state, events, release } = await request("api/dive/"+dive+"/export",token);
    assert.equal(state.phase,"Published");
    assert.equal(state.version,events.length);
    return { dive, release, version:state.version, score:state.score.total, energy:state.energy,
      finding:state.science.verdict, manifest:state.manifestId, model:state.modelId,
      journal:createHash("sha256").update(JSON.stringify(events)).digest("hex") };
  }
  if (fs.existsSync(active)) {
    const previous = JSON.parse(fs.readFileSync(active,"utf8")).evidence;
    assert.deepEqual(await evidence(previous.dive), previous);
    console.log("Verified prior publication",previous.dive,previous.version);
  }
  if (mode === "restore") return;
  const dive = "release-"+Date.now();
  await field(require("./data/drift.json"),dive);
  const result = await evidence(dive);
  assert.equal(result.release,revision);
  assert.deepEqual([result.version,result.score,result.energy,result.finding],[20,107,0,"Delayed"]);
  fs.writeFileSync(destination,JSON.stringify({
    revision,image:process.env.IMAGE,replicas:[...replicas],evidence:result
  }));
}
verify().catch(error=>{ console.error(error.message); process.exitCode=1; });
NODE
}

if launch "$GITHUB_SHA" "$IMAGE" verify; then
  if [[ $drill == true ]]; then
    record rejected-by-staging-drill "$GITHUB_SHA" "$IMAGE" "$candidate"
  else
    mv -f "$candidate" "$active"
    record activated "$GITHUB_SHA" "$IMAGE" "$active"
    exit 0
  fi
else
  record verification-failed "$GITHUB_SHA" "$IMAGE"
fi

if [[ ! -f $active ]]; then
  record no-previous-release "$GITHUB_SHA" "$IMAGE"
elif launch "$prior_sha" "$prior_image" restore; then
  record rollback-verified "$prior_sha" "$prior_image" "$active"
else
  record rollback-failed "$prior_sha" "$prior_image"
fi
# Even a successful recovery must block promotion of a rejected candidate.
exit 1
