# Training (`src/features/training/`)

Programs, adherence, the live session, sets and load, records, effort, injuries and the analytics.
The workout screen is `src/app/training/workout/[id].tsx`, its page `components/ExerciseCard.tsx`.
Read `src/features/notifications/AGENTS.md` before touching the session's notification, its
foreground service or the rest alarm.

Each section below holds its core rules. Where a section names a file in `docs/training/`, read that
file before changing what it lists.

## Programs and the Train tab

**Changing a preset, its copy or cues, or the start flow: read `docs/training/programs.md`.**

- **The Train tab is the daily work, one section each** (owner): the program running, or the ended one
  to continue, first, and the training data last. `jumps.ts` mirrors the order, so change both. With
  nothing running, Programs comes before the free session.
- **The catalogue is its own screen, `/training/programs`** (owner): with many programs it made the
  tab a long scroll.
- **Starting is `StartButton`**, compact and inline beside what it starts (owner): a full-width block or
  a large Play pulled the eye from the plan.
- **A preset says what it is in a short lead**, its facts and parts on demand (owner; `PresetCopy`).
- **Program schedule is DAYS only** (owner): `workout_days.weekday`, on the ENROLLED copy only.
  Templates stay NULL, and `start_minute` is dormant wire format.
- `routines.rm_test_week` marks the RM-test week, clamped by `clampRmTestWeek`, read through
  `isRmTestWeek`.
- Metri Home presets are listed apart, "Train at home" (`isHomePreset`).
- **The level check advises, never gates** (owner; `program-fit.ts`, `/training/fit`): six answers give
  a level, a plan and what to work on. A first start of a preset offers it once, and one the answers
  don't match says so, always with "Start this one". Starting the running preset over asks nothing.
  Adding a preset means giving it a place in `programFit` and in the guide `choosing-your-program`.
- **A plan's focus versions are one card** (owner; `docs/training/programs.md`, "Presets").

## Seed ids and phase names

**Changing the seed, a preset's data or the exercise catalogue: read `docs/training/programs.md`.**

- **Seed ids are a contract.** History and enrolled copies reference exercise and template ids: never
  rename one, never reuse a retired one, never bare-delete a built-in exercise.
- A template or catalogue edit reaches installed phones only with a `SEED_VERSION` bump. Enrolled
  copies are the lifter's rows.
- **Store an unnamed phase or split as `''`**, never a generated name. Renderers fall back to the
  localized slug (`routineDisplayName`, `dayDisplayName`). So the editors require no name.

## Adherence

**Changing a calendar mark, the order splits come up in, the recovery warning, or ending and
continuing a program: read `docs/training/adherence.md`.**

- **Only PLANNED weekdays can break a streak or be missed** (`training_weekdays`, re-derived by
  `refreshTrainingWeekdays`). An unplanned day is neutral. With no schedule, every unlogged day
  breaks.
- **The calendar fills itself** (`planAutoMarks`): a planned day that passed is marked missed, and
  nothing ASKS about a day (owner). The day sheet is the manual way in for any past date.
- **A missed day is an adherence mark only** (`skipPlannedDay`): its split is not resolved and stays
  next.
- **Splits come up in order**: the next is the first without a session this week (`nextPendingSplit`),
  whatever the weekday says. Only a completed session moves the cursor, so a plan is finished, never
  left with a hole.
- **Training a day out of order is a swap, never a skip** (owner), and every start warns about
  recovery first (`useStartSplit`), never blocks.
- `active` ("other activity", neutral like rest) and the skip reason `moved` are wire format.
- Colours come from `adherence-colors.ts`, never inline.

## Continuing an ended program

**Rules: `docs/training/adherence.md`, "Continuing an ended program".**

- **Ending a program keeps its copy** where it stood (owner; `abandonEnrollment`), and Continue makes
  the SAME enrollment active again (`resumeEnrollment`). Never two running programs.
