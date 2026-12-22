# Prefill, records and effort

Read before changing what a live row opens with, "Last training", a record or progress, the week
objective, how a session asks for effort, or the effort check. The core rules are in
`src/features/training/AGENTS.md` ("Prefill, records, the suggestion and effort", "Effort
anomalies"). The suggestion's algorithm is `docs/set-suggestion.md`.

## Where a prefill comes from

- **One source, `previousSessionSets`**, feeds "Last training", set 1 and the notification's next
  set. Change it there and the three stay in agreement.
- It ranks the owner's completed sessions by where they sat: the same split in the phase, any split
  of the phase, then anywhere. So a phase's first week reads the phase before.
- **"The same split" includes its TWINS**, holding exactly the same exercises (the pairing
  `reorderSplitFromNowOn` uses). Foundations' phase 1 is one session on three days, and an exact-row
  rule read Session 2 a week back, past Monday's identical Session 1.
- **`phaseRoutineIds` is the ONE reader of what a phase is**, for this, swaps beyond today and a kept
  reorder: Foundations' phase 3 is a routine per week, and stopping at the routine stopped at the
  week.
- Filter warm-ups BEFORE indexing: `set_number` counts them.
- Sets from another enrollment say "previous plan" and name no phase, which would read as this
  plan's.

## Seeding the row (`seedRow`, `nextSetPrefill`)

- The plan's reps win over the logged set's only on a pyramid step (`prevPlanReps`).
- **Seed a per-side row FROM the inherited plates** (`seedFromPlates`), never from the stored total:
  the unit's rounding left 44.955 a side and re-split the plates.
- The picture always travels with the number. A source without one gets one derived for the mode.
- A clean two-decimal number in the display unit is what was typed there and reads exactly as typed.
  Only a converted value rounds (`weightText`).
- **Prefill is a device setting**, automatic until chosen: OFF on a beginner preset (owner), ON
  elsewhere (`prefillEnabled`). Off, the notification names no weight either. A correction and a
  deleted set's carry-over are the lifter's own numbers and still apply.
- No up/down comparison beside the inputs (owner): it read a technique or deload set as worse.

## Records and progress

- **A record needs something new on the bar** (`records.ts`): the heaviest weight, or more reps at a
  weight than ever at it or heavier without the reserve-adjusted reps falling. A better rating alone
  is never one.
- "Best estimated max" also has to beat every earlier trend reading, the unclaimable ones too.
  Compared with claimable sets only, 60 × 11 with 1 left beat 60 × 10 with 3 left.
- An exercise's first two sessions are its baseline. There are no volume records. Body weight and
  bands (`isLoadless`) never read an estimate.
- Records are computed on read, never stored, and one reason (`recordReason`) is worded alike on the
  summary, the share card and the exercise page.
- **Progress is medium-term** (`progress.ts`): against the median of comparable sessions of the 8
  weeks before. Under `NORMAL_VARIATION` it is the day, never called progress or regress.
- "vs last time" shows an estimate change only between sets that compare (`comparableGain`).

## The week objective (`week-objective.ts`)

- One neutral line comparing the PLAN with last week's, never what the lifter did. No arrows, no
  colour, no percentage.
- Its direction words show only while the suggestion is on and moves the same way, so the line never
  contradicts the hint.

## Effort modes (`effort-mode.ts`)

- **The mode is per ENROLLMENT** (`user_programs.effort_mode`, NULL = the program's default), since a
  preset template is not editable. `effortModeFor` is the one resolver, and an unknown value reads
  as unset.
- The workout screen reads it live, so a change reaches an open session. A free session is `free`.
- **`simple` stores on the same `rir` / `is_failure` columns** (`BAND_EFFORT`) and every effort in the
  session reads through `effortBand`. The day sheet and history keep the numbers.
- Display helpers take the mode as a REQUIRED argument: a default showed RIR in a simple session.
- `free` never requires an effort. Its deliberate "No effort" (`NO_EFFORT`) lives only in the draft,
  stored like no pick, and never satisfies a prescription.
- Failure wins over the `rir: 0` stored with it. A stored 5 is the open end, "5+" (`RIR_OPEN_END`).
- `EffortChip` keeps ONE width in every mode and language (owner): sized by its words it squeezed the
  ± on every pick.
- An RPE or %1RM week reaches the session as the snapshot's `rpe` / `percent1Rm`. Effort is required
  only where the plan names RIR or failure.

## The effort check (`effort-anomalies.ts`)

- Its five kinds, thresholds and their evidence are in the module header. Keep it conservative: a
  false alarm teaches the lifter to ignore it.
- **Rated sets only**: an unrated set reads as failure and would invent every pattern.
- A pair starting at failure (a measurement) or "5+" (a lower bound) never counts as
  `underestimated`, the owner's core case.
- **Failure is no fault by itself** (owner). It is judged by what it costs on the exercise
  (`failure-cost.ts`): never flagged on a small one (a lateral raise, a hammer curl), sooner on a
  heavy lift the spine carries (`heavyFailure`: a squat, a deadlift).
- Failure the plan asks for is never flagged, by the plan each SESSION was trained under, so moving on
  from Foundations never turns its sets into a warning: everything on a beginner preset, and on any program the
  exercises it sends there in EVERY set (a top set alone asks nothing of the back-off sets).
  `effort-rules.repo.ts` builds both rules, for every surface.
- `mostToFailure` says when most exercises go to failure at once. It is about none of them alone, so
  it counts the small ones too.
- In the session, one set is enough for the gentle line, which says "may" (`liveEffortNote`). The
  reports on the summary, Metrics and Highlights wait for the pattern.
- The line is announced once, appended to the logged set's own announcement, only when it appears or
  changes kind.
- The words are written at render in the session's effort mode (`effort-anomaly-copy.ts`). Outside a
  session, the mode comes from `useActiveEffort`.
