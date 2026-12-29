# Presets, the seed and the exercise catalogue

Code: `src/features/training/programs/`, `src/features/training/seed.ts`,
`src/features/training/exercises.seed.ts`. metrifitness.com copies the presets, `program-fit.ts` and the
catalogue: change them here first, then there.

## Presets

- **Foundations and Progression follow their source sheets.** A prescription, rest or cue changes because the
  sheet says so, not by taste. A pause has a length only where the sheet prints one.
- **A cue never names a grip or kit**: that makes it another exercise (`variants.ts`).
- **Foundations comes in a version per focus** (owner, 2026-12-28): Balanced, Lower body and Upper body, each its
  own program (`planOf`). The last two follow the owner's tables, not a sheet: sets move and never add up.
- **A focus is a preference** (owner): named by the muscles and never by sex, with nothing preselected. No copy says
  one beats Balanced, and the level check never asks about it.
- **Metri Home needs only dumbbells, a bench, a doorway bar and bands** (owner). Its 3- and 4-day plans are
  beginner versions, to failure with no RIR (owner).
- **A home program phase ends in a REP test, never a 1RM**: a home has neither the load nor the safeties. The
  `when-to-test-rm` guide says the same.
- **A preset says what it is in a short lead**, the rest on demand (owner).
- **A new preset needs a place** in `programFit` and in the `choosing-your-program` guide.

## Changing the seed

- **An edit to a template, a prescription or the catalogue reaches installed phones only with a `SEED_VERSION`
  bump.** Say what the bump does in the header of `seed.ts`.
- **Exercise and template ids are a contract**: history and enrolled copies hold them. Never rename one, never
  reuse a retired one, and never bare-delete a built-in exercise (`migrateLegacyExercises`).
- **A new exercise id must not be a pre-v4 one**, unless it is the same movement: the upsert would take the row
  back from the lifter it was handed to.
- **Enrolled copies are the lifter's rows** (ADR 0002). Correct one only in `correctEnrolledCopies`, leave an
  edited slot alone, and run it only on the bump that brought it.
- **Keep the `orderIndex` of every layout already shipped**: a copy's ids are random, so it finds its program
  phase by order (`presetPhaseOrders`).

## A new catalogue exercise

Tests hold the muscles, short name, rest and injury regions. Nothing fails when these are forgotten:

- its technique cues (`exercise-content.ts`);
- its family in `variants.ts`, when it is a movement on other kit or with another grip;
- `load.ts`, when one dumbbell is held in both hands or a unilateral lift holds a pair (`PAIR_PER_SIDE`);
- its art, only when a faithful one exists: a wrong movement teaches worse than none. The frames are CC BY-SA
  4.0, so keep `assets/exercises/ATTRIBUTION.md` and the visible credit.