- So an `abandoned` enrollment still has routines, splits and slots: a new read or correction of
  enrolled copies must decide whether it means them.

## Free sessions

- **A session tied to no program** (owner), logging only: it opens empty, an exercise is added for today
  only with one set, effort runs in `free` mode, and nothing asks about a plan (no scope sheet, no
  reorder question, no target on a row).
- **A sentinel, not a schema change**: `FREE_SESSION_ID` sits in BOTH `user_program_id` and
  `workout_day_id`, which are NOT NULL and synced. No row has that id, so every read scoped to an
  enrollment or a split leaves it out by construction.
- A hidden per-user program was rejected: it would put a fake program on the wire, in every list and in
  the export, with an active enrollment for the calendar to judge.
- **The cost: any NEW read joining `workout_days` or enrollment columns must handle a free session
  itself** (`isFreeSession`).
- **Registered, never continued from** (owner): a program's session never reads its sets back, in
  prefill, "Last training" or the suggestion (`planOnly`). Records, progress, volume, the muscle map,
  recovery and the timeline do count it. A free session itself prefills from any.
- It marks the day `active`, never `trained`, and only a day with no mark. It moves no program and makes
  up no missed day.
- Finished with nothing logged, it is discarded (`closeSession`): an empty mark would claim the day.

## Finishing a session, history and the warm-up check

**Changing how a session ends or reopens, its summary, the correction of a logged set, or deleting a
session: read `docs/training/session-end.md`.**

- **A session ends when the lifter is done** (owner): the last planned set settling finishes it at once,
  and the end is the last activity, not a late tap (`sessionEndAt`). Every path goes through
  `closeSession`.
- **Finished means `status = 'completed'`**, never `completedAt IS NOT NULL`: a reopened session is
  `in_progress` with `completedAt` kept, and it can never be abandoned.
- **History is append-only, deletion is the one undo**, except a logged SET, corrected in place
  (`updateSet`). A repeated split is a new `workout_logs` row.
- Deleting a session releases its day and rewinds the program (`deleteWorkout`).
- **Warm-up is a per-session check** (`workout_logs.warmup_done`, NULL = not asked), not logged sets.
  `set_logs.is_warmup` rows remain from older builds, so every new aggregate must filter them out.

## Sets and load

**Changing the weight field or sheet, plates, stacks, the rack or a `LoadDetail`: read
`docs/training/sets-and-load.md`.**

- **`weight_kg` is the number the lifter names, `set_logs.load` is how it was built**: a bar's total
  with its plates, a stack, or ONE dumbbell. `LoadDetail` is wire format: add fields, never rename.
- **Volume reads the derived total through `setVolumeKg`** (in SQL, `json_extract(load, '$.hands')`):
  only a pair of dumbbells doubles. Records, the estimate, the suggestion and prefill stay on
  `weight_kg`.
- **The row's weight is never typed** (owner): the field opens the load sheet in every mode, and the
  docked ± change it in place.
- **The number is logged as it reads.** Only a side stepped by the ± snaps to the plates.
- A dumbbell's number is ONE dumbbell and the count is the exercise's (`exerciseHands`), never asked
  (owner).
- Every load is worked in the EQUIPMENT unit and stored in kg.

## Prefill, records, the suggestion and effort

**Changing what a row opens with, "Last training", records, the week objective or an effort mode: read
`docs/training/prefill-and-effort.md`. Changing the suggestion, or explaining a number it gave: read
`docs/set-suggestion.md`.**

- **Prefill: set 1 from the previous session, every later set from the set just logged**
  (`nextSetPrefill`). It is keyed by the exercise on the card, never the slot, so loads never cross
  variants.
- **Every history read is owner-scoped**: sync can hold another account's rows.
- **Records, progress and suggestions read ONE estimate** (`strength.ts`). Nothing else computes an e1RM,
  and its constants are tuned there, beside their evidence.
