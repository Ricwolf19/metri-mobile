# Injuries & pain

Read before changing `src/features/training/injuries/`, a lock's mark or warning, the adapt flow, or
the summary's pain check. The core rules are in `src/features/training/AGENTS.md` ("Injuries &
pain").

## The record

- `INJURY_REGIONS` is stored text: add, never rename. A region without two sides keeps none
  (`hasSides`).
- Resolving writes when and how it was handled. The row and its updates stay as the history, and "It
  came back" reopens it. Deleting it takes its updates and leaves the program as it is.
- Every read and write is owner-scoped (`injuries.repo.ts`).

## Which exercise loads which region (`regions.ts`)

- **`EXERCISE_REGIONS` is an authored decision per catalogue id**, an empty list included. The rules
  by region are in the file's header. `regions.test.ts` holds it to the catalogue and pins the
  owner's own case: a lumbar problem locks the deadlifts, bent-over rows, back squat and standing
  press, not the leg press, hack squat or supported rows.
- A custom exercise falls back to its PRIMARY muscles (`HEAD_REGION`).

## The lock (`locks.ts`)

- **Always glyph + words**, wherever an exercise is listed: `LockTag` in lists, `LockBanner` on the
  session's page, the glyph on its chip with the words read aloud.
- The first set of a locked exercise asks once (`useInjuryWarning`): swap it, "Do it anyway" as a
  HOLD, or Cancel.
- The hold is kept on the snapshot for THAT exercise (`PlannedSlot.lockOverride`, additive JSON), so a
  variant swapped in asks again.
- **No swap anywhere offers an exercise that loads an active problem** (`spareLocked`,
  `sparingAlternatives`), the adapt flow's included.

## Adapting the program (`adapt.repo.ts`)

- It covers what is left of the running program, from the current phase on, enrolled copy only.
- One swap per exercise reaches every slot planning it, through `swapSlotsTo`, shared with the swap
  sheet's "rest of the cycle". A split already planning the new exercise keeps its slot.
- Each swap is recorded on the problem with the rests its slots had, so it can be changed or undone.
  An undo touches only slots still on the swapped exercise, and puts rests and week rests back.
- **Stored adaptations are untrusted JSON** (a file may have written them): read them through
  `validAdaptations`, and touch only the lifter's OWN enrolled slots.
- With no program running, a change moves nothing and leaves the record alone. Rewritten by itself,
  its undo would look for the wrong exercise.
- Resolving a problem keeps its swaps. The page says so and offers the undo.

## The pain check (`PainCheck`)

- On the summary the finish opened, never on one read later. Skippable: nothing has to be answered.
- One tap per active problem writes today's update, and a changed pick replaces it.
