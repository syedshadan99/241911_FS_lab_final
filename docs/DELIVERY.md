# Releasing the tested Nereid image

The release trail starts at T82 in `doc/TASKS.md`. This describes the configured workflow. A release claim requires the actual run URL, reviewed pull request, registry digest and environment records. Local syntax checks cannot establish those results.

## Before enabling delivery

1. Keep the repository private. Protect `main` with required review and the Mission workflow's `verify` check. Limit changes to workflow files and deployment scripts to reviewed pull requests. Grant the repository's publish job write access to its GHCR package.
2. Configure separate protected GitHub environments named `staging` and `mission`. Restrict both to approved `main` deployments. Require a separate reviewer for mission and disable self-approval. Assign each environment its own trusted, isolated Linux machine and runner group restricted to this repository and deployment workflow. Use labels `nereid-staging` and `nereid-mission` respectively. Never run untrusted pull requests on these hosts.
3. Each host needs Bash, Git, Node 22.12 or later in the 22 series, Docker Compose v2, jq, flock, timeout and GHCR pull-only authentication. Reserve loopback ports 8080, 9090 and 3100. Set an absolute, private `RELEASE_DIR` environment variable in the GitHub environment's **variables** settings. It must point outside the runner checkout. Keep separate credentials and storage on each machine.
4. On each host, from a trusted checkout, initialize the private directory once. Set `RELEASE_DIR` in the shell to the same location first.

   ```bash
   install -d -m 700 "$RELEASE_DIR"
   setup="$PWD/scripts/setup.cjs"
   (cd "$RELEASE_DIR" && node "$setup")
   ```

   The generator refuses to overwrite an existing file. Keep the reference Janus configuration for the release gate. Test alternative manifests in a separate stack. Keep credentials outside the checkout, logs and artifacts.
5. Set repository variable `ENABLE_RELEASE` to `yes` only after provisioning both environments. Publication on trusted main runs is independent of this switch. Manual dispatch also requires the main branch for publication.

## Gates and evidence

Verification installs the lockfile, checks formatting, types and deployment script syntax, builds both tiers, runs Node tests, the planning oracle and Chromium journeys, then builds one candidate with its Git SHA. Compose uses that image for the migration and both replicas. A health response must carry the expected revision. Authenticated integration, rehearsal and measured workload checks run through the edge. npm audit fails on high or critical findings. Trivy scans the saved image archive and blocks fixable high and critical findings. Review residual vulnerabilities and scan coverage before approval. Failed checks or a failed scan prevent publication.

The verification artifact contains the available JUnit, policy, health, load, dependency and scan results. Early failures can leave partial results. A successful main run transfers the exact saved archive to a separate publish job. The publisher checks the tested image ID before pushing, pulls the returned digest and rechecks the image ID. The registry artifact links T82, run, commit, image ID and digest. Only the publish job has package write permission.

Both environments receive the same digest. The release script saves versioned Compose configuration in the private directory so bind mounts survive checkout cleanup. The project names are `nereid-staging` and `nereid-mission`. Compose gates API startup on its migration service, and the script checks that container's exit status. Both replica health responses must report the expected commit. The script verifies the previous publication and a fresh authenticated Drift publication with 20 decisions, 107 points, zero energy and Delayed. It records the journal checksum and release in `active.json` only after success. Inspect the staging artifact and verify its digest against `registry.json` before approving mission.

## Recovery drill

Use a staging host with an existing successful activation. Select a different approved revision on main and manually dispatch Mission with `rollback_drill` enabled. This deliberately rejects the verified candidate before activation. The staging job should fail, restore its last accepted image and configuration, and compare the old published dive, score, finding, energy, revision and journal checksum. The mission job must remain skipped. Confirm `rejected-by-staging-drill` followed by `rollback-verified` in the staging artifact. A normal verification failure records `verification-failed` before attempting the same recovery.

The host retains `history.jsonl` and the workflow uploads `delivery.jsonl` per environment. Attach the two environment records, verification and registry artifacts, drill run, pull request and reviewer decision to T82. A first install has no prior release to restore. A `rollback-failed` event needs operator intervention before promotion. The script preserves the PostgreSQL volume. Use backward-compatible migrations and a tested pre-upgrade backup for changes that could require database restoration. A process image rollback cannot undo incompatible schema changes.
