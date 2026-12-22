# Metrics (`src/features/metrics/`, `src/features/health/`)

Read with the root `AGENTS.md`. Before adding a section or a read, see "Deferred mounting and focus
reads" in `src/components/AGENTS.md`: every section here relies on it.

## The Metrics tab

- The tab owns no content: it renders `METRICS_SECTIONS` in ONE fixed order, the same on every phone
  (owner). The calendar opens it, and the data row closes it as on every module's tab.
- Adding a section is one entry in `sections.ts` with its skeleton, plus its heading's `anchor` and a
  stop in `METRICS_JUMPS`. If it takes reading it gets a manual (`src/features/AGENTS.md`).
- Left out on purpose (owner): progress photos, the streak, training counters, volume charts,
  recent workouts and exercise history. Energy expenditure lives in Nutrition, beside the phase it
  sets.
- The week's sets and the body map count through ONE rule (`muscleBalance`, so `headShares`) and read
  one set of rows, so they cannot disagree. A drilldown lists each exercise's weighted share and sums
  to its bar.
- A drilldown opened from the week's bars keeps the window's fatigue and recency, so a muscle trained
  last Friday never reads as "never".
- The body map's window answers the tap at once, and every number lands together after it: never the
  old sets against the new window's target.
- The body section opens on the weigh-in and the check-in (`BodyDueCard`, owner), by the same rules
  as Home's banner (`due.ts`). It shows readings only: photos sit behind the privacy lock.
- The effort check shows nothing when there is nothing to say (`currentAnomalies`;
  `src/features/training/AGENTS.md`, "Effort anomalies").
- A hairline inside a card is `ink-700`: `ink-800` is the card's own fill, so it never shows.

## Health data

- Read-only and never kept: no store, no sync, no write to Health Connect. `legal/content.ts` says
  exactly that, so a cache changes the privacy claim first.
- `health-connect.ts` is the only module importing `react-native-health-connect`. A new metric is an
  entry in `HEALTH_METRICS` and its `android.permission.health.READ_*` in `app.json`, together. The
  library needs `minSdkVersion` 26.
- Read on focus and on foreground: grants change in Health Connect's own screens.
- An unrecorded day is unknown, not zero, and today stays out of the average (`summarizeHealth`).
- Weight and body fat are not imported: the week is judged from the lifter's own weigh-ins and tape.
- A spent quota or a grant revoked mid-read is an answer, never a `captureError`
  (`isExpectedRefusal`), and one refused metric blanks only its own number.
- iOS reads `unsupported` until HealthKit is added.
