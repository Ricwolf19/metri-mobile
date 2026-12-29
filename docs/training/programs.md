# Built-in programs, the catalogue and the seed

Read before changing a preset, its copy or cues, the exercise catalogue, `seed.ts` or the start
flow. The core rules are in `src/features/training/AGENTS.md` ("Programs and the Train tab", "Seed
ids and phase names").

## Presets

- **Foundations and Progression follow their source sheets** (PB1 → Foundations, PB2 →
  Progression). A prescription, rest or cue changes because the sheet says so, not by taste: the
  presets keep their own rests and never read `catalog-rest.ts`.
- **A pause's length is printed only on Progression phase 2's bench (2 s).** Every other pause is a
  plain "Pausa": write a number only where the sheet prints one.
- **A cue never names a grip or kit**: the grip or the kit IS the exercise (`variants.ts`). Sets are
  counted per exercise, so two grips on one id share their count.
- **Cues resolve at render** (`programs/badge-copy.ts`): the stored string stays as the seed or the
  lifter wrote it, in either language. A pause is also spelled out (`badgeDetail`), since a two-word
  pill was forgotten mid-set.
- **Foundations comes in three versions** (owner's call, 2026-12-28): Balanced, Lower body and Upper
  body, each its own program. `metri-foundations-focus.ts` is the owner's tables, not a sheet, and its
  test holds the days and the weekly sets. Phase 1 is shared, and sets move, never add up.
- **A focus is a preference, by muscles and never by sex, with nothing chosen for the lifter** (owner).
  No copy says one beats Balanced. `program-fit.ts` maps each version to its plan (`planOf`): the lists
  show the plan once, `FocusPicker` offers the versions, and the level check never asks about it.
- **Metri Home needs a pair of dumbbells, a bench, a doorway bar and bands** (owner): a slot is
  `dumbbell`, `bodyweight` or `band`, a kettlebell only among the alternatives, every slot a rep
  RANGE. `metri-home.test.ts` holds kit, ranges and weekly volume.
- **The 3- and 4-day home plans are beginner versions** (owner): every working set to failure, no
  RIR, `simple` effort, prefill off, like Foundations. The 5-day is the intermediate's, by RIR.
  `isBeginnerPreset` and `PRESET_EFFORT_MODE` carry it, so change both together.
- **Week 4 of a home phase is a REP test, never a 1RM**: a home has neither the load nor the
  safeties for one. The `when-to-test-rm` guide says the same.
- A phase is one routine, except where `RoutineSeed.phase` groups several (Foundations' phase 3: a
  routine per week). A copy's ids are random, so it finds its phase by `program_id` +
  `order_index` (`presetPhaseOrders`): keep the orders of every layout already shipped.

## Preset copy

- **A short lead, the rest on demand** (owner): one or two sentences, at most 110 characters. It is
  also the seed's stored EN base and the printed sheet's subtitle. Facts and `more` hold the rest.
- A home plan's `more.plainly` says what dumbbells cannot build. Keep it honest and present.
- `preset-copy.test.ts` holds every preset to this, and its facts' days and weeks to the seed data.
- Bilingual preset, catalogue and warm-up copy lives in content modules (`programs/index.ts`,
  `exercise-content.ts`, `warmup-content.ts`), not in the i18n dictionaries.

## Changing the seed

- **Any edit to a template, a prescription or the catalogue needs a `SEED_VERSION` bump** to reach
  installed phones. Say what the bump does in the header of `seed.ts`, its history.
- **Ids are a contract**: exercise and template ids are referenced by history and enrolled copies.
  Never rename one, never reuse a retired one (`pb-2-0`, `ul-4`, `fb-3`; Foundations' `r3`, `r3a`,
  `r3b`).
- **Remove a built-in exercise through the demote-or-delete migration**
  (`migrateLegacyExercises`), never a bare delete: referenced rows become the lifter's own.
- A new exercise id must not be a pre-v4 one unless it is the same movement: the upsert re-promotes
  the row and takes it back from the lifter who was handed it.
- **Enrolled copies are the lifter's rows.** Correct one only in `correctEnrolledCopies` /
  `SLOT_FIXES`, guarded so an edited slot is left alone, and only on the bump that brought it
  (`since`): re-run later, a fix undoes what the lifter chose since.
- Those corrections read `active` and `paused` copies. A new one must decide for `abandoned` too,
  since an ended program can be continued.
- `rekeyGripHistory` is the one place a seed relabels logged history.

## A new catalogue exercise, everything it touches

- `exercises.seed.ts` (its muscles follow the family rules in that header, held by
  `exercises.seed.test.ts`), `exercise-content.ts`, `exercise-short-names.ts`, and
  `CATALOG_REST_SECONDS`.
- `EXERCISE_REGIONS` (`injuries/regions.ts`): the test fails until the id is decided.
- `FAMILIES` in `variants.ts` when it is a movement on other kit or another grip.
- `load.ts` when it is loaded unusually: one dumbbell in both hands, or a pair on a unilateral lift
  (`PAIR_PER_SIDE`).
- Its art, if a faithful one exists ("Exercises" in the training `AGENTS.md`).

## The start flow

- One pick of training days per splits-a-week count (`splitCounts`), applied to every phase with
  that count in split order (`scheduleFromPicks`). The split editor moves one split's day.
- A plan with a version per focus waits for one. The balanced version has the plan's own id, so a pick
  made earlier travels as the `focus` parameter (`focusOf`).
- `enrollInProgram` refuses an incomplete schedule or a tree that fails `validateProgramForStart`.
- `start_minute` is dormant wire format: the start flow and the editors never write it and nothing
  reads it. The hour is the lifter's call (owner).
