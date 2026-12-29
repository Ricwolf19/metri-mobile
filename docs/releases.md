# CI & release (`.github/`, `scripts/release/`)

The app is a sideloaded beta: no store pushes a binary. Read the workflow's and the script's own comments
before changing either, since they carry the why of each step.

## What decides who gets an update

- **`runtimeVersion` is a fingerprint of the native layer** (ADR 0003), with `fingerprint.config.js`'s
  skips. Reverting the policy or deleting the config strands every install from OTA.
- **CI decides APK or OTA from that fingerprint**, never a person (owner).
- **A line in the root `.gitignore` changes it too**, and makes the next release an APK for nothing. Ignore a
  folder from a `.gitignore` inside it, as `.scratch/` does.
- **A flag in package.json's `enriched-markdown` block is a native change**: it compiles features out of
  the renderer.
- **`trustedDependencies` must hold Skia**, or bun skips its postinstall and the build has no Skia. It
  holds the markdown renderer so `node_modules`, which the fingerprint hashes, is the same everywhere.

## One release is one run

- **OTA updates are published by releases only.** One outside a release has no `release.json`, webhook or
  notes, so a fix ships when release-please cuts its release.
- **The GitHub token goes only to the steps that call `gh`.** The install, the fingerprint, the publish
  and the Sentry upload run third-party code.
- **A release run is never cancelled**: a cancelled one leaves its release with no files. Two releases in
  flight may at worst build an APK that could have been skipped.
- The EAS build profile stays named `preview`, and it listens on the `beta` channel.

## The contract with metrifitness.com

The other half is the web's `docs/two-repos.md`, "Contracts".

- **`release.json`'s keys are shared: add, never rename.** No `kind` means "apk".
- **The tagged release is the only download source.** In-app links open the website's download page, never
  an asset's URL or `releases/latest`: GitHub creates the release well before its APK is there.
- The notify webhook runs last and never fails a release.

## The runbook

Every way out is a dispatch with the tag.

- **The wait ran out, or the upload or the webhook failed**: `release-finish.yml`. It never builds or
  publishes.
- **The build errored, its APK expired, or nothing was published**: `release.yml`. It decides again and
  replaces the release's files.
- **To look first, by hand**: `TAG=metri-v<version> bash scripts/release/resolve.sh` is read-only.
  `attach.sh` and `notify.sh` take `DRY_RUN=1`. `publish.sh` has no dry run.
- **A warning that EAS stamped another runtime**: the APK is good, but fix `fingerprint.sh` before the
  next release.
