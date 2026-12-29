# Metrics (`src/features/metrics/`, `src/features/health/`)

Every section here mounts through `<Deferred>` and reads through `useFocusRead` (`docs/ui.md`, "Screens").

## The Metrics tab

- **The tab owns no content**: it renders `METRICS_SECTIONS` in ONE order, the same on every phone
  (owner). The calendar opens it, and the data row closes it.
- A new section also needs its stop in `METRICS_JUMPS`, and a manual if it takes reading
  (`docs/small-features.md`, "Section manuals").
- **Left out on purpose** (owner): progress photos, the streak, training counters, volume charts, recent
  workouts and exercise history. Energy expenditure lives in Nutrition, beside the phase it sets.
- **The week's sets, the body map and the drilldown count through ONE rule** (`muscleBalance`) over one
  set of rows, so they cannot disagree.
- The effort check shows nothing when there is nothing to say (`docs/training.md`, "Effort anomalies").

## Health data

- **Read-only and never kept**: no cache, no sync, no write to Health Connect. `legal/content.ts` says
  exactly that, so a cache changes the privacy claim first.
- **Weight and body fat are not read**: the week is judged from the lifter's own weigh-ins and tape.
- `health-connect.ts` is the only module on `react-native-health-connect`, which needs `minSdkVersion` 26.
- iOS reads `unsupported` until HealthKit is added.
