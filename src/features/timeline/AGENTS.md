# Timeline (`src/features/timeline/`, `src/app/timeline.tsx`)

Read with the root `AGENTS.md`. What it reads is each module's own: records in
`src/features/training/AGENTS.md`, the weekly average and the tape in `src/features/body/AGENTS.md`,
check-ins and the lock in `src/features/photos/AGENTS.md` and `src/features/AGENTS.md`, the diary
in `src/features/nutrition/AGENTS.md`.

- **The timeline** (`/timeline`, owner's call 2026-12-03: "the trainings and their details, the
  records, the measurements of each body part, the photos — all of metri on one beautiful
  timeline") is everything recorded, newest first, on one rail: finished sessions (the split, the
  length through `recordedDurationSeconds`, working sets, volume, and the records they set),
  weigh-ins, tape days, photo check-ins, food days, phase starts and ends, program enrolments
  and finishes, and a problem's start, updates and resolution (owner's call, 2026-12-10: read
  from `injuries` and `injury_updates`; within a day after the session, before the readings;
  under Training and Body; red-400 with a glyph per edge, a tap opens the problem). Its links in (Home, Metrics) are those screens'. It STORES NOTHING and writes
  nothing: every event is computed on read, so a correction or a deletion anywhere re-reads into
  the same list. Ideas grow here one event kind at a time.
- **The export reads the same model** (`timeline-export.ts`, owner's request 2026-12-21): Metrics'
  "Your full timeline" runs `buildTimeline` over the whole history and writes it oldest day
  first with each event's detail added back (sets, diary entries, water, marks, notes), so an
  event kind added here reaches the file through `eventOut`'s switch — add it there too. Never a
  stored path or a thumbnail: photos are metadata unless the zip carries them, and while
  photos are locked no export, the plain .json included, is built before the unlock
  (`src/features/plan/AGENTS.md`, "The timeline export").
- **One pure model** (`events.ts`, vitest): `buildTimeline` turns what the repos read into one
  `TimelineEvent` union, sorted by `compareEvents` (newest day first; within a day the milestones,
  then the work, the readings, the diary — a phase started the day the last one ended sits above
  that end), and `timelineItems` heads each month and each day for the list. A session is filed
  on the day it ENDED (`sessionFiling`'s rule). A weigh-in shows the reading and the 7-day
  average ending that day (`~` under `MIN_WEIGH_INS`), and its change on the 7 days before only
  when BOTH weeks hold three weigh-ins — a thin week is shown, never judged. A tape day lists its
  sites in catalogue order, each against that site's previous reading however old
  (`tapeBeforeQuery`), and skips a site this build does not know. A food day is the diary summed
  by meal (never every food; `mealOf` for stored text), read against the phase running that day
  (`targetKcalOn`: the target now less the adjustments made after the day — a refresh keeps no
  history) — never a day whose food is marked unknown, which says so instead, and a day marked
  fasted with nothing in it is a food day of 0 (owner's call, 2026-12-10,
  `nutrition/day-marks.ts`). Nothing after today: a copied meal plan is planned, not history. A program's
  abandonment is not an event (only enrolment and finish), nor is continuing it. A free session
  (`training/free-session.ts`) is a session like any, named "Free session" (`free` on the
  event): it has no split.
- **Records are `records.ts`'s, read the summary's way** (`sessionRecordsFor`): every earlier
  completed session of each exercise the window's sessions trained — the one read that reaches
  past the window, and only for those exercises — owner-scoped, through `seriesRecords`;
  `timeline.repo.test.ts` holds it equal to `sessionSummary`'s records.
- **The window pages**: `useTimeline` reads the last 60 days (`TIMELINE_PAGE_DAYS`) and "Load
  earlier" grows it a page at a time while `firstRecordedDay` says something older exists. Every
  read is a `useLiveQuery` bound to the user and the window (the weigh-ins reach 13 days further
  back so the window's first averages are whole); the records re-read when the window's sessions
  change. The list is one `FlashList` that IS the scroller (the lead and the chips its header),
  mounted through `Deferred` behind `TimelineSkeleton`, arriving with `FadeInUp`.
- **The rail's colours** (`TimelineEventRow`): sessions and programs neutral ink, the body's
  readings and the phases `info` sky (information, never a state), check-ins quiet ink, a food day
  in its meals' stripes (`nutrition/colors.ts`), and a RECORD the one lime — a filled disc with a
  star, its card lime-edged, and its exercises listed with `recordReason` under a hairline, each
  starred (owner's call, 2026-12-03: the lime-tinted box inside the card only took room — never a
  box inside a box, `src/components/AGENTS.md` "Containers"). Every disc carries its
  glyph and every row its words: never colour alone. The chips (`ChipRow`: All, Training,
  Records, Body, Nutrition, Photos) only narrow what was read; a phase is both Body and Nutrition.
- **A tap opens what exists**: a session its summary (read-only), a check-in its page (behind the
  lock), a weigh-in or a tape day the body check-in on that day (its `date` param, read by
  `checkinOpenDay`: a malformed or future one opens today), a food day the calendar's day sheet on that
  date (`DayDetailSheet`: the diary, the water and the day's marks, read-only),
  a running phase its calendar, a program its page while the template exists. A phase long ended
  and a deleted program are plain rows.
- **Photos stay behind the privacy lock**: a check-in row draws thumbnails only while
  `isLocked('photos')` is false (`usePhotosLocked`, `LockGate`'s own reading) — exactly when the
  progress screens would — and a lock glyph with "Photos locked" otherwise; it never unlocks
  anything. Its reads carry metadata only (`checkinMediaSinceQuery`), and `MediaThumb` resolves
  the file by name as every progress screen does.