- A record needs something new on the bar (`records.ts`), computed on read, never stored.
- **The suggestion is a hint, never a fill**: it feeds no prefill, draft or notification, and Use never
  touches the effort. It shows only on a CUSTOM program whose switch is on (owner;
  `suggestionEnabled`).
- **Effort logging is per ENROLLMENT**, resolved by `effortModeFor`. All modes store the same `rir` /
  `is_failure` columns, so history reads every set alike.
- Write a set's effort through `effortWords` / `effortMark`, with the mode passed in.

## Effort anomalies

**Changing a pattern, its thresholds or where it shows: read "The effort check" in
`docs/training/prefill-and-effort.md`.**

- **Effort reports that do not add up are a pattern, said gently, never a verdict** (owner). It says
  "may", in `info`, never red, with one thing to try. Severity orders and words it, never colours it.
- ONE pure engine, `effort-anomalies.ts`, feeds the session's line, the summary's "Effort check", Metrics
  and Highlights (`src/features/highlights/AGENTS.md`).

## The session screen

**Changing the page, the chip strip, the finish card, the docked bar, the rest controls or
`ActiveSessionBar`: read `docs/training/session-screen.md`.**

- **One view, one exercise per page** (`ExerciseCard`), and `SessionChipStrip` is the only navigation.
  The screen keeps paging, order guards, the docked unit, finish and the notification face.
- **Nothing pages on by itself** (owner): a settled exercise closes on its finish card.
- **Controls are docked, never in the scroll** (owner): the ± and the effort in `SessionControlBar`, with
  the rest timer on top as one unit. Finish is the header's check alone.
- The row keeps its height from set to set and nothing moves under the thumb: one-line text scrolls
  sideways, targets are 44 dp.
- The plan on screen is the snapshot (`plannedSnapshot`), immune to program edits. Its new fields are
  additive JSON, read as optional.
- **Away from the session, `ActiveSessionBar` leads back to it** (owner), from the MMKV session record,
  never SQLite.
- The split's name is one line that scrolls (owner; `titleScroll`): wrapped, it grew the bar over the
  work area.

## Swaps and skips

- **Swaps have a scope** (`SwapScopeSheet`): this session (snapshot only), the next N sessions
  (`workout_day_exercises.swap`, a countdown `startWorkout` consumes) or the rest of the cycle
  (`applySwap` rewrites the ENROLLED slot and keeps the old exercise as an alternative). Templates
  never. `SWAP_REASONS` is wire format.
- **Beyond today a swap reaches the same exercise on the phase's other splits** (`siblingSlots`, by
  exercise + occurrence). N sessions is ONE countdown those twins share.
- **Never two copies of an exercise in a split**: sets are counted per exercise, so the second reads as
  the first one's sets. A twin already planning it keeps its slot, and no picker offers it.
- Prove "enrolled" through the LOG's day, not `workout_day_exercises.user_program_id`: copies older than
  migration 0008 hold NULL there, and the swap silently went nowhere.
- The sheet lists variants first, then `similarExercises` by shared primary head, never by category,
  which pairs biceps with triceps.
- **The timer follows the exercise** (`exerciseRestSeconds`): the lifter's saved rest, else
  `CATALOG_REST_SECONDS`, else `legacyRestFor`. A rest-of-cycle swap clears the slot's week rests,
  written for the exercise that left.
- **A skip writes "missed"**: snapshot fields (`skippedSets`, `skipped`), confirmed with a hold, settled
  for paging and progress (`resolvedSets`), never counted as trained. Finishing marks what is left
  (`markRemainingSkipped`).

## Exercises

- **`exercises.unilateral` only tags and captions**: one `set_logs` row per set, the weight per side.
  Left/right rows are a later step, not a column to add casually.
- **`assets/exercises/` is CC BY-SA 4.0 art**: keep its `ATTRIBUTION.md` and the visible credit line where
  frames render. New frames are id-named files plus literal `require`s in `ExerciseFrames.tsx`, since
  Metro bundles only what it can reach statically.
