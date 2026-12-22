# CI & release (`.github/`, `scripts/release/`)

Read with the root `AGENTS.md`, whose "Commits & release" says what a dependency change needs. Read
the workflow's and the script's own comments before changing either: they carry the why of each step.

## CI & release (sideloaded beta — no store pushes a binary for you)

**The runtime decides who an update reaches**

- `runtimeVersion` is the `fingerprint` policy plus `fingerprint.config.js`. Keep both: reverting to
  `appVersion` or deleting the config strands every install from OTA.
- A flag in package.json's `enriched-markdown` block is a native change and needs an APK. The block
  compiles features out of the renderer (a smaller APK, no second Media3 beside `expo-video`'s), and
  the fingerprint hashes it as an extra source.
- `trustedDependencies` holds Skia because bun skips its postinstall otherwise, and the build has no
  Skia. It holds the markdown renderer so `node_modules` is the same on every machine, which the
  fingerprint hashes.
- `app.config.ts` fails safe to the production API URL; `eas.json` and the workflows pin
  `EXPO_PUBLIC_AUTH_URL` on top.

**One release is one run**

- release-please cuts `metri-v<version>` and calls `release.yml`. CI decides APK or OTA from the
  fingerprint against the newest earlier APK release (`decide.sh`), never a person (owner).
- OTA updates are published by releases only. One outside a release has no `release.json`, webhook
  or notes, so a fix ships when release-please cuts its release.
- Publish with `--channel beta`, never `--auto`, and never pass `--output` to a cloud `eas build`.
  The build profile stays named `preview`: profile and channel names are independent.
- Runs are grouped per tag (`release-<tag>`, shared by `release.yml` and `release-finish.yml`) and
  never cancelled: a cancelled release has no files. Two releases in flight may at worst build an
  APK that could have been skipped.
- Give the GitHub token only to the steps that call `gh`. The install, `fingerprint.sh`,
  `publish.sh` and the Sentry upload run third-party code.
- The scripts run from the workflow's own commit, outside the workspace: EAS uploads the checkout,
  untracked files included.

**The contract with metrifitness.com**

- `release.json`'s keys (`attach.sh`) are shared: add, never rename. No `kind` means "apk".
- The tagged release is the only download source. In-app links open the website's download page,
  never an asset URL or `releases/latest`: GitHub creates the release well before its APK is there.
- The notify webhook runs last and never fails a release.

**The runbook.** Every way out is a dispatch with the tag:

- The wait ran out, or the upload or the webhook failed: `release-finish.yml`. It never builds or
  publishes, only attaches what the run left, then notifies.
- The build errored or its APK expired, or nothing was published: `release.yml`. It decides again
  (the same answer, since only earlier releases count) and replaces the release's files.
- To look first by hand: `TAG=metri-v<version> bash scripts/release/resolve.sh` is read-only, as is
  `decide.sh` (with `FINGERPRINT`, from a checkout of the tag). `attach.sh` and `notify.sh` take
  `DRY_RUN=1`; `publish.sh` has no dry run.
- A warning that EAS stamped another runtime than the fingerprint: the APK is good, but fix
  `fingerprint.sh` before the next release.
