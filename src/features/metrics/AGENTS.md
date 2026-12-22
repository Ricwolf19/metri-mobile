# Metrics (`src/features/metrics/`, `src/features/health/`)

Read with the root `AGENTS.md`. Deferred mounting and `useFocusRead`, which every Metrics
section relies on, are in `src/components/AGENTS.md`.

## The Metrics tab

- **The Metrics tab owns no content.** It renders `METRICS_SECTIONS`
  (`features/metrics/sections.ts`), a plain list in ONE fixed order (owner's call, 2026-12-01: a
  simpler tab that reads the same on every phone): **the calendar** first (owner's call,
  2026-12-03: moved from Home — `CalendarSection`, the week strip that its title line's control
  swaps for `TrainingCalendar` and back, a day opening `DayDetailSheet`, today from Home's
  `useHomeClock`, on focus and on foreground) with the way into the timeline under it
  (`TimelineCard`, `/timeline`: the whole history, day by day), then the body map, this week's
  sets per muscle right under it, exercise trends, the body, activity & sleep, and the tab's data
  row LAST, as every module's is ("Your full timeline", `MetricsDataCard`, owner's request
  2026-12-21: the whole timeline out as one file to analyse, the photos opt-in, every export
  behind the privacy lock's unlock while photos are locked — `src/features/plan/AGENTS.md`,
  "The timeline export"). **The
  week's sets** (`WeekSetsCard`, `metrics/muscle-week.ts`) are the working sets since Monday per
  head, counted through `muscleBalance` (so `headShares`' fractional sets, the map's one rule)
  against `WEEKLY_SET_TARGET` (10–20, the guides' range): a bar per muscle on a 0–30 scale, the
  band framed OVER the fill from a third to two thirds, two muscles to a row, each a 44 dp button
  into the map's drilldown. They read the map's rows (its window always reaches back to Monday,
  one read), and `muscleDetails` builds both drilldowns: from the bars it counts the week but
  keeps the window's fatigue and recency, so a muscle trained last Friday is not "never". The
  drilldown's "via exercises" counts each exercise's WEIGHTED share (1 a set as a primary mover,
  ½ as a secondary), so the list sums to the bar: four squat sets read 2 on the adductors
  (2026-12-03). The customize screen, `useMetricsLayout` and its MMKV key are gone —
  `metrics.layout` is retired, never reuse it — so a section is added by one entry in its place,
  and its id is only a React key (its heading's `anchor` and its stop in `METRICS_JUMPS`,
  `jumps.ts`, give it a place in the tab's jump row; a section that takes reading carries a
  manual, `manuals.ts`, `src/features/AGENTS.md`). The same call took off the progress photos
  (Home has the entry), the consistency calendar, the streak and week's volume, the training
  counters and volume charts, effort, recent workouts and the exercise history; don't bring them
  back here. Energy
  expenditure lives in Nutrition's "Phase & targets", beside the phase it sets (moved from Home,
  owner's call 2026-12-01), not here.
  The body map's window answers the tap at once and reads
  in a `useTransition`; the map dims (after 120 ms, so a fast read never flickers) until every
  number lands together. Its views are a `<ChoiceCarousel>` — cards with an icon and a caption,
  for a few modes whose names alone don't say what they show.
- **Under the timeline's card, the way into Highlights** (`HighlightsEntryCard`, owner's
  request 2026-12-21: the month or the year on one page, `src/features/highlights/AGENTS.md`).
  **Under the exercise trends, the effort check** (same day): ratings of the last four weeks
  that do not add up (`currentAnomalies`, at most three, `EffortCheckList`), read from the
  trends' own rows; nothing when there is nothing to say
  (`src/features/training/AGENTS.md`, "Effort anomalies").
- **The body section opens on the weigh-in and the check-in** (`BodyDueCard`, owner's call
  2026-12-03: "an important part of Metrics", so the history stays whole): each row says where
  it stands in words — due today, overdue since a day, up to date, none logged yet, no reminder
  set — with its last reading and, when settled, the next day asked for, and the button that
  logs it (Weigh in opens `WeighInSheet`, Check in `/body/checkin`). The rules are Home's due
  banner's (`due.ts` + `useBodyDue`, `src/features/home/AGENTS.md`): readings only, never a
  photo (progress photos sit behind the privacy lock).
- **Stat rows keep a gap** (owner's report, 2026-12-03: in Activity & sleep the three names and
  numbers ran into each other, in English and Spanish): a row of `<Stat>` here is a
  `<StatRow>`, three at most, each name on one line that shrinks (the rule in
  `src/components/AGENTS.md`). Every section's heading sits `SectionLabel`'s own room (`mt-9`)
  under the block before it, and a hairline inside a card is ink-700 — ink-800 is the card's
  fill, so the trends' dividers never showed (2026-12-03).

## Health data

- **Health data** (`features/health/`) is READ-ONLY and never kept. `health-connect.ts` is the only
  module importing `react-native-health-connect` (Android's Health Connect): steps, active energy
  and sleep — the three `android.permission.health.READ_*` entries in `app.json` match
  `HEALTH_METRICS`, add both together — read live by the Metrics "Activity & sleep" section on
  focus and on foreground (grants change in Health Connect's own screens), summarised by the pure
  `summarizeHealth` (an unrecorded day is unknown, not zero; today stays out of the average; sleep
  is per night, 18:00 to 18:00, keyed by the morning). Nothing is stored, synced or written to
  Health Connect, and `legal/content.ts` says exactly that — a cache or a sync of it changes the
  privacy claim first. Weight and body fat are deliberately NOT imported: the week is judged from
  the lifter's own weigh-ins and tape. iOS reads `unsupported` until HealthKit is added. The
  library needs `minSdkVersion` 26 (`expo-build-properties`). A spent read quota (`UNDERLYING_ERROR` naming
  the quota) or a grant revoked mid-read (`PERMISSION_ERROR`) is an answer, never a
  `captureError` (`isExpectedRefusal`); each metric is read on its own, so one refusal blanks
  only its own number.
