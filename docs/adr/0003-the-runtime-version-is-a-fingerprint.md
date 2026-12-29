---
status: accepted
date: 2026-07-29
---

# The runtime version is a fingerprint of the native layer

The app is sideloaded, so nothing pushes a new APK to anyone. Under the `appVersion` policy every
release changed the runtime version and silently cut existing installs off from OTA updates, with no way
to deliver the binary. The runtime version is now a fingerprint of the native layer alone: a JS-only
release reaches every install, and only a native change asks for a new APK.

## Consequences

- Adding or upgrading a native module costs every lifter a manual APK install.
- CI decides between an APK and an OTA update from the fingerprint, never a person.
- `fingerprint.config.js` leaves out the app version and the environment's API URL. Without those skips
  each release, or each machine, would get a runtime of its own.
