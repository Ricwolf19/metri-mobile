# Body and goals (`src/features/body/`)

Read with the root `AGENTS.md`. This area sets a phase's targets; how a day is read against them is
in `src/features/nutrition/AGENTS.md`. Progress photos are in `src/features/photos/AGENTS.md`.

## Weight and the week

- Judge weight as a WEEKLY AVERAGE and never alone: `interpretWeek` reads it with the key tape site
  (waist for men, hips for women). A week under three weigh-ins is shown, never judged (`weekly.ts`).
- Anchor weeks to the phase's `startDate`, never to ISO weeks, so moving the check-in day never
  re-buckets the history.
- Rate, phase and verdict bands are data tables (`rate.ts`, `phase.ts`, `plan.ts`): tune them there,
  never in logic.

## Phases

- A phase is a `body_goals` ROW, history and not a setting. The active one is the newest with
  `endedAt` NULL. No unique index holds that, so `startGoal` ends the previous one in the same
  transaction, and the JSON import follows the same rule.
- A cut is planned from its goal: the lifter names a weight, the pace stays in its band, and the
  LENGTH follows from both, in blocks with maintenance breaks between them (`plan.ts`). Never ask for
  a cut's length first. The phase saved is the first block.
- A cut's pace is the nutrition guide's grams a week, set by bodyweight and moved by body fat only
  where the guide names a pace for it (owner: the coach's course is the main source; `rate.ts`).
- Calories derive from the pace, floored near BMR. The floor raises a notice and never silently
  changes the pace.
- The editor and a refresh share one computation (`phaseTargets`), over one macro model
  (`macroTargets` in `calculators/math`), mirrored 1:1 in the web repo: change both.
- The editor's four steps (owner: one long form did not say what was being chosen) are presentation
  only (`phase-steps.ts`). What is computed and what `startGoal` writes stay outside them.
- A running phase never re-plans itself: its `*AtStart` inputs are frozen. A moved maintenance
  estimate is OFFERED (`TargetsRefreshCard`) and keeps the carb steps already taken, since they
  corrected the same formula's error.
- A calorie adjustment moves carbs only and appends to `adjustments`; the start stays.

## The check-in

- ONE check-in, the same eight sites for everyone (owner), marked `checkin: true` in `sites.ts`.
  They give every lifter Navy body fat and the key sites, and show where training lands.
- Limbs are measured on the right side only, every time: switching sides reads as change that is not
  there. The hint, the figure and "before you start" all say it.
- The catalogue is code over the long-format `body_measurements`: add a site there, never a column.
  Ids are wire format, and a site is never removed, only retired from the check-in, so its readings
  still name themselves in history and every export.
- A landmark's words are part of the data. Rewording where the tape goes (`siteHint.*`) on an
  existing id makes its trend jump.
- A day that holds a retired site shows its field too (`checkinSites`). A save writes only what
  changed (`checkinChanges`), and "delete this day" clears EVERY catalogue site.
- Navy body fat is saved with a check-in whose tape allows it, and a reading dated today refreshes
  the TDEE snapshot. Protein re-scaling with tape noise is accepted: the lean-basis notice says it.
- A region's colour (`--region-*`) is a series, never a state, and never carries anything alone.
- A calculator run the lifter keeps goes to `calculation_history`, local only by design
  (`src/features/sync/AGENTS.md`).
