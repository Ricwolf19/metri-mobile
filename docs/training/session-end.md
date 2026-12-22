# Finishing, reopening, correcting and deleting a session

Read before changing how a session ends, its summary, the correction of a logged set, or what
deleting a session undoes. The core rules are in `src/features/training/AGENTS.md` ("Finishing a
session, history and the warm-up check").

## The end

- **`finishWorkout` stamps the end through `sessionEndAt` on every path** (last set, header check,
  stale prompt): the tap, or the last activity once the session sat idle past `SESSION_IDLE_CAP_MS`.
  A forgotten finish used to count the afternoon.
- The last planned set settling finishes the session at once (owner). Extra sets and exercises added
  today never trigger it. The header's check confirms only while planned sets are open.
- `closeSession` is the ONE teardown (rows marked missed, drafts, rest, day marks), shared with the
  stale prompt. A hand-copied one left drafts behind and a rest ringing.
- The session is filed on the day of its END (`sessionFiling`).

## Reopened sessions

- **Reopened = `in_progress` with `completedAt` kept** (`isReopened`, made only by `reopenWorkout`).
  So a query for finished sessions filters `status = 'completed'`, never `completedAt IS NOT NULL`.
- **Never abandoned**: abandoning deletes every set, and this was a complete session. No X,
  `closeSession('abandon')` refuses, and the stale prompt offers only Finish.
- It never rewinds or advances the program twice and never touches the day mark. Finishing again
  moves the end only for sets logged since, and keeps the first finish's day.
- Offered only from the summary the finish opened (`canReopenFromSummary`), never on one read later
  and never over another open session.
- The header's check is its only finish too (owner): a second Finish in the dock repeated it.

## The summary (`sessionReport`)

- Owner-scoped, since the route is deep-linkable, and computed from live rows on read.
- "vs last time" is `previousSplitSession`: the split or a TWIN of it in the phase (`planPlace`, the
  rule "Last training" uses, so the two never disagree), else the split named the same. Neutral
  numbers: no colour, no arrows.
- The time breakdown (`session-timing.ts`) is an ESTIMATE and says so. When too many sets were logged
  in bursts, show only the total and the timed rests.
- An exercise added today is never counted as missed.
- **The summary, the share card and the day sheet write through the same helpers** (`weightText`,
  `durationText`, `recordedDurationSeconds`, `setText`), so a session reads the same everywhere.
- Volumes are summed unrounded and rounded once, in the display unit. Whole kg first read a lb gym's
  100 × 20 as "1999.5 lb".
- Share is the screen's one lime action (`SummaryFooter`), and only once something was logged.

## Correcting a logged set

- `updateSet` rewrites in place: same ordinal, no rest, no advance.
- **An open correction is the only thing on its exercise that takes input** until Save or Cancel
  (`correcting` in `ExerciseCard`). Everything else stays in view, dimmed and disabled: a second
  pencil used to drop the first correction's draft.
- The load sheet seeds from and applies to the row that OPENED it, never whichever row has focus.
- Delete lives only inside the correction, as a trash glyph opening a dialog whose full-size hold
  deletes (owner). The logged row and its check disc are not buttons.
- **The live draft is keyed per slot (`liveDraftKey`), never by ordinal**: an ordinal key re-seeded
  the row after a delete or a restored skip and orphaned what was typed.
- **The live row is the first ordinal neither skipped nor logged** (`setRows`), never a count: a
  delete before a skipped set left no live row at all.
- Deleting the set the live row steps back onto hands it the correction's values, effort cleared
  (`liveAfterDelete`). `deleteSet` renumbers, so `set_number` stays 1..n per (log, exercise).

## Deleting a session

- `deleteWorkout`, always through `<DeleteSessionButton>`: log and sets go with tombstones, the day's
  mark passes to another session finished that day or clears, and the program rewinds.
- **`rewindUserProgram` only moves BACK, never past the deleted week**, so a position set by hand
  survives. It reopens a completed program only when nothing else is enrolled.
