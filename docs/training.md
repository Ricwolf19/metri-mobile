# Training (`src/features/training/`, `src/app/training/`)

Programs, adherence, the live session, load, records, effort and injuries. The module headers explain each
algorithm and its evidence. Here is what spans files.

- **Changing a preset, its copy or cues, the seed or the exercise catalogue**: read
  `docs/training/programs.md`.
- **Touching the session's notification, its service or the rest alarm**: read `docs/notifications.md`.

## Programs and adherence

- **Program schedule is days only** (owner): a weekday sits on the enrolled copy, never on a template, and the
  hour is the lifter's call. `start_minute` is dormant wire format.
- **The level check advises, never gates** (owner; `program-fit.ts`).
- **Nothing asks about a day** (owner): the calendar marks a passed planned day missed by itself. A missed day is
  a mark only, and its split stays next.
- **Training a day out of order is a swap, never a skip** (owner). No column records it: it is derived from the
  sessions. Every start goes through `useStartSplit`, which warns about recovery and never blocks.
- **Continuing an ended program makes the SAME enrollment active again** (owner; ADR 0002), and two programs
  never run at once. So an `abandoned` enrollment still has routines, splits and slots: a new read or correction
  of enrolled copies must decide whether it means them.
- **An unnamed program phase or split is stored as `''`**, never a generated name. `routineDisplayName` and
  `dayDisplayName` fall back at render.

## Free sessions

- **Tied to no program, and logging only** (owner; ADR 0012): nothing in one asks about a plan.
- **A new read that joins splits or enrollments must handle one itself** (`isFreeSession`).
- **Registered, never continued from** (owner): prefill, "Last training" and the suggestion of a program's
  session never read one. Records, progress, volume and recovery do.

## Sessions and history

- **A finished session is `status = 'completed'`**, never `completedAt IS NOT NULL`: a reopened one is
  `in_progress` with `completedAt` kept.
- **Every way of ending goes through `closeSession`.** The last planned set settling ends it at once
  (owner). A set logged beyond the plan, or on an exercise added today, never does.
- **History is append-only**: a repeated split is a new session, a logged set is corrected in place, and deletion
  is the one undo.
- **Every history read is scoped to its owner**: sync can hold another account's rows.
- **Filter out `set_logs.is_warmup` in every new aggregate**: older builds logged warm-up sets.
- **Never two copies of an exercise in a split or a session**: sets are counted per exercise, so the second reads
  the first one's sets.
- **The session renders from its planned snapshot**, immune to program edits. A new field there is additive JSON,
  read as optional.
- **A cue belongs to the program's slot, never to the exercise** (owner). The lifter's setup goes in their note.

## The session screen

- **Nothing pages on by itself, and the controls are docked, never in the scroll** (owner). The row keeps its
  height from set to set, so nothing moves under the thumb.
- **The weight is never typed in the row** (owner): its field opens the load sheet in every mode.
- **No up or down comparison beside the inputs** (owner): it read a technique or deload set as worse.

## Load, records and the suggestion

- **`weight_kg` is the number the lifter names and `load` is how it was built** (ADR 0007). Volume goes through
  `setVolumeKg`. Everything else reads `weight_kg`.
- **How many dumbbells is the exercise's fact, never asked** (owner; `exerciseHands`).
- **Sum volume unrounded and round once, in the display unit**: whole kg first read 100 × 20 lb as "1999.5 lb".
- **Records, progress and the suggestion read one estimate** (`strength.ts`). Nothing else computes an e1RM.
- **The suggestion is a hint, never a fill, and never shows on a preset** (owner). The presets' sheets progress by
  reps and effort, which is the lifter's call. On a custom program it is a switch, off by default.
- **A suggestion under last time's weight is usually not a bug.** It solves the same strength for the middle of
  the row's range, rounds down to what the gym holds, and plans no progress of its own.

## Effort

- **The effort mode belongs to the enrollment, and every mode stores the same `rir` / `is_failure`**, so history
  reads all sets alike. Word an effort with `effortWords` / `effortMark` and the session's mode.
- **Effort anomalies are a pattern, said gently, never a verdict** (owner): "may", in `info`, never red, with one
  thing to try. One engine, `effort-anomalies.ts`, feeds the session, the summary, Metrics and Highlights.
- **Failure is no fault by itself** (owner): it is judged by its cost on the exercise, and never flagged where the
  plan of that session asked for it.

## Injuries and pain

- **A problem is recorded, followed and resolved, never diagnosed** (owner). Copy names no condition and no
  medicine, and the warning points to a physiotherapist or a specialist.
- **The lock is soft, never a block** (owner). It always shows a glyph and words.
- **No swap anywhere offers an exercise that loads an active problem** (owner; `spareLocked`).
