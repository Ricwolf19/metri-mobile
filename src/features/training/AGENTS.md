# Training (`src/features/training/`)

Read with the root `AGENTS.md`. The session's notification, its foreground service and the rest
timer are in `src/features/notifications/AGENTS.md`; the workout screen itself is
`src/app/training/workout/[id].tsx`, whose page is `components/ExerciseCard.tsx` here.

## Programs and the Train tab

- **Preset cues ("Pausa 1s", "Agarre supino") resolve at render** through
  `programs/badge-copy.ts` (`badgeLabel`, either language's spelling finds the pair); the stored
  string stays whatever the seed or the lifter wrote. A pause carries a `detail` ("Hold the
  bottom 1 s before pushing", `badgeDetail`) and the session card draws it in `info`, spelled
  out — a two-word pill was forgotten by set three. Both presets were re-read against their sheets on 2026-11-09 (PB1 → Foundations, PB2 → Progression): the sheets print a pause length ONLY on Progression phase 2's bench (2 s), so every other pause is a plain "Pausa" (the old "Pausa 1s" was an invention); Foundations' false pyramids carry "Mismo peso" (one weight, the 8-rep max, across the sets). A cue that named a grip or kit is gone: the grip or the kit IS the exercise now.
- **The Train tab is the daily work, one `SectionLabel` per section** (owner's request,
  2026-12-21: with many programs of their own the catalogue made it a long scroll), in this
  order: the current program — or, with none running, the ended one to continue ("Pick up where
  you left off", below) — then the free session (below) and Programs, the way to the catalogue
  (with nothing running Programs comes first, a lime card asking for one; otherwise one row with
  the counts), warm-ups, injuries & pain (owner's call, 2026-12-10), then your training data as
  ONE row at the end (`plan/DataEntryRow`, owner's call 2026-12-03). The jump row follows
  (`jumps.ts`). **The catalogue is `/training/programs`**: the ready-made plans and train at
  home as cards (`ProgramSection`), then your programs as compact rows of ONE card
  (`ProgramRow`: the name, the description on one line, its Start; create and scan close the
  section, so it shows even empty), the running program left out as the tab always did, and a
  search field (`fold`, every list narrowed) once it lists `SEARCH_FROM` (8) programs. A
  program's page stays `/training/program/[id]`; Search lists the catalogue too. Its start action is `StartButton`
  (`training/components`), the compact lime button inline beside what it starts — the split up
  next, a program's name, a split trained in its place from its preview — never a full-width block or a large Play (owner's call, 2026-12-01:
  they pulled the eye from the plan). A program of the lifter's own clamps its description to
  two lines through `ClampedText`, whose "Read more" opens the program or expands in place.
- **A preset says what it is in a short lead, its facts and parts on demand** (owner's call,
  2026-12-02: the descriptions were too long to read on every card). `PresetCopy`
  (`programs/types.ts`) holds, per language, the `description` — a lead of one or two
  sentences, at most 110 characters, also the seed's stored EN base and the printed sheet's
  subtitle — the `facts` (level, days a week, length, where, a session's length) and `more`:
  who it is for, what it needs, how it runs (one short line each) and, for the home plans, what
  dumbbells cannot build said plainly (`presetProgramAbout`). The card shows the lead, the facts
  as a `BadgeRow` and a "Read more" that opens the program; the program screen
  (`ProgramAbout`) shows the lead and the facts, and its "Read more" expands the parts in place.
  `preset-copy.test.ts` holds every preset to it, the facts' days and weeks to the seed's data.
- **Program schedule is DAYS only** (`workout_days.weekday`, on the ENROLLED copy only; templates
  stay NULL). When in the day is the lifter's call — owner's call, 2026-11-16: an exact hour per
  split was more than anyone plans. The start flow (`/training/start/[id]`) asks ONE pick of
  training days per splits-a-week count the phases use (`splitCounts`; it opens on
  `suggestWeekdays`), and every phase with that count takes those days in split order
  (`scheduleFromPicks`); the split editor still moves one split's day. `enrollInProgram` refuses an
  incomplete schedule or a tree that fails `validateProgramForStart`. `start_minute` stays as wire
  format: the start flow and the editors never write it (the seed's phase rebuild only carries an
  existing value over), and nothing reads it — its one reader, the training-time reminder's
  one-time seed (`timeSet`), went with that reminder (owner's call, 2026-12-01).
- **The RM-test week** is `routines.rm_test_week` (synced column, additive; copied by `enroll`, set
  by the seed on templates only, edited in the routine editor, clamped by `clampRmTestWeek`).
  `isRmTestWeek` drives the Train-tab chip (`info`) and the workout subtitle; the guide is
  `/docs/when-to-test-rm`.
- **Metri Home** (`programs/metri-home.ts`: `metri-home-3`/`-4`/`-5`, owner-approved
  2026-11-29) trains with a pair of dumbbells, a bench, a doorway bar and bands: slot exercises
  are `dumbbell`, `bodyweight` or `band` only, a kettlebell only among the alternatives, never a
  barbell, machine or cable (`metri-home.test.ts`, with the weekly volume targets). Every slot is
  a rep RANGE. The 3- and 4-day plans are the BEGINNER versions (owner's call, 2026-12-01: a
  first program should not ask a reserve nobody can judge yet): like Foundations, every working
  set goes to failure with no RIR — `compound` (3 min) and `acc` slots, a set of four dropping
  one in week 4 — and they log effort in `simple`. The 5-day plan is the intermediate's, its
  slots one of three kinds (`ramp`, `steady`, `acc`) by RIR. Each phase's week 4 is a REP test
  — the main lift's top set to failure at the week-3 load — not a 1RM, which a home has neither
  the load nor the safeties for (`when-to-test-rm` says so "At home"). `isHomePreset` sets them apart: the Train
  tab lists them in their own "Train at home" section after "Recommended", and their program
  screen links the `training-at-home` guide and a gym near you under the description — its
  "Said plainly" part (`more.plainly`) says what dumbbells cannot build.

## Seed ids and phase names

- **Seed ids are a contract.** Catalog exercise ids and preset template ids (`metri-foundations`,
  `metri-progression`, `metri-home-3`/`-4`/`-5`) are referenced by user history and enrolled copies. `seedTraining` is
  versioned in `app_meta` (v9 flips `unilateral` through the upsert; v11 drops the "O similar" cue —
  `RETIRED_BADGES` in `session-badges.ts` hides it on open snapshots; v15 moves ENROLLED Foundations phase 1 onto the lying press too, keeping the seated one as an alternative; v17 re-reads both presets against the sheets: new catalog exercises for the grips and the machines the sheets draw (`supinated-`/`close-grip-`/`wide-grip-lat-pulldown`, `decline-sit-up`, `machine-crunch`, `machine-fly`, `machine-rear-delt-fly`, `cable-pullover`, `cable-hammer-curl`, `barbell-spider-curl`), Foundations rests at 2 min where it had 90 s, its phase 3 as four 1-week routines (`r3w1`…`r3w4`, A·B·A / B·A·B alternating weekly as the sheet recommends; `r3a`/`r3b` retired), and `correctEnrolledCopies` carries it into enrolled copies — a phase 3 not yet reached, trained or edited is rebuilt on the same weekdays (ids derived from enrollment + template, so two synced devices write the same rows), wrong slots move (`SLOT_FIXES`), and sets logged on a grip cue move to the grip's exercise when the session snapshot holds ONE pulldown carrying that cue AND its plan slot now trains that grip (`rekeyGripHistory`, the one place a seed relabels history); v18 drops the last grip cue, Foundations' "Agarre prono" (the plain pulldown IS the pronated grip), from the template and the enrolled copies (a `SLOT_FIXES` entry whose `to` is its `from`), and from v18 on v17's corrections and every slot fix run only on the bump that brought them (`since`; `seedTraining` knows the version it upgrades from) — re-run on a later bump, they undid a 90 s rest or a swap back the lifter chose since; v19 adds the three Metri Home presets and the 22 home exercises, inserts only (nothing retired, no enrolled copy touched; `push-up`, a pre-v4 id, comes back as catalog through the upsert as v10's variants did); v20 turns the 3- and 4-day home templates into the beginner versions (every working set to failure, no RIR) through the week-config upsert alone, no enrolled-copy correction (owner's call, 2026-12-01: nobody ran them yet); v21 re-reads the catalog's muscles (Analytics) through the exercise upsert alone — built-in rows only, a custom exercise (random id, `is_custom`) is never touched; v22 adds 27 variants (the kit and one-side versions of movements already taught: one-arm overhead extensions, rope / one-arm / band pushdowns, one-arm curls and rows, the single-leg press and extension, the hip-thrust family, the seated leg curl, Smith and machine presses…) through the exercise upsert alone, inserts only — no pre-v4 id among them (a row v4 demoted stays the lifter's), no setting, note, slot or history touched; v14 corrects the presets
  against the source PDFs — the French press is lying (`skullcrusher`, `barbell-skullcrusher`)
  or overhead (`overhead-tricep-extension`, `cable-overhead-extension`, `french-press`), two
  families, never one); removing a built-in
  exercise goes through the demote-or-delete
  migration in `seed.ts` (never a bare delete), and retired template ids (pb-2-0, ul-4, fb-3)
  are never reused. Bilingual catalog/preset copy lives in content modules
  (`exercise-content.ts`, `programs/index.ts`), not the i18n dictionaries.
- **Unnamed phases/splits are stored as `''`, never a fake default name.** Every renderer falls
  back to the localized slug (`phase-N`/`split-N`) via `routineDisplayName`/`dayDisplayName` in
  `features/training/labels.ts` (orderIndex is 0-based, slugs are 1-based). Don't re-add
  name-required validation to those editors and don't write generated names at create time.

## Adherence

- **Adherence colours** come from `features/training/adherence-colors.ts` (brand = trained, red-500 +
  near-black = missed, gray = rest) for the calendar, the week strip and the day sheet — never inline.
- **Adherence follows the schedule.** Only PLANNED weekdays (`training_weekdays`, re-derived by
  `refreshTrainingWeekdays` from the current phase) can break a streak or be marked missed;
  unlogged unplanned days are neutral, and with no schedule every unlogged day breaks. **The calendar fills itself** (`planAutoMarks` / `reconcileAutoAdherence`, run by `useAutoAdherence` on mount and foreground and by `closeSession` on finish): a planned day of the active enrollment that has PASSED with nothing marked is written missed with no reason (`skipPlannedDay`), never today and nothing before the enrollment started; a session finished on an unplanned day within `MOVED_GRACE_DAYS` (2) makes up the nearest open planned day before it, which becomes `rest` + reason `moved`, so the streak holds; one that made up nothing behind it makes up the first open planned day AFTER it in the same Monday-first week (trained early — a swap whose jumped split went on the next, unplanned day leaves the week's last planned day nothing to train; 2026-12-03), never the next week's; each session makes up one day, the day behind first. Only empty days and automatic misses (`isAutoMissed`: skipped, no reason, no legacy log) are ever written: a reason the lifter chose is their word. An empty day is judged ONCE (an `app_meta` bookmark; the first run looks back at most `CATCHUP_DAYS_BACK`), so a schedule change never rewrites settled weeks, and every automatic mark is stamped at the START of its own day (`stampedAt`): sync never pushes it and any real answer, from any device, wins under last-write-wins. A red day changes only with a reason (the day sheet asks), and `skip_reason` may ride any status. The schedule read is the CURRENT phase's weekdays. Finishing a
  workout marks the day; manual marking in the Day Detail sheet is the fallback for any past date.
  Nothing ASKS about a day (owner's call, 2026-12-01: asking was inconsistent beside a calendar that
  marks itself): the Home catch-up banner and the session check-in notification are gone.
  **Marking a day missed is an adherence mark only** (`skipPlannedDay`, the one writer, from the
  day sheet and the automatic marks): the planned split is NOT resolved. **Splits come up in
  order** — the Train tab's row Start (and Home the same one, through `useStartSplit`) is the
  first split by `orderIndex` without a session this week (`nextPendingSplit`), whatever the
  weekday says; a split whose day passed is "carried
  over" to the next session, and every other split of the week opens in
  `SplitPreviewSheet` (it and the program screen's quick view, `ProgramQuickView` — step
  through phases, pick a split and a week; an exercise's book opens its guide, closing the sheet
  first since a Modal stays drawn over a push, and the quick view reopens where it was on the
  way back — draw the same `splitPreview` read through
  `SplitExercises`, so what is read is what a session opens). The plan is finished, never left with a hole, and only a completed
  session moves the cursor.
  **Training a day out of order is a swap, never a skip** (owner's request, 2026-12-03: "the
  machines are busy, do the upper-body one first and the other one the next day"). A split of
  the week not trained yet, opened while another is up next, carries a Start at the top of its
  preview beside "Up next is X. Train this one today instead, and X stays up next" (the sheet's
  `swap`, the Train tab's `swapFor`; never on Home, whose row IS the split up next, nor on a
  split done this week). The session is the split's own (`workout_logs.workout_day_id`), so it
  resolves that slot for the week, the one it jumped stays `nextPendingSplit`'s answer ("carried
  over" once its day passes), the cursor moves only when every split is done in whatever order
  (`isWeekComplete`), the day reads trained with the split it really was, and the week objective,
  prefill and "vs last time" read the slot as usual. No column, no flag: the schedule already
  resolved splits by session, and the calendar's early make-up (above) keeps a swap from marking
  a day missed (`swap-day.test.ts`). **Every start asks about recovery first** (`useStartSplit`,
  the swap and the row's Start alike: a carried-over split the day after the swap is the same
  question): `recoveryWarningFor` (`recovery.repo.ts`) reads the week's planned sets of the split
  against the WORKING sets of the lifter's sessions finished today or yesterday — calendar days,
  not hours, so a Monday evening and a Wednesday morning have Tuesday's rest between them — and
  the pure `recoveryWarning` (`recovery-warning.ts`, its thresholds and why beside them) answers
  from the MUSCLES (`headShares`), never the split's name: a head counts as trained from 2
  fractional sets, the trunk (abs, obliques, lower back) never; a split day warns when half its
  work lands on trained muscles (upper after upper, lower after lower, a split after a full
  body), a full-body day (each half at least 30 %) from a quarter — not after ANY training, since
  Progression's legs-and-back day spreads like a full body and follows its push day by design.
  Push after legs, or pull after push, stays quiet. The warning is a dialog, "Start anyway" or
  Cancel, never a block, naming when and up to three shared muscles; a read that throws reports
  and starts.
  `status: 'skipped'` on `workout_logs` is legacy wire format: older
  builds wrote it to resolve a week, `completedDaysQuery`/`isWeekComplete` still count those
  rows and deleting one is still their undo (`unskipDay`), but nothing writes it any more.
  `training_days.workout_day_id` on a missed day names the split it stood for. `active` ("other
  activity") is a fourth day status, neutral for the streak like rest; `moved` is a skip reason.
  Both are wire format. The day sheet shows an answered day as a summary (status, reason, the
  carried-over split, the linked session) with a "Change" link — it never re-offers "Mark this day".

## Continuing an ended program

- **Ending a program keeps its copy** (owner's request, 2026-12-21: "pick it back up where I
  left it"). `abandonEnrollment` only sets `status: 'abandoned'`; the enrolled routines, splits,
  slots and weeks stay, at the position they had. Before this build it deleted the copy, so an
  enrollment an older build ended has nothing to resume and is never offered (it starts over
  through the start flow like any program). `resumableEnrollmentsQuery` lists the ended ones
  whose copy AND program row exist, newest ended first; `resume.repo.ts` holds the rules.
- **Continue is the SAME enrollment made active again** (`resumeEnrollment`): its id, its
  sessions and its history (`/training/history`, "vs last time", the calendar) are its own, its
  `startedAt` stays, the cursor is where it was, and `training_weekdays` is re-derived from the
  current phase. Offered on the program's page ("Continue where you left off" over "Start it
  over", which is the ordinary start flow) and, while NO program runs, as the Train tab's first
  section with the phase and week it stood on (`resumePlace`). With another program running,
  Continue asks first and ENDS that one (`useResumeProgram`'s confirm, the same answer as
  "Switch to this program") — never two running programs, and the one ended can be continued in
  its turn. Refused while a PROGRAM's session is open (ending a program is: abandon is disabled
  then); a free session belongs to none and does not block it. A refusal is a toast.
- **The ended gap is never judged** (`settleAutoAdherenceThrough`): Continue moves the
  calendar's bookmark to yesterday, so `reconcileAutoAdherence` never writes the days the
  program was ended as missed — the marks start again from the day it runs. Nothing was planned
  while it was ended (the catch-up only ever reads the RUNNING enrollment). The program
  running at the time is judged FIRST, in the same transaction (`reconcileAutoAdherence` before
  it is ended and before the settle): its planned days already passed are marked as ever, never
  skipped over by the bookmark's move (senior review, 2026-12-21).
- **What an ended copy still holds**: deleting its program leaves the copy (its sessions read
  their splits' names from it) but it can no longer be continued; it holds no custom exercise
  hostage — `deleteCustomExercise` ignores slots of ended copies and deletes them with the
  exercise (tombstoned). Seed corrections of enrolled copies (`correctEnrolledCopies`,
  `SLOT_FIXES`) read `active`/`paused` only: a future correction must decide for `abandoned`
  copies too, since they can run again.

## Free sessions

- **A session tied to no program** (owner's request, 2026-12-21: a holiday, another gym, a day
  around an injury). It opens EMPTY (`startFreeSession`, `useStartFreeSession`: the Train tab's
  free session row, and Home's no-program / week-done cards), the lifter adds exercises through
  the session's add sheet (`addSessionExercise`: today only, never kept — no scope dialog —
  each opening ONE set, `FREE_ADDED_SETS`, no effort asked) and logs sets; "Add a set" gives
  more. Logging only: effort runs in `free` mode, no set row names a target (`ExerciseCard`'s
  `logOnly`), the strip counts sets without a plan's total, reordering asks nothing, a swap is today's at once (no scope sheet: there is no plan beyond today for it to reach), and a
  locked exercise asks once before its first set like in any session (`useInjuryWarning`).
- **No schema change: a sentinel.** `workout_logs.user_program_id` and `workout_day_id` are NOT
  NULL and synced, so a free session carries `FREE_SESSION_ID` (`'free-session'`) in BOTH and
  week 0 (`free-session.ts`, `isFreeSession`). No row of any table has that id, so every read
  scoped to an enrollment or a split leaves it out by construction: the week cursor
  (`isWeekComplete`, `advanceUserProgram`), the Train tab's done splits, the program's history
  query, `previousSplitSession` (no "vs last time"), the week objective. Chosen over a hidden
  per-user program: that would have put a fake program, enrollment, routine and split on the
  wire and in every program list, export and import to exclude, and an active enrollment for
  the catch-up to judge. The cost is that any NEW read joining `workout_days` or enrollment
  columns must name a free session itself (`isFreeSession`).
- **The calendar reads `active`, not `trained`** (`TrainingDayStatus`: "a session off-plan"):
  `finishWorkout` marks the day "other activity" — neutral for the streak, never a make-up of a
  missed planned day (those need `trained`) — and only when the day holds no mark: a program's
  session that day keeps it `trained`. Deleting a program's session hands the day to a free one
  as `active` (`releaseTrainingDay` prefers a program's session). It never moves a program, nor
  counts for or against its adherence.
- **Registered, never continued from** ("register it, don't continue the progression from it"):
  a program's session never reads a free session's sets back — `previousSessionSets`' last tier
  skips them (prefill, "Last training", the notification's next set) and so does the set
  suggestion (`suggestionHistory`, `planOnly`). A free session itself prefills from the newest
  session of the exercise, any. Records, e1RM, progress, volume, the muscle map, the recovery
  warning and the timeline count it: it is work that was done. It is in the history (its own
  "Free sessions" group, `freeSessionsQuery`; the Train tab links it while no program runs), the
  day sheet, the timeline ("Free session") and the training export as the sentinel (an import
  passes it untouched: no file row has that id).
- **Finishing one with nothing logged discards it** (`closeSession`, and the header's check asks
  the discard question): an empty "other activity" would claim the day.

## Finishing a session, history and the warm-up check

- **A session ends when the lifter is done, not when someone remembers to tap** (owner's call,
  2026-11-24). The last planned set settling (logged or skipped) finishes it at once (`finishNow`,
  behind the blocking overlay) and `replace`s the workout with `/training/summary/[id]?finished=1`;
  the header's check confirms only while sets are still open, and extra sets or exercises added
  today never trigger it. `finishWorkout` stamps the end through `sessionEndAt` on EVERY path (the
  auto finish, the header, the stale prompt): the tap, unless the session sat idle past
  `SESSION_IDLE_CAP_MS` (30 min) — then its last set, or its start — so a forgotten finish no
  longer counts the afternoon; it files the day of the END (`sessionFiling`), is a no-op on a
  session that is not open, and `closeSession('finish')` marks open rows missed first. The summary
  (`sessionReport`, owner-scoped) shows the stats, the top exercise (`pickTopExercise`: the biggest
  8-week progress, else the strongest record, else the most volume), the records, each
  exercise's sets, "vs last time" (`previousSplitSession`: the previous completed run of the
  split or of a TWIN of it in the phase, newest first — "Last training"'s rule, `planPlace`:
  comparing Foundations' Wednesday Session 2 with last week's Session 2 skipped the Monday the
  card showed — else of the split NAMED the same in the enrollment, which carries the first week
  of a phase back to the one before; deltas neutral, no colour, no arrows) and the time breakdown
  (`session-timing.ts`), an ESTIMATE that says so: lifting at 40 s a set, rest as recorded (else
  planned, capped by the gap), setup allowances, idle — and with 30 % or more of the sets logged in
  a batch (under 20 s apart, no rest between) only the total and the timed rests. Its share card
  sits in the page, live, under the top exercise (`ShareCardPreview`: the template itself, scaled;
  a tap opens the composer), and Share — the screen's one lime action — and Done stay fixed in its
  bottom bar (`SummaryFooter`; Share only once something was logged). Reached from the finish its
  top bar offers "Back to session" (`ReopenSessionButton`: a glyph and "Reopen", a 31.5 dp
  pill slopped to 45.5 so the bar stays 48 dp, its meaning in the hint; `canReopenFromSummary`: never on a summary read later, never over another
  open session); from the day sheet's "Summary" it is read-only. **Reopened**
  = `in_progress` with `completedAt` KEPT (`isReopened`, made only by `reopenWorkout`): it never
  rewinds the program (`advanceUserProgram` moves only on the cursor's own week, so finishing again
  never advances twice) nor touches the day mark, and it is never abandoned — no X,
  `closeSession('abandon')` refuses, the stale prompt offers only Finish — because abandoning
  deletes a complete session's sets. Finishing it again moves the end only for sets logged since
  and keeps it on the first finish's day. The header's check is its ONLY finish (owner's call,
  2026-12-01: the dock's Finish bar repeated it and cost the dock a row); a correction or an
  extra set takes the docked bar like in any session. A query for finished sessions filters `status = 'completed'`, never
  `completedAt IS NOT NULL`; the report is owner-scoped (`sessionReport(logId, userId, …)`), reads
  an older session's end with today's rule (one saved up to a late tap is no idle time), never
  counts an exercise added today as missed, and the summary, the card and the day sheet write
  weights and durations through the same helpers (`weightText`, `durationText`,
  `recordedDurationSeconds`) — and the summary and the card a set through ONE, `setText`
  ("60 kg × 8"). Volumes are summed unrounded and rounded once, in the display unit
  (whole kg first read a lb gym's 100 × 20 as "1999.5 lb").
- **Session history is append-only; deletion is the one undo** — except a logged SET, which the
  lifter reopens in place from the pencil at its row's end (`updateSet`: same ordinal, no rest,
  no advance; the draft lives under `editDraftKey`). An open correction is the ONLY thing on its
  exercise that takes input until Save or Cancel (`correcting` in `ExerciseCard`): the live row,
  the other pencils, a skipped set's restore, Extra set, the finish card's "Add a set" and
  "Next exercise", skip and swap stay in view, dimmed and
  disabled, while the docked bar (± and the effort pick, uncaptioned: the row in the card names
  its set) and the load sheet drive the correction — owner's
  report: interaction on every set at once was confusing, the live row's load picker opened the
  sheet on the correction, and a second pencil dropped the first correction's draft. The load
  sheet seeds from and applies to the row that opened it, never "whichever row has focus". The
  correction is where a set is deleted: a trash glyph with a 44 dp target in the header's
  corner — where the live row keeps its Skip glyph, beside the X that stops the correction —
  opens a dialog naming the set ("Delete set 2?", one line on what it costs), whose full-size
  hold deletes (`confirmDeleteEditing`; owner's calls, 2026-12-01: a `ghost` hold on the bare
  glyph among the row's inputs was too small a target, then one corner for every way out of
  the set). A logged row itself and its check disc are not buttons.
  Deleting the set the live row steps back onto hands it the correction's values, effort cleared
  (`liveAfterDelete`). The live draft is keyed per slot (`liveDraftKey`), never by ordinal — an
  ordinal key re-seeded the row from the prefill after a delete or a restored skip and orphaned
  what was typed — and the live row is the first ordinal neither skipped nor logged (`setRows`,
  `set-rows.ts`), never a count: a delete before a skipped set left no live row at all. And `deleteSet` renumbers the rest so `set_number` stays 1..n
  per (log, exercise). A repeated split is a new `workout_logs` row, never a rewrite. `deleteWorkout` (reached from `/training/history` and the
  day sheet, both through `<DeleteSessionButton>`) hard-deletes the log + sets with tombstones, hands
  the `training_days` mark to another session finished that day or clears it, and calls
  `rewindUserProgram` — the inverse of `advanceUserProgram`. Rewind only moves BACK, and never
  past the deleted week, so a position set by hand survives; it reopens a completed program only
  when nothing else is enrolled.
- **Warm-up is a per-session check, not logged sets.** `workout_logs.warmup_done` (synced,
  nullable = not asked) is written by the card at the top of the session (`setWarmupDone`); the
  per-exercise warm-up rows and the ramp suggestion were removed. `set_logs.isWarmup` stays as
  wire format for the rows older builds wrote: every read path still excludes them — volume,
  PRs, e1RM, progression and the muscle models — so a new aggregate must filter them too.

## Sets and load

- **`weight_kg` is the number the lifter names; `set_logs.load` is how it was built.** A bar +
  plates total, a stack, or ONE dumbbell (per hand, per side on a unilateral exercise). Volume
  reads the DERIVED total through `setVolumeKg` (`features/training/load.ts`; in SQL,
  `json_extract(load, '$.hands')`) — only two dumbbells double the number; records, the
  estimate, the suggestion and prefill stay on `weight_kg` (a dumbbell PR is "the 30s"). Pre-upgrade dumbbell
  rows carry no detail and count ×1, so a lifter's weekly volume steps up the week they start
  using the sheet — accepted, no migration. **The live row's weight field is never typed**
  (owner's call, 2026-12-01: "no keyboard in the row for weight"): it shows the TOTAL — or ONE
  dumbbell — and a tap opens the load sheet in every mode (`LoadPickerField`); the docked bar's
  ± change it in place, opening nothing. What the number MEANS still follows `rowInputMode`: on a
  bar, or a machine the lifter marked as plate-loaded, the ± step the weight PER SIDE and the
  total follows (`RowDraft.weight` stays the total, `RowDraft.side` the stepped side); dumbbells
  step one dumbbell; the rest step the total — a band (`equipment` `band`) too: its number is
  the band's rating, a plain number like bodyweight's (`LOAD_KIND_FOR.band` is null; typed
  `other`, the sheet offered it bar, pins and dumbbells). On both the weight may stay EMPTY and
  the set logs 0 (`weightOptional`), and the field's screen-reader hint says so
  (`training.weightOptionalBody` / `…Band`): the check refused a pull-up with nothing added,
  which is a whole set. Every change to the number but the sheet's — the ± and the suggestion's
  Use — re-derives the detail through `deriveLoad` (plates split greedily onto the rack, a stack
  total onto its pin), so a bump never drops the plates; the sheet is the one caller that hands
  its own `load`. A side the ± stepped snaps to 0.25 kg / 0.5 lb on confirm, and nothing else
  snaps: a side DERIVED from a total — the sheet's, a seed's, a correction's — and any number
  typed in the sheet, a kettlebell's included (it snapped to .5 while the row typed it), is
  logged exactly as it reads, so an exact 101.3 is logged as 101.3, not 101.5; a correction seeds the logged number to
  the cent, never a display rounding (the quarter once re-saved 13.37 as 13.25); reps are integers
  (`lib/numbers.ts` holds the parsing, which accepts a comma). The sheet
  (`WeightCalculatorSheet`) opens in the mode of `exercises.equipment`; a machine offers plates
  or stack until the lifter chooses once (the card asks; `/training/exercise/[id]` can change it)
  and the choice IS the kind of the saved `exercise_settings.load` (`machineLoadKind`: a
  `barbell` detail whose bar is the sled = plates per side, the same with `sides: 1` = one post
  that takes every plate once, a `machine` detail = stack; `LoadDetail.sides` is additive wire
  format, absent = 2). The card asks in two steps (`MachineLoadChooser`: plates or stack, then per side or one
  post). Inputs stop at `MAX_INPUT` per mode (250 kg a side, 100 kg a dumbbell,
  500 kg a total) and **the load under the row is WORDS** (`loadSummary` → `LoadSummaryLine`;
  owner's report, 2026-12-01: "BASE 0 KG ⌄ · 180 kg per side · 2×(20 + 2.5)" read as nothing),
  the plate calculators' convention (Strong, Hevy, MacroFactor, StrongLifts: the weight is the
  bar's total, the plates are listed per side): the kit, then one side's plates off the draft's
  own picture — "Bar · 20 kg ▾" over "Each side: 20 × 2 + 2.5 kg" (`sidePlatesText`, the
  preview sheet's words; summed, never comma-listed, since a decimal comma made "20, 2,5" read
  as three plates), "On the post: …" on one post, "Exact weight, no plates make it" when none
  do. The kit is a labelled control where it can change — a bar opens the sheet, any machine
  ("Sled · 40 kg", "One post", "Pin stack") re-asks how it is loaded (`OptionSheet`, the
  first-time chooser's seeds), a cable's stack opens the sheet — a chip with a chevron in a
  44 dp frame; elsewhere a plain label ("Each dumbbell", "One dumbbell", "Added weight", "Band
  weight"). Its line is always the check's 44 dp, the plates line under it ONE line that
  scrolls sideways — plate swatches were tried and removed. `load` is written
  by the sheet's Apply and by that chooser only — never a slot field, never propagates — and
  `reconcileLoad` still drops a detail that no longer adds up to the row. **Plates, pins and
  rack dumbbells are PICKED in the row, and the sheet also takes an EXACT weight** (owner's
  calls: picked 2026-11-02, dumbbells and every stack 2026-11-17; the exact field 2026-11-29, "in
  some cases it's better to enter the exact weight"): on a per-side row, any stack (a cable, a
  machine marked stack — one not described yet opens the sheet on its base and plate) and a
  dumbbell, the sheet picks — and the typed modes open it too (below), so no calculator button
  is left anywhere in the row. In those modes the sheet puts "Exact weight"
  above the picks (`ExactWeightField`; per dumbbell for dumbbells; label and hint, never
  focused on open where it picks — picking stays the fast path; capped like the mode's input,
  `exactCap`). The
  last one touched wins and the other clears; a number makes Apply log it once, to the cent
  (`exactLoad`): a dumbbell keeps `{ perHandKg, hands }` and is NOT added to the rack ("Add a
  dumbbell" keeps one there, and each hint says which it does), a stack total on a pin keeps the
  pin and any other logs as a plain total, plates stay only when the rack builds the total on the
  base; the bar, the sled or a described stack is still remembered. ± still step (a side through
  `deriveLoad`; a stack along its pins through `stepAlong`, as far as the ± step reaches without
  passing it and at least one pin; a dumbbell ONE dumbbell along the rack through `nextRung`,
  whatever the step — an odd one the gym added is a stop: "nearest the target" hopped from the 10
  over the lifter's 12; from an exact one off the rack, the next rung above or below).
  **Kettlebells and plain numbers (body weight's added load, a band, a kit nobody named) are
  TYPED — in the sheet** (`typedMode`, every mode `exactMode` leaves out; owner's call,
  2026-12-01: "disks or free input" in one place): its "Exact weight" IS the number, the sheet's
  first field, focused a beat after the sheet opens (`autoFocus` fires before Android shows a
  Modal) with its text selected so typing replaces it, and the keyboard's "done" applies — the
  one exception to "never focused on open", since the row raises no keyboard for the weight. Under
  it a plain number offers the plates, counted once (`loosePlates`: a belt's, a vest's; never a
  band's rating): typing shows the plates that make it (`platesOfTyped`, greedy like a side, none
  when nothing makes it), a plate tap writes their sum into the field (`typedFromPlates`; from a
  number no plates make, it starts over), the last one off empties it. A kettlebell keeps the
  rack's grid under it, and a pick writes into the field. Apply hands the row machine text
  (`machineText`), never the lifter's decimal comma. The sheet's title and readout name the
  number ("Added weight", "Band weight"). Stacks and
  racks are a `Ladder` (`ladder.ts`): a start, a step, and `jumps` where the step changes ("from
  50, every 10") — a stack's live on its detail (`jumps`, additive: an older build reads one
  increment throughout), the dumbbell rack is a DEVICE setting per unit (`dumbbellRack`, edited
  in the sheet, `DEFAULT_DUMBBELL_RACK` up to 100 kg / 220 lb), plus the odd dumbbells the ladder
  misses (`DumbbellRack.extras`: "a 12 lb on a rack that goes up by 5"), added and removed at
  once from the sheet's "Add a dumbbell" while Apply writes only the ladder, an older build reading
  the ladder alone; `rackWeights` is THE list the grid, `rungOf` and the row's ± read. The pickers'
  grid (`LoadGrid`) is 5 fixed columns and lays EVERY load out (owner's call, 2026-12-10: "Show
  more" was one more tap before the pick; it replaced the folded window of 2026-11-24 and the
  session's memory of which grids were open). **The sheet is laid out for the fewest taps**
  (owner's call, 2026-12-10: open, pick, ✓): Cancel is its header's X and Apply its ✓ — in the
  THUMB corner, a round lime disc over the bottom-right of the body, never in the header
  (owner's request, 2026-12-21: built one-handed between sets; `applyAt="thumb"`,
  `src/components/AGENTS.md`) — (Apply named "Save machine" for a described stack with no pin),
  the title the header's; under the
  header, never scrolled away, the mode chooser where the kit leaves one open (with its
  `load.sheetHint`, the only place that hint shows), the total the set will log and the exact
  weight (or a typed mode's number); then the sheet's own scroll to its bottom edge (`SheetForm`,
  with its fades) holds the picks — the bar's picture and its plates, the pins, the rack's
  dumbbells, a typed number's loose plates — and UNDER them the base they go on, which changes
  least: the bar chips, a plate-loaded machine's sled and per side / one post, a stack's base,
  plate and step changes, the rack's "Edit rack" and "Add a dumbbell". A stack not described
  yet shows the pins' hint with its fields right under it. With changes, the X asks before it
  discards them (the sheet's `dirty`); the odd dumbbells it added are kept either way.
  **The pick tapped again clears it** (owner's call, 2026-12-01: "tapping it again unselects it
  and leaves it empty"): a pin or a rack dumbbell is let go (`onSelect(null)`), the picked pill's
  screen-reader hint says a second tap clears it (`load.clearPickHint`), and the sheet is left
  empty under its existing rules — Apply waits for a dumbbell (or an exact weight), a described
  stack with no pin saves the machine and leaves the row ("Save machine", below). What must stay
  chosen stays: the bar (with "No bar" as its own chip), the mode, per side / one post. **The
  plates are one row of round tokens, each as wide as its number** (`PlateBadgeRow`; owner's
  calls, 2026-12-01: "keep only the −", then the fixed 100 dp badges were "too big compared to
  the number size" — the plate-calculator convention instead): a tap on the number loads one
  (the token hugs it, 44 dp at least either way); a loaded token turns brand with its count in a
  bubble on its corner (drawn over it, out of the layout, from the first plate: state is never
  the fill alone) and a − UNDER it — never a +, the number adds. The −'s place under every token
  is kept empty and inert until a plate goes on, so nothing resizes and the − never lands where
  the thumb was adding; it reaches 44 dp through its `hitSlop` (`MINUS_HIT_SLOP`, clear of the
  token above), the add speaks the count as its value, and the unit is said once, in the section
  label.
  Choosing "stack" saves the seed at
  once, and the sheet's Apply saves a described stack with no pin picked yet ("Save machine"):
  the plate weight typed on the first open used to be lost with it. A logged weight (the set rows, "Last
  training") opens `LoadPreviewSheet`, the read-only picture of that set (plates on the bar, the
  pin, the dumbbells; a bar set without a detail is drawn on the default bar and says so) with
  the other unit as one line under the total — the in-place unit flip is gone. **A dumbbell row's
  number is ONE dumbbell and the count is never asked** (owner's call, 2026-11-24): it is the
  exercise's, computed once on the card (`exerciseHands`: one for a lift that holds ONE dumbbell in
  both hands — seated French press, goblet squat, pullover —, for a kettlebell (one bell), and for a
  unilateral lift except those done with a pair (`PAIR_PER_SIDE`: the split squats, the lunges,
  the step-up and the single-leg RDL load the working leg with both); else a pair) and passed down as `hands`, stamped by
  `reconcileLoad` on every write and by `seedRow` on every prefill, whatever a draft or an older
  set carried; `LoadDetail.hands` stays wire format and volume still counts a pair twice. The row
  says "per side" only where the number IS one side's (not a split squat's pair).
  The sheet reads "Weight per dumbbell" and "Each dumbbell", never a doubled total; the info chip
  of a unilateral exercise says "Unilateral", the glossary's word (and "Per hand" is defined there
  too; the table stays alphabetical, `docs.test.ts`).
  Prefill is keyed by the exercise on the card, and a variant swap clears the slot's draft
  details and per-side text (`clearDraftLoads`).
- **A saved stack's pins are walked in kg** and converted pin by pin (`stackPins`); the sheet
  keeps the saved kg stack while its fields are untouched (`untouchedStack`). Walking the other
  unit's ROUNDED fields drifted off the real totals and past the plate change (a kg stack in a lb
  gym lost its pin from about pin 8 on).

## Prefill, records, the suggestion and effort

- **Prefill: set 1 from the previous session, every later set from the set just logged.**
  Set 1 opens on set 1 of the previous completed session of that exercise, the lifter's own
  (`previousSessionSets`, owner-scoped: sync can hold another account's rows; so are the set
  suggestion's own reads), ranked by where it sat: the same split in the current phase, then any
  split of the phase, then anywhere — so the first week of a phase reads the phase before it. A
  single-phase plan, or a session whose split is gone, reads anywhere. The same split is the
  split itself or a TWIN holding exactly the same exercises (the pairing
  `reorderSplitFromNowOn` uses): Foundations' phase 1 is one session on three days and phase 3's
  "Side A (2nd)" repeats Side A, so an exact-row rule would read Session 2 a week back, past
  Monday's identical Session 1. A phase is a routine, except where a preset builds one out of
  several (`RoutineSeed.phase`, read back by `presetPhaseOrders`; `phaseRoutineIds` is the ONE
  reader, for this, for swaps beyond today and for a reorder kept from now on): Foundations' phase 3 is a
  routine per week, and a copy finds its phase by the `program_id` + `order_index` it keeps from
  its template — its ids are random — on orders 3 and up in all three layouts phase 3 has
  shipped (`r3`, `r3a`/`r3b`, `r3w1`…`r3w4`). Warm-ups are filtered BEFORE indexing because
  `set_number` counts them. The card shows that session as "Last training", naming its phase when
  it is another one of this enrollment ("Last training · Phase 1", `routineDisplayName`) and saying
  only "previous plan" when it comes from another enrollment (`otherProgram` — another program,
  or an earlier run of this one, whose "Phase 3" read as this plan's), and the notification's
  next set reads the same source. Set 2 onwards
  opens on the set just logged HERE — weight, reps and plates — because the current session is
  the source of truth once it has a number; the plan's reps win only on a pyramid step
  (`nextSetPrefill`, `prevPlanReps`). A seeded per-side row is written FROM the inherited plates
  (`seedFromPlates`: side = the plates, total = base + sides × side, on the row's base) — seeding
  from the stored total went wrong twice, because the seed rounds to the unit's step and a 44.09
  lb base (the 20 kg bar read in lb) or a one-post 21.25 kg no longer matched the detail, so the
  side showed 44.955 and the plates were re-split. For the same reason a lb gym's default bar is
  45 lb (`defaultBarKg(unit)`, `LB_BARS`), a value converted from the other unit displays at the
  quarter in kg and the half in lb (`weightText`) and every field writes two decimals. A value
  that is a clean two-decimal number in the display unit is the one typed there and reads exactly
  as typed (an exact 13.37 kg off the sheet showed 13.25 and seeded the next set with it). The
  whole seed is ONE pure function, `seedRow` (`row-seed.ts`, tested; the draft it writes is
  machine text, `weightDraft`): the picture always travels with the number, and a source without
  one (a set logged before plates) gets one derived for the row's mode. **Prefill is a device
  setting** (`training.setPrefill`, Profile → Workout, read through `useSetPrefill`): absent =
  automatic (`prefillEnabled`: OFF on a beginner preset — `isBeginnerPreset`: `metri-foundations`
  and, owner's call 2026-12-01, `metri-home-3`/`-4` — so a beginner fills every set by hand; ON
  elsewhere), else the lifter's own on/off. Off, the live row opens empty, "Last training" stays
  the reference and the notification's next set names no weight; a correction and a deleted set's
  carry-over are the lifter's numbers and unaffected. No up/down comparison sits by the inputs
  (removed 2026-11-21, owner's call: it read a lighter set as worse, which a technique or deload
  set is not; the exercise trend card's weekly arrows went with it). A past set always carries its
  effort beside weight × reps through ONE helper pair in `labels.ts`: `effortMark` (`@2` on a
  "Last training" chip, the flame for a set to failure) and `effortWords` ("× 8 @ RIR 2" /
  "@ Failure" on a logged row and in the preview headline, the plan target's `@`), both taking
  the session's effort mode (below) — simple reads "@ Hard" through `effortBand`, and
  `effortPhrase` (`session-a11y.ts`) speaks the same word. Failure wins over the `rir: 0` stored
  with it, and `rir: 5` is the effort sheet's open end, shown `5+`.
- **Records, progress and suggestions read ONE estimate** (`features/training/strength.ts`):
  `S = weight × (1 + (reps + reps in reserve)/30)`, a single to failure being the weight;
  failure is 0 in reserve, "5+" a lower bound, an unrated set as if to failure (it can only read
  low). Nothing else computes an e1RM; its constants (evidence in the module header) are tuned
  there. **A record needs something new on the bar** (`records.ts`): the heaviest weight ever,
  or more reps at a weight than ever at it or heavier with the reserve-adjusted reps at it not
  falling; it reads "best estimated max" when it is also the strongest set ever by estimate —
  its own estimate claimable (≤ 12 reps to failure, ≤ 3 in reserve) and above every earlier
  set's trend reading, the unclaimable ones too (compared with claimable sets only, 60 × 11
  with 1 left "beat" nothing after 60 × 10 with 3 left). A rating alone is never a record, an
  exercise's first two sessions are its baseline (the summary says so and links the guide),
  body weight and bands (`isLoadless`) record the added weight and reps but never an estimate,
  there are no volume records, and the star is computed on read (`ratedSessionsOf`, the
  owner's completed sessions by start then id) — the same one, with its reason in words
  (`recordReason`), on the summary, the share card and the exercise page. **Progress**
  (`progress.ts`: the top exercise, most improved) is the session's best estimate against the
  MEDIAN of the comparable sessions of the 8 weeks before (≥ 3, reaching back ≥ 21 days; ±3
  reps to failure, ±2 in reserve, rated with rated). Under 3 % is normal variation and is never
  called progress or regress; "vs last time" shows an estimate change only between sets that
  compare (`comparableGain`).
- **The suggestion is a hint, never a fill** (`set-suggestion.ts`; the whole algorithm, with
  worked numbers, in `docs/set-suggestion.md`): one line on the live row
  ("≈ 62.5 kg × 8 @ RIR 2 · from set 1 today") and a Use button that fills weight and reps,
  never the effort. **It shows only on a CUSTOM program whose switch is on** (owner's call,
  2026-12-01: on the built-in plans it read lighter than the lifter's last session, and their
  sheets progress by reps and effort, the lifter's call): never on a preset
  (`isPresetProgram`, every `PROGRAM_SEEDS` id) nor in a session with no program
  (`suggestionOffered` / `suggestionEnabled`). The switch sits on the program screen beside the
  effort mode, OFF by default, a DEVICE setting per template id (`training.setSuggestion`, a
  JSON list, read through `useSuggestionSetting`); the workout screen reads it live, like the
  effort mode. Off, no row carries the line (the row keeps one height from set to set), the
  history is never read, and the week objective drops its direction words. Set 1 from the 3 most recent comparable sessions of the last 16 weeks
  (`suggestionHistory`, normalised for the sets before it, their rests and the work already
  done on the same muscle groups, `priorSharedSets`); set 2 on from the set just logged,
  keeping its weight while it is on target; the same-weight cue (`isSameWeightCue`, "Mismo
  peso") keeps set 1's. Rounded DOWN (1 % tolerance) to what the gym holds
  (`load-rounding.ts`: the bar plus 1.25 kg / 2.5 lb a side, the rack, the pins), more reps
  when the next step is too big; no effort to solve from is double progression, body weight
  works in reps, a %1RM row reads the max, another machine kind's history is dropped. It never
  feeds prefill, a draft or the notification by itself, and the prefill setting neither shows
  nor hides it (Use is a deliberate act, not prefill).
- **The week objective** (`week-objective.ts`) is one neutral line under "Last training" when a
  slot's prescription differs from last week's (`previousWeekPlan`; week 1 of a phase: the
  previous phase's last week, same exercise and occurrence — Foundations' weekly phase-3
  routines read each other as last week): "This week RIR 2-3 (last week RIR 3-4): add a little
  weight". It compares the PLAN only, from the first row; the direction words (1 % and 4 %
  bands) show only while the suggestion is on (a custom program's switch, above) and the set-1
  suggestion moves the same way — on a built-in program the line names the change alone. No
  arrows, no colour, no percentage.
- **Effort logging is per ENROLLMENT** (`user_programs.effort_mode`, synced, NULL = the
  program's default), because a preset template is not editable and the lifter must be able to
  change it on Foundations too. ONE resolver, `effortModeFor(templateId, stored)`
  (`effort-mode.ts`): the stored pick, else `PRESET_EFFORT_MODE` beside the presets
  (`metri-foundations` → `simple`: it sends a beginner to failure and teaches the terms; so do
  the beginner home plans `metri-home-3` and `-4` (owner's call, 2026-12-01: every working set
  to failure, no RIR to judge); `metri-progression` and `metri-home-5` → `rir`), else `rir`; a value this build does not know reads as unset, and
  a session with no enrollment is `rir`. `rir` is the professional sheet (failure, 1–4, 5+);
  The open end is spelled once (`RIR_OPEN_END`, `rirText`) for the sheet, the row, the past-set
  mark and the screen reader, and the display helpers take the mode as a REQUIRED argument (a
  default showed RIR in a simple session). The session reads the template id from the enrollment
  (`enrollment.programId`) for both this and prefill. `simple` offers four bands — failure, hard (1–2 left), moderate (3–4), easy (5+) — stored on
  the SAME `rir` / `is_failure` columns (`BAND_EFFORT`: 0 + flag, 1, 3, 5; no set column, so
  e1RM, fatigue and history read every set alike), and every effort IN the session reads as its
  band (`effortBand`: ≤ 2 hard, 3–4 moderate, ≥ 5 easy — one mapping, so a set logged on the
  professional scale reads too); the day sheet and history keep the numbers. `free` never
  requires one (`effortRequired`) and adds "No effort" to the professional sheet
  (`EffortSheet`); picked, it stays in the row's draft as `NO_EFFORT` (`isNoEffort`) — stored
  exactly like no pick, but the chip shows ⊘ ("none, by choice") instead of the dash, and it
  never counts as the reading a prescription asks for once the mode changes. The docked bar's
  `EffortChip` is ONE width in every mode and language (`EFFORT_CHIP_WIDTH`), so the ± pairs
  never move: a tiny legend (RIR; EFFORT/ESFUERZO in simple, shrinking to fit) over the value —
  the number (1–4, 5+), the flame alone for failure, simple's bars (easy one, moderate two, hard
  three), a dash while nothing is picked — and its label speaks the phrase (`effortChipLabel`).
  Sized by its words ("Moderada", "Al fallo") it squeezed the ± buttons on every pick (owner's
  report). Edited on the program screen while the program is enrolled (a
  `ChoiceCarousel`, saved on the pick through `setEffortMode`, owner-scoped, `updatedAt`
  stamped); the workout screen reads it LIVE from the log's `user_program_id`, so a change
  reaches a session already open. Export/import carry the column as-is (no version bump). An
  RPE or %1RM week reaches the session as the snapshot's `rpe` / `percent1Rm` (additive JSON,
  `expandPrescription`): shown in the target, read by the suggestion; effort is still required
  only where the plan names RIR or failure.

## Effort anomalies

- **Effort reports that do not add up are a pattern, said gently, never a verdict** (owner's
  request, 2026-12-21). ONE pure engine, `effort-anomalies.ts` (vitest; its thresholds named,
  each with its reason, in the module header): per exercise, across sessions, each session read
  through its TOP working set (heaviest, then most reps, then the first logged), rated sets only
  (an unrated set reads as failure, `rateSet`, which would invent every pattern), a pair
  compared only within `MAX_GAP_DAYS` (21) and `COMPARABLE_N` reps. Four kinds:
  `underestimated` — the owner's core case: more load at as many reps (or more reps at the same
  load) and the reserve NOT down, twice in a row (three sessions), so the earlier RIR was likely
  called low and the lifter can likely add weight faster; a pair starting at failure (a
  measurement) or "5+" (a lower bound) never counts. `harder` — at the same load or less, fewer
  reps AND less in reserve, the estimate down past `NORMAL_VARIATION`, twice in a row (fatigue,
  recovery). `tooLight` — every working set 4+ in reserve for 3 sessions spanning ≥ 10 days (a
  deload week never reads). `alwaysFailure` — every working set to failure for 4 sessions over
  ≥ 21 days, never on a plan that asks for it (`failureByDesign`: `isBeginnerPreset`, owner's
  call 2026-12-01). Severity (`low`/`medium`, a longer run) orders and words the finding, never
  colours it. The words are written at render (`effort-anomaly-copy.ts`: what was logged, in the
  session's effort mode through `effortWords`, what it may mean, what to do).
- **Where it shows**: in the session, ONE gentle line under the exercise's sets
  (`liveEffortNote`: today's sets against the same sets of "Last training"; a single set that
  did more at no less reserve is enough there — it says "may" — and "harder" needs two sets),
  the sky info glyph and the words, no box; it is announced once, appended to the logged set's
  own announcement, only when it appears or changes kind (no toast, no per-set repeat). On the
  summary, an "Effort check" section after "vs last time" with the patterns this session closes
  (`sessionAnomalies`, owner-scoped, 16 weeks back, the same whenever it is read). On Metrics,
  under the exercise trends, the patterns still standing (`currentAnomalies`: a run reaching the
  exercise's newest session, within 28 days), from the rows the trends already read. In
  Highlights, the period's (`src/features/highlights/AGENTS.md`). Outside a session the mode and
  `failureByDesign` come from the running enrollment (`useActiveEffort`).

## The session screen

- **The session has ONE view** (the page is `ExerciseCard`, `features/training/components/ExerciseCard.tsx`;
  `app/training/workout/[id].tsx` holds only the screen — the chip strip, paging and order guards,
  the docked unit (`RestTimer`, `SessionControlBar` with its effort pick `EffortChip`), the
  effort sheet, finish/abandon and the notification face): one exercise per page, `SessionChipStrip` as the navigation
  (its own component — `ChipRow` no longer carries session states), the strip scrolls (its
  edges fade where chips sit off screen) and a tap opens an exercise; no arrows flank it. A chip's FILL is its state (`slotState`, `session-order.ts`): brand = every set
  logged, amber = partly (a set logged and some left or skipped), red = missed (nothing logged,
  the exercise or all its sets skipped), gray = not begun; FOCUS is a dotted border around the chip, never a fill — a selected chip used to read as done. Missed exercises sit at the end behind a divider
  (`sessionOrder`, display only: the snapshot keeps their place, so a restore puts them back;
  every reorder writes through `mergeOrder`). Chips show the exercise's SHORT name
  (`exerciseShortName`: `EXERCISE_SHORT_NAMES`, both languages, under `SHORT_NAME_MAX`; a custom
  exercise gets `abbreviateName`); a tap on another chip only focuses it (the screen pages there) and
  keeps the short name; a tap on the chip already in view spells it out in full and the next
  shortens it again; focus moving on (a tap, or a finish card's "Next exercise") shortens it, derived
  in render from `focused`, never an effect; screen readers always hear the full name. The page is tracked by slot id, not index. An exercise left half done is settled first: a set on another one asks to go back or mark its open sets missed (`pendingElsewhere`). A first set on an exercise while an EARLIER one has not begun asks to move it up to be next (`chronologyMove`): the session records the order it was trained in. **Nothing pages on by itself** (owner's call, 2026-12-03: it used to leave an exercise the moment its last set was logged): once a plan is settled with a set logged (`isExerciseDone`, `exercise-done.ts` — a skip that settles it too; an exercise skipped outright, or with every set skipped, still moves on), the page closes on its finish card (`ExerciseDoneCard`), a CARD MOMENT (owner's call, 2026-12-10: a collectible card, its design our own — no game's card art or layout copied). Its FRONT says only that the exercise is done — a lime seal in the top-right corner and "Exercise complete" in the accent at the foot — with the exercise's name and its art: the MIDDLE pose of its frames (`exerciseStill`, the session's still above shows the first), else a figure of the muscles it trains (`doneArt`, `done-card-art.ts`: the prime movers in the brand, the helpers at half, `exerciseMuscleFill`; the side showing more of the work, `figureSide`; the lifter's figure through the screen's `sex`). Under them a split: the corner above a diagonal tinted, the line running from the bottom-left corner (the turn-over mark) to the top-right one (the seal), drawn by a stretched SVG view box so nothing is measured. A tap turns it over to the BACK: the sets as a meter (done, skipped, extra) filling as the back lands, sets vs planned, the top set, the volume (reps on body weight), the record the summary will name (`sessionRecord` against `ratedSessionsOf`, read once the card shows), the change against "Last training" in neutral numbers (`comparableGain` for the estimate) and "Up next"; a tap there, or its turn-over glyph, turns it back. The turn is ONE shared value driven from an effect (a Y rotation with perspective and a slight lift, 460 ms in-out, timing only, `ReduceMotion.System`, so reduced motion cuts): each face is drawn only on its own half of the turn, so the swap happens edge-on and nothing relies on Android hiding a back face; at rest (0 or 1) the face up sits flat and whole. Both faces share ONE box — a row of two full-width faces, the back pulled over the front by a −100 % margin — so the box is as tall as the taller face and turning it never moves the page; the face down takes no touch and is hidden from screen readers. A screen reader hears the front as one button whose name carries every number on the back, so nothing needs turning to be read. "Add a set" and "Next exercise" sit UNDER the card on either face, never behind the turn: "Add a set" opens an extra row (the card gives way to it and comes back, front up, once it is logged or dropped) and "Next exercise", lime with its arrow, pages to `sessionNext` — absent when nothing else is open. The rest timer runs on in the dock meanwhile; the session's last set still finishes at once. It enters only when the plan settled in view (a rise, the seal, the split drawn in — `entering` animations, timing only, `ReduceMotion.System`, so at rest it is drawn whole), scrolls itself into view, and the set's announcement says "Exercise complete" in the same breath; a page opened on an exercise already done draws it still. An extra set (effort required unless the mode is `free`, its row spent on logging) or an exercise added today stays on the page too. A set whose prescription measures effort and has none yet opens the effort sheet — in the session's mode — from the check, and the pick logs it (`readWithEffort`; never in `free`, where `effortRequired` is false) — the check used to refuse with a toast. A small pencil marks an
  exercise with a personal note; the page's pencil (with a "+" until there is a note)
  opens the editor. **The page is no card and has no title** (owner's call, 2026-12-03): it sits
  straight in the screen's gutter (`SCREEN_GUTTER` bleeds), so the sets get the width the card's
  border and padding took, and the chip strip is the one place the exercise is named — the page
  keeps its name as a header for screen readers only. Its glyphs (note, swap, skip, the guide)
  sit centred in one row under the still. The phantom "+ Add" chip after the exercises in play adds any library
  exercise not already in the session (`addSessionExercise`) with ONE set, more through its finish card's "Add a set": today only (a snapshot slot with its own id and `PlannedSlot.added`, additive JSON) or kept in the split (`addSlot` first).
  **Reorder is a drag on a chip** (owner's call, 2026-12-03: the hold → arrows → "tap to place"
  flow read as guesswork about left and right, and its caption sat off). The strip is a
  horizontal `ReorderableList`: a hold lifts a chip still in play (lime border), it follows the
  finger, the others slide aside, a dashed phantom chip (`ReorderSlot`) holds the place it will
  land, the strip scrolls itself from a zone at each end — 30 % of the strip, and faster the
  deeper the finger sits in it, ×1 at its inner border to ×5 near the edge (`autoscrollSpeed`,
  `components/ui/autoscroll-speed.ts`, through our patch of the library; owner's report,
  2026-12-10: it crawled, from a zone too narrow to reach) — a chip lifts after a 250 ms hold
  (`CHIP_HOLD_MS`, half Pressable's default: the drag was slow to start; a tap is shorter and a
  sideways swipe still scrolls, since a press that moves is cancelled first), and the drop
  writes `reorderSnapshot` at once —
  the strip shows the dropped order until the live query catches up (`shownOrder`,
  `components/ui/reorder-math.ts`), and it never re-centres on the focused chip because of a
  drop. It slides to the chip in view a frame at a time on the UI thread (`useScrollGlide`,
  shared with `ScrollRow`), never the list's animated scroll: Android reads that as momentum,
  and a chip tapped mid-slide only stopped the strip (2026-12-10, the jump row's bug). **A flick carries on** (owner's
  request, 2026-12-21: a fast flick toward the last exercise stopped dead once the finger let go
  or left the strip). The strip is a FlatList under the library's `GestureDetector` —
  `Simultaneous(Native, Pan)`, the Pan (activating on any 10 dp move, not only a lifted chip's)
  is what drives a drag — inside the session's vertical scroller; the scrolling itself was the
  native view's, and Android starts a fling only from the scroller's OWN finger-up
  (`HorizontalScrollView.onTouchEvent`), which the gesture handler's root takes over once a
  non-native handler activates (it cancels the view's touch and re-feeds it) and the page's
  scroller can cut when the finger drifts off the strip — not reproduced on a device, so the
  strip no longer counts on it. It owns its momentum instead: the drag's speed comes from its
  own scroll samples (`trackStep`), and the end of the drag (`onEndDrag`) glides on through
  `useScrollGlide`'s `flingTo` (`fling-glide.ts`: `releaseGlide` — the platform's reported
  speed, the drag's own direction since Android and iOS sign it apart; `speed × 0.3 s`, an
  ease-out cubic that leaves at the finger's speed, clamped to the strip's ends so it settles
  AT one and never bounces; below 300 dp/s a drag ends where the finger left it). Its first
  frame's instant scroll aborts any native fling, so the two never run together; a finger on the
  strip takes it back (`onScrollBeginDrag`); under reduced motion it lands at once. A fast
  flick carries ~900 dp: a dozen chips in one or two. The drag of a lifted chip is untouched
  (the list's scroll is off then, so no drag ends). Haptics: lift, each new place, drop (`reorder-haptics.ts`). A screen reader moves a chip
  one place through its "Move earlier" / "Move later" actions, which say where it landed. Every
  drop or move asks once whether the order is today's or from now on (`reorderSplitFromNowOn`: the
  enrolled day AND every split of the phase holding EXACTLY the same exercises — a full body
  A/B/C repeats one list — paired by exercise + occurrence; partial overlaps keep theirs; the
  phase is `phaseRoutineIds`'s, so a reorder in Foundations' week-1 routine reaches weeks 2–4,
  where it used to stop at the week and come back the next Monday); the
  modal with the drag list is gone. The screen reopens on the page the lifter left
  (`writeFocusSlot`/`readFocusSlot` in the drafts store; a notification's `?slot=` wins).
  `settings.workoutLayout` is retired — never reuse the id. **The ± and effort controls are ONE
  docked bar** (owner's call, 2026-12-01: inside the card they scrolled away, and a correction's
  ± read as the live row's): `SessionControlBar`, at the bottom of the workout screen outside the
  scroll, solid ink-900 under a hairline like the tab bar, above the bottom safe area — ONE row at
  the 44 dp floor (± reps, ± weight, `EffortChip` — under the row's fields, in their order) and nothing over it: the row in the card names
  its set, so the caption that repeated it ("SET 3", "SET 1 · EDITING") went (owner's call,
  2026-12-01). Each pair writes its PRESET small between − and + over a legend saying what it
  moves (the unit, REPS), in a middle as wide as the widest value on offer, so the buttons never
  resize as the preset changes. **Every − / + in the dock is one pattern** (`step-presets.ts`,
  owner's call, 2026-12-01): a tap moves by the preset; a HOLD lays a strip of values
  (`StepStrip`: a close, then one scrolling line, the preset tinted and dotted) in the controls'
  place at their height, where a TAP applies a value ONCE and leaves the preset alone and a HOLD
  keeps it as the preset — a device setting (`settings.weightStep`, `repsStep`;
  `useStepPreset` stores it and announces it). A screen reader cannot hold, so each − / + carries
  the same choices as named actions (`stepActions`: every other value once, then each as the
  preset). On the bar the strip spans the whole row (squeezed into one pair it showed two values
  and had no room for its close) and belongs to the row it opened on: focus moving to another
  set folds it away. The card in view owns the row: it
  publishes what the bar shows (`onFocusRow`: set number, correction or not, effort, whether the
  prescription wants one — primitives, from a layout effect keyed on them, so a keystroke never
  re-renders the screen) and hands over its handlers (`controlsRef`, `useImperativeHandle`, fresh
  every render); one card is mounted at a time and paging clears the row before the next card
  publishes. No row to drive (a skipped exercise, nothing left open), no bar. The rest timer
  (`RestTimer`) sits ON it while a rest runs, as one unit: its progress line (what is left,
  `restLeft`) is the unit's top edge, then one line of three zones (owner's calls, 2026-12-02
  and 2026-12-03): ONE ± on the left (owner's call, 2026-12-10: the "−" / "+" pair, each on a
  rest preset with a hold for a strip of shifts, went, and `settings.restStep` is retired), the
  countdown CENTRED on the bar — the two side zones are equal `flex-1` and the clock takes its
  own width (capped at 36 %), so it keeps the middle whatever they hold and nothing moves as it
  ticks — and Skip on the right as a glyph
  (`SkipNextIcon`, never the set's skip glyph; "Skip rest" to a screen
  reader). Once the rest is over, the countdown's zone says so in words, "Rest over" over an
  alarm glyph and the overrun counting up ("+0:12", as the notification counts it), and Ready,
  filled, takes Skip's place. The ± opens ONE sheet (`RestAdjustSheet`, `rest-adjust.ts`)
  holding every change: quick shifts (−30 s, −15 s, +15 s, +30 s, +1 min), "Set rest to"
  presets (1:00, 1:30, 2:00, 3:00, 5:00, never past `MAX_REST_SECONDS`) and a custom time,
  typed (minutes, seconds) or stepped along the quarter minutes, from 0:05 to the cap — out of
  bounds it says so and waits, never clamped. A shift or a preset applies with ONE tap and the
  sheet goes, so the clock shows the new time at once; the custom time takes its "Use 2:15".
  One choice per opening (the sheet stays pressable through its fall). "Set rest to" makes the
  countdown READ that time (`shiftToReach`, through `extendRest`: the rest keeps its start, one
  already over restarts from now). Once over, the shortening shifts are disabled (they could
  only end it, which Ready says). A screen reader gets the shifts and presets as the ±'s
  actions (`restActions`), and every change is announced with the time it leaves ("Rest: 2:00
  left", or "Rest ended" when a shift takes it past zero). The timer also announces "Rest over"
  once per rest. The notification's "+30 s" / "+1 min" are unchanged. Under it the bar, and
  nothing else: a session finishes from the header's check (owner's call, 2026-12-01: the dock's
  Finish bar, shown only once a reopened session had every set settled, repeated it). The unit
  rides the keyboard in the screen's padding and is measured as one, so a focused field clears
  it (`bottomOffset`) and the scroll ends at its top. The active row is four lines (three with the suggestion off): ONE uppercase
  mono header ("SET 1 | 12 REPS @ FAILURE") that scrolls sideways, never wraps or clips (the
  logged, skipped and pending rows' text is one scrolling line too: wrapped, a Spanish
  "AL FALLO" grew the row and shoved the list), the suggestion line (`SetSuggestionLine`,
  while the program's suggestion is on present on every live row — a value with Use, or how to
  start, one scrolling line — and on none while it is off, so the row keeps its height from set
  to set; never on a correction), two full-width
  number fields with no placeholder (the header names the target), the unit or REPS in its own
  box — REPS on the left and the load on its right (owner's request, 2026-12-21: the count is
  what is typed after every set, the load mostly carries over; the read-only lines keep
  "80 kg × 6", the notation, and the spoken sentences keep their order) — the weight opens the
  load sheet, never a keyboard — then the load summary and the check.
  **The header's top-right corner holds every way out of the set, as 44 dp glyphs** (owner's
  call, 2026-12-01: the labelled "Skip set" between the data and the check cluttered the line the
  thumb works on): Skip on the live row, named with its set ("Skip set 2"), the trash and the X
  on a correction, the X on an extra row; their margins give back what they take beyond the
  header's text line, so the fields never move. The bottom line is the load summary (`LoadSummaryLine`,
  above: the kit, one side's plates) on the left and the check on the right, 44 × 44 — no
  smaller, no larger — top-aligned so it sits at the same height in every mode, whatever the
  summary holds. The cue strip
  above the sets is one scrolling line too — the per-side hint rides as a chip, never a line
  under it.
  A base prefix and an arrow beside the number clipped "132.5" on a phone, and a truncated
  header hid the target.
- **The split's name is one line that scrolls** (owner's call, 2026-12-03: a long name wrapped
  and grew the bar over the work area): the session's `TopBar` passes `titleScroll`
  (`src/components/AGENTS.md`), the week and the RM test staying its subtitle.
- **Away from the session, a bar leads back to it** (owner's request, 2026-12-03: "an active
  indicator bar … that we can tap to continue, and that shows the timer at every moment").
  `ActiveSessionBar` (`components/`; its rules pure in `active-session-bar.ts`) draws on every
  screen but the session's own and its summary (`showsSessionBar`, by the screen's OWN route —
  `useRoute`, never the focused one, so a screen uncovered by a back never re-lays out): on a
  nested screen right under its `TopBar` inside `TopBarFrame`; on a tab, fixed above the scroll
  content (`ActiveSessionTabFrame`, which then pads the status bar in the tab `Screen`'s place
  and holds the toast anchor at the bar's height while in focus). One line, a 44 dp target that
  pushes `/training/workout/[id]` (singular per workout, so from a screen stacked over the
  session the push brings that same screen back): a lime dot, the split's name (the record's
  `day`, frozen as the session screen writes it; an older record has none) before the set up
  next as the notification names it ("Upper A · Bench press · Set 3/4", "Upper A · All planned
  sets done"), the rest while one
  runs for THIS session (lime, the timer glyph counting down, the alarm glyph and "+0:12" once
  over — `RestTimer`'s count) and the session's clock. It reads the session as the notification
  does, from the MMKV session record (`session-state.ts`, `readSessionRecord`) and the rest
  record — never SQLite: it sits in every screen's chrome, and a synchronous MMKV read draws it
  on a screen's first frame (no empty frame, no jump); the record is written by the session
  screen and dropped on finish, abandon and at boot when its log is closed. The clocks tick twice
  a second only while the screen is in focus and the dot breathes only then and without reduced
  motion; nothing in it is a live region — the bar's spoken name carries the line, the clock and
  the rest as they stand.

## Swaps and skips

- **Swaps have a scope and skips write "missed". The timer follows the exercise** (`exerciseRestSeconds`: the lifter's `exercise_settings` rest, else `catalogRestSeconds` → `defaultRestFor`: a catalog exercise's own entry in `CATALOG_REST_SECONDS` (`catalog-rest.ts`, graded by muscle mass, joints and stability, 75–210 s, sources in its header), else two bands read from what a custom exercise trains (`legacyRestFor`, the rule every exercise rested by before the table) — the same baseline `slotSeed` gives a new slot and settings propagation compares against (with nothing saved, a slot on the legacy rule counts as untouched too); `propagateSlotMeta` never re-rests a swapped slot; the presets keep their own prescriptions (the sheets rest 2–3 min on everything: 3 on the main lifts) and never read the table; a rest-of-cycle swap clears the slot's week overrides, written for the exercise that left). The swap sheet (`SwapSheet`) lists the
  variants first (the plan's movement on other kit) and, set apart, other movements for the same
  muscles (`similarExercises`: a shared primary head, or a `SIBLING_HEADS` one — never the
  category, which pairs biceps with triceps). Picking one opens `SwapScopeSheet`:
  the reason (`SWAP_REASONS`, wire format) preselects a scope — this session (snapshot only),
  the next N sessions (`workout_day_exercises.swap`, a synced countdown column consumed by
  `startWorkout`) or the rest of the cycle (`applySwap` rewrites the ENROLLED slot and keeps
  the planned exercise among its alternatives; templates never). Beyond today a swap reaches
  the same exercise on the phase's OTHER splits (`siblingSlots`, by exercise + occurrence,
  across every routine of the phase — `phaseRoutineIds`: a swap in Foundations' weekly phase-3
  routines stopped at the week it was made in), and
  "next N sessions" is ONE countdown shared by those twins — N sessions with the exercise,
  whichever split they fall on. A twin that already plans the new exercise keeps its slot, and neither the sheet nor the editor's picker offers one already on the split: sets are counted per exercise, so a second copy reads as the first one's sets. "Enrolled" is proven through
  the LOG (the slot sits on the day the session started from), not through
  `workout_day_exercises.user_program_id`: copies enrolled before migration 0008 carry NULL
  there and the swap silently went nowhere; the column is backfilled on the way. A skipped set
  (`PlannedSlot.skippedSets`, 0-based ordinals) or exercise (`PlannedSlot.skipped`) is a
  snapshot field, confirmed with a hold, and counts as SETTLED (`resolvedSets`) for paging,
  the progress bar and the open-exercise guard — never as trained: `sessionSummary.missedSets` says
  how much was missed (a skipped exercise misses only the sets it had left). Finishing never asks about open rows (the guard above already settled anything half done): `markRemainingSkipped` writes what is left before the log closes.

## Exercises

- **`exercises.unilateral`** (seed v9 for the catalog, a toggle on custom exercises) only tags
  and captions — one `set_logs` row per set, the weight per side; left/right rows are a later
  step, not a column to add casually.
- **`assets/exercises/` is CC BY-SA 4.0 art** (Workout Guide / Everkinetic — provenance table in
  its `ATTRIBUTION.md`). Frames render on the exercise detail screen and, as a still, on the
  session card (the catalog list dropped them), and a catalog id never falls back to name matching — a variant
  without its own frames shows none rather than a sibling's (`exercise-visuals.ts`; only custom
  exercises match by name). Keep that file, keep the visible credit line where frames render, and
  add new frames as id-named files plus literal `require`s in `ExerciseFrames.tsx` (Metro only
  bundles statically reachable assets). Custom exercises match visuals by name in
  `exercise-visuals.ts`; no schema field is involved.
- **Equipment variants** are separate catalog exercises grouped in `FAMILIES` (`variants.ts`); so are the pulldown GRIPS (sets are counted per exercise, so two grips on one id shared their count), which share one family with the pull-ups;
  the mid-session swap offers the slot's alternatives plus those, and the snapshot keeps
  `originalExerciseId` to swap back. Prefill is keyed by the exercise on the card, never the
  slot, so loads never cross variants. Personal exercise notes (`exercise_notes`) are local-only
  like `calculation_history`. Warm-up demos resolve by step NAME (`warmup-visuals.ts`), never a
  key in the synced `steps` JSON.
- **The exercise page ends on where to go next** (2026-12-21, metrifitness.com's exercise page):
  "Similar exercises" (`relatedExercises`, `related-exercises.ts`: a shared primary head scores
  3, a primary head this one works as a secondary 1, the same category 1, then the catalogue's
  order; over the app's own `EXERCISE_SEEDS`, never the web's copy) and "Read next"
  (`exerciseLinks`: technique and overload, `training-at-home` for home kit, the 1RM calculator
  unless nothing is lifted, the plates for a barbell), each guide shown only where it exists in
  the language shown (`ExerciseReadNext`). It ranks differently from the swap sheet's
  `similarExercises` on purpose: that one is a substitute for today, this one is reading.
- **The exercise list filters by kit too** (`ExerciseList`, the library and the picker): a
  single-select strip under the muscles, "All" then every `Equipment` but `other`
  (`KIT_FILTERS`, `matchesFilters` in `exercise-filters.ts`); a new kit is a new list from its
  top (`FRESH_LIST`).
- **Muscles are data, never tags.** Custom exercises require `primaryMuscles` (anatomical
  heads; the category derives via `HEAD_CATEGORY`), and split/session muscle chips always
  derive from the exercises (`exerciseHeads` / `dayMuscleHeads`) — the manual focus-muscles
  picker is retired and `workout_days.focus_muscles` stays as dormant wire format.
- **Per-exercise defaults** (`exercise_settings`, synced) seed `addSlot` (rest and
  alternatives; `slotSeed`) and are edited on `/training/exercise/[id]` (the rest row shows the exercise's default,
  captioned "Suggested for this exercise", and writes nothing until the lifter turns the wheel).
  **A cue belongs to the routine, never to the exercise** (owner's call, 2026-11-29: notes say
  it better): the exercise-level "Coaching badges" are gone. A cue ("Mismo peso", "Pausa 2s") is
  an instruction of a SLOT — the presets' own, or one the lifter writes in the slot editor's
  "Routine cues" — and an exercise's setup (bench angle, machine pin) is its personal note.
  `exercise_settings.badges` stays as wire format (sync and export carry it as-is) and nothing
  reads it for display, seeding or propagation; `noteRetiredBadges` (run by `useRetiredBadgeNotes`
  in the tabs layout) copies what was typed there into each exercise's note as one line, once per
  user on the device (an `app_meta` flag, set once there was something to copy; a line the note
  already holds is never added again).
  An edit follows into slots of ACTIVE enrollments only, and only for a field still UNTOUCHED —
  holding the PREVIOUS default. With no rest saved, a rest is untouched at `catalogRestSeconds`
  OR at the two-band rule older builds seeded with (`legacyRestFor` / `legacyRestSeconds`: a curl
  at 120 where the table says 75; every preset slot, whose sheet rests follow the same rule), so
  a first library rest edit follows into them too; once the lifter saved a rest, that value is
  the only baseline. The rest is in play only when the SAVED rest changes (an alternatives or
  load edit never re-rests). The one test is `untouched` in `propagateSettingsToEnrolled`; a
  slot the lifter customised, or a paused/finished program, keeps its values, and untouched slots
  are never stamped. A preset's per-week rests still win in-session over the slot default. Live sessions re-resolve rest through `propagateSlotMeta` with
  `startWorkout`'s rule (week override, then slot default); a swapped variant keeps its slot's cues. Slot prescriptions save-block
  until every week has an effort method + sets + reps (`slot-draft.ts` owns that logic).

## Injuries & pain (`injuries/`)

- **A problem is recorded, followed and resolved, never diagnosed** (owner's call, 2026-12-10).
  `injuries` (local only: not in `SYNC_TABLES`; it travels in the training file and the full
  backup, `EXPORT_VERSION` 12) holds the region (`INJURY_REGIONS`: lumbar, upper back & neck,
  shoulder, elbow, wrist & hand, hip, knee, ankle & foot — wire format), the side where the region
  has two (`hasSides`; a lumbar problem keeps none), when it started, the pain then (0–10), what
  sets it off and notes; `injury_updates` the follow-ups (better / same / worse, the pain now,
  a note). Resolving writes when and how it was handled; the row and its updates stay, as the
  history (`/training/injuries`: active, then past with dates and handling). "It came back"
  reopens it. Deleting it takes its updates and leaves the program as it is. Every write is
  owner-scoped (`injuries.repo.ts`). The copy never names a condition or a medicine, and every
  warning recommends a physiotherapist or a specialist for a diagnosis.
- **Which exercise loads which region is DATA** (`regions.ts`): `EXERCISE_REGIONS` decides
  every catalog id by id — grouped by how the load reaches the body (a bar on the back loads the
  lumbar spine, the hips, knees and ankles; a supported row or a leg press spares the low back),
  `regions.test.ts` holds it to the catalog exactly (a new catalog exercise fails until it is
  decided) and pins the owner's own case (a lumbar problem locks the deadlifts, the bent-over
  rows, the back squat and the standing press; not the leg press, the hack squat, the supported
  rows). A custom exercise falls back to its primary muscles (`exerciseRegions`, `HEAD_REGION`).
- **The lock is SOFT, never a block, and always glyph + words** (`locks.ts`: `makeLockIndex`
  over the active problems, `useInjuryLocks` live): the warning glyph in red-400 and "Locked ·
  Lower back" (`LockTag`) on a split's exercises (`SplitExercises`: the Train tab's preview and
  the program's quick view), in the exercise picker (`ExerciseList`), on the session chip (the
  glyph, its words read with the name) and the page (`LockBanner`), a count on Home's next
  training and on the program screen. Logging a locked exercise's set asks once
  (`useInjuryWarning`): you reported this, this exercise loads that area, see a physiotherapist
  or a specialist before loading it again — "Swap it" (the page's swap), "Do it anyway" as a
  HOLD, Cancel. The hold is kept on the session's slot for that exercise
  (`PlannedSlot.lockOverride`, additive JSON, `overrideSnapshotLock`), so it asks once per
  session and again for a variant swapped in. Resolving the problem lifts every lock at once.
  No swap anywhere (the session's, the adapt flow's) offers an exercise that loads an ACTIVE
  problem (`spareLocked`, `sparingAlternatives`).
- **Adapting the program** (`adapt.repo.ts`, `/training/injury/adapt`): what is left of the
  running program from the current phase on (`remainingProgramSlots`, the enrolled copy only),
  the exercises a problem locks there (`exposedExercises`), and per exercise ONE swap that reaches
  every slot planning it at once — the swap sheet's "rest of the cycle" (`swapSlotsTo`, shared
  with `applySwap`: the old exercise kept among the alternatives, week rest overrides cleared). A
  split already planning the new exercise keeps its slot. Each swap is recorded on the problem
  (`injuries.adaptations`: from, to, each slot with the rests it had, a stamp), read through
  `validAdaptations` (a file may hold anything), and the problem's page changes it
  (`changeAdaptation`; back to the original is an undo) or undoes it (`undoAdaptation`: only
  slots still on the swapped exercise whose split does not plan the original already, rests and
  week rests put back). Resolving keeps the swaps: the page says so and offers the undo. A
  change or an undo only ever touches the lifter's OWN enrolled slots (and a week rest only of
  that slot): the slot ids come from stored JSON a file may have written. With no program
  running, a change moves nothing and leaves the record as it was.
- **After a finish the summary asks "Any pain or discomfort?"** (`PainCheck`, never on a summary
  read later): each active problem takes better / same / worse in one tap (an update for today;
  a changed pick replaces it), "Something new hurts" opens the form, "All good" puts it away.
  Skippable: nothing has to be answered.

## Warm-ups

- **Warm-up routines** (`warmup_routines`, synced) are a different thing: the work AROUND the
  session, a flat ordered `steps` JSON, never a program tree. Shipped ones carry a NULL `user_id`
  and `is_custom = 0`, are re-upserted by the seed (edit the copy in `warmup-content.ts` and it
  lands on the next launch) and can only be copied, never edited or deleted; only `is_custom`
  rows sync, and only they travel in an export (v8), always landing as the importer's own. The
  shipped content follows RAMP (raise, activate, mobilise, potentiate) and static
  stretching stays after the session — don't "fix" that into a pre-lift stretch.

## Analytics

- **Analytics.** Two muscle vocabularies coexist on purpose (`features/training/muscles.ts`):
  `MUSCLES` (coarse) is what a user tags a day with and is STORED in
  `workout_days.focus_muscles` — changing it drops user data; `MUSCLE_HEADS` (fine, ~19) is what an
  exercise trains and drives the body map. `exercises.primary/secondaryMuscles` speak heads; the
  seed bump remaps legacy spellings and `knownHeads` resolves the rest. Attribution has ONE
  definition, `headShares` — volume counts FRACTIONAL sets (primary 1.0, secondary 0.5) and an
  exercise naming no muscles falls back to `CATEGORY_HEADS`. **The catalog tags the synergists
  that do real work** (owner's call, 2026-12-03: the adductors were in no exercise, so the map
  never showed them): every squat, lunge and hinge trains the adductors, a standing free load
  the core, single-leg stances the calves, bars and handles the forearms, overhead presses the
  side delts and traps — the families and their reasons head `exercises.seed.ts`, and
  `exercises.seed.test.ts` holds each to its rule. Isolation movements keep their one muscle:
  `legacyRestFor` counts secondaries, and the test pins every catalog exercise's legacy rest.
  A muscle's best e1RM (`muscleStrength`) comes only from lifts it drives as a PRIMARY mover —
  any share still counts as trained — and the adductors recover on the large muscles' 72 h
  clock. **Fatigue is a model, not a
  measurement** (decayed `sets × effort(RIR)`): tune it in `muscle-load.ts` constants, and never
  let the UI present it as a physiological reading. `react-native-body-highlighter` draws fewer
  regions than metri measures, so its COMPONENT stays confined to `components/BodyMap.tsx`;
  heads collapse onto regions through `training/body-regions.ts` (`regionFills`: a region shows
  its strongest head), which the printed map shares — `print/figure.ts` reads only the library's
  path-data modules, so paper and screen draw one silhouette; the drilldown restores the detail. Colours live in `muscle-colors.ts` (never
  inline) and always pair with `<MapLegend>` (the week's bars: `balanceFill` and their own
  `LegendDot`s), since hue alone is not an accessible signal.