- **A catalogue id without its own frames shows none**, never a sibling's: a wrong movement teaches worse
  than nothing. Only custom exercises match by name (`exercise-visuals.ts`), and warm-up demos by step
  name (`warmup-visuals.ts`), never a key in the synced `steps`.
- **Equipment variants and pulldown grips are separate exercises** grouped in `FAMILIES` (`variants.ts`).
  The snapshot's `originalExerciseId` is the way back.
- `relatedExercises` (the exercise page's "Similar exercises") ranks differently from the swap's
  `similarExercises` on purpose: reading against a substitute for today. It mirrors metrifitness.com's
  ranking over the app's own `EXERCISE_SEEDS`.
- **Muscles are data, never tags**: custom exercises require `primaryMuscles`, the category derives from
  them, and a split's chips derive from its exercises.
- **A cue belongs to the routine's slot, never to the exercise** (owner). An exercise's setup is its
  personal note (`exercise_notes`, local only). `exercise_settings.badges` is dormant wire format,
  moved into notes once by `noteRetiredBadges`.
- **Per-exercise defaults (`exercise_settings`, synced) reach a slot only while it is UNTOUCHED**, still
  holding the previous default, and only in ACTIVE enrollments. `untouched` in
  `propagateSettingsToEnrolled` is the one test, and an untouched slot is never stamped.
- With no rest saved, both `catalogRestSeconds` and `legacyRestSeconds` read as untouched, since older
  builds seeded the latter. A preset's per-week rest still wins in the session.

## Injuries & pain (`injuries/`)

**Changing the record, a lock, the adapt flow or the pain check: read `docs/training/injuries.md`.**

- **A problem is recorded, followed and resolved, never diagnosed** (owner). Copy names no condition and
  no medicine, and every warning recommends a physiotherapist or a specialist.
- **The lock is SOFT, never a block** (owner): glyph + words, asked once per session, "Do it anyway" as a
  hold. Resolving lifts every lock.
- **A new catalogue exercise needs its decision in `EXERCISE_REGIONS`**, or `regions.test.ts` fails.
- Never offer an exercise that loads an active problem as a swap (`spareLocked`).
- `injuries` and `injury_updates` are local only, not in `SYNC_TABLES`. They travel in the training file
  and the full backup.

## Warm-ups

- **`warmup_routines` are the work AROUND the session**: a flat ordered `steps` JSON, never a program
  tree.
- Shipped ones (`user_id` NULL, `is_custom = 0`) are re-upserted by the seed from `warmup-content.ts` and
  can only be copied. Only `is_custom` rows sync and export.
- The content follows RAMP, with static stretching after the session: held stretches before lifting
  reduce force. Keep it so.

## Analytics

- **`MUSCLE_HEADS` is the one muscle vocabulary** (`muscles.ts`), finer than the figure so imbalances
  show. `knownHeads` resolves legacy spellings. `workout_days.focus_muscles` holds a retired, coarser
  one: dormant wire format, never read.
- **Attribution has ONE definition, `headShares`**: fractional sets, primary 1, secondary 0.5. An exercise
  naming no muscle falls back to `CATEGORY_HEADS`.
- **The catalogue tags the synergists that do real work** (owner). The families and reasons head
  `exercises.seed.ts`, and its test holds them. Isolation movements keep one muscle: `legacyRestFor`
  counts secondaries, so a tag there moves a rest.
- A muscle's best e1RM comes only from lifts it drives as a PRIMARY mover.
- **Fatigue is a model, not a measurement**: tune it in `muscle-load.ts`, and never let the UI present it
  as a physiological reading.
- Keep `react-native-body-highlighter`'s COMPONENT inside `components/BodyMap.tsx`: it draws fewer regions
  than metri measures. Heads collapse through `body-regions.ts`, which the printed map shares
  (`print/figure.ts`).
- Map colours live in `muscle-colors.ts` and always come with a legend (`<MapLegend>`, or `LegendDot`s
  for the week's bars): hue alone is not a signal.
