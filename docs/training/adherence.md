# Adherence, swapped days and ended programs

Read before changing what marks a calendar day, the order splits come up in, the recovery warning,
or what ending and continuing a program does. The core rules are in
`src/features/training/AGENTS.md` ("Adherence", "Continuing an ended program").

## The automatic marks (`auto-adherence.ts`, `auto-adherence.repo.ts`)

- A planned day of the active enrollment that has PASSED with nothing marked becomes missed, with no
  reason. Never today, nothing before the enrollment started.
- **Each empty day is judged once**, against the schedule of that moment (an `app_meta` bookmark),
  so a schedule change never rewrites settled weeks.
- **Only empty days and automatic misses (`isAutoMissed`) are ever written.** A reason the lifter
  chose is their word.
- **An automatic mark is stamped at the start of its own day** (`stampedAt`): sync never pushes it,
  and any real answer from any device wins under last-write-wins.
- A session on an unplanned day makes up ONE planned day: the nearest open one within
  `MOVED_GRACE_DAYS` behind it, else the first open one ahead in the same Monday-first week. That
  day becomes `rest` + reason `moved`, so the streak holds.
- The day ahead exists for swaps: without it, a split trained early left the week's last planned day
  with nothing to train, and a swap read as a miss.

## The day sheet

- A red day changes only with a reason. `skip_reason` may ride any status.
- An answered day shows a summary with a "Change" link, never "Mark this day" again: re-offering it
  read as if nothing had been saved.
- `training_days.workout_day_id` on a missed day names the split it stood for.
- `workout_logs.status = 'skipped'` is legacy wire format that nothing writes. The week cursor still
  counts those rows (`isWeekComplete`) and deleting one is still their undo (`unskipDay`).

## Training a day out of order

- **It is a swap, never a skip** (owner). The session belongs to its own split
  (`workout_logs.workout_day_id`), so it resolves that slot. The split it jumped stays up next, and
  the cursor moves when every split is done, in whatever order.
- No column and no flag records a swap: keep it derived from the sessions (`swap-day.test.ts`).
- The swap's Start sits in the split's preview on the Train tab only: Home's row IS the split up
  next, and a split done this week offers none.
- **Every start asks about recovery first** (`useStartSplit`), the row's own Start included: a
  carried-over split the day after a swap is the same question.
- `recovery-warning.ts` reads MUSCLES (`headShares`), never a split's name, and calendar days, never
  hours. Its thresholds and their reasons sit beside them: tune against the presets, whose push day
  before legs-and-back must stay quiet.
- It is a dialog that warns, never a block. A read that throws reports and starts anyway.

## Continuing an ended program (`resume.repo.ts`)

- **Continue makes the SAME enrollment active again** (owner): its id, `startedAt`, cursor, sessions
  and history stay, and `training_weekdays` is re-derived from the current phase. "Start it over" is
  the ordinary start flow.
- Offered only while the copy AND its program row exist (`resumableEnrollmentsQuery`). Copies ended
  by builds before 1.32 were deleted, so they only start over.
- **Never two running programs**: with one running, Continue asks and ends it, and that one can be
  continued in turn. Refused while a program's session is open (a free session does not block it).
- **The ended gap is never judged** (`settleAutoAdherenceThrough` moves the bookmark to yesterday):
  nothing was planned then.
- Order matters inside that one transaction: `reconcileAutoAdherence` judges the program running NOW
  first, then it is ended, then the settle. Otherwise its passed days are never marked.
- Deleting a program leaves its ended copy, since its sessions read their splits' names from it, but
  it can no longer be continued.
- An ended copy holds no custom exercise hostage: `deleteCustomExercise` ignores its slots, then
  deletes them with the exercise, tombstoned, the lifter's own copies only.
