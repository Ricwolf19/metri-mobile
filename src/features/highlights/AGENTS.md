# Highlights (`src/features/highlights/`, `src/app/highlights.tsx`)

Read with the root `AGENTS.md`. What it reads is each module's own: records, the strength
estimate and the effort check in `src/features/training/AGENTS.md`, the weekly average, the
tape and the phases in `src/features/body/AGENTS.md`, the photo lock in
`src/features/photos/AGENTS.md`, the diary's unknown and fasted days in
`src/features/nutrition/AGENTS.md`.

- **A month or a year of metri on one page** (owner's request, 2026-12-21: a "Wrapped"-style
  recap, yearly and lighter monthly). `/highlights`, `?period=2026-11` (a month) or
  `?period=2026` (a year) — the param is wire format (`parsePeriod`); without it the page opens
  on the month just closed when anything was recorded by then, else this month "so far"
  (`defaultPeriod`). Month | Year is a `SegmentedControl`, the periods a `ChipRow` from the
  first recorded day (`firstRecordedDay`, the timeline's) to today, newest first; an open
  period says "so far". Entry points: the card under the timeline's on Metrics
  (`HighlightsEntryCard`, in `CalendarSection`), and the inbox's note in a month's first week
  (`highlights:<period>`, `src/features/inbox/AGENTS.md`).
- **The computation is PURE and portable** (`highlights.ts`, vitest): plain rows in
  (`HighlightSources`), plain numbers out (`Highlights`), no React, no SQLite, no words, so
  metrifitness.com can build the same page from the same rows (a web follow-up: the web repo
  has no such page yet). `highlights.repo.ts` reads one period, synchronous, owner-scoped,
  every read bounded to the period in SQL except records (read against each trained
  exercise's whole history, `sessionRecordsFor`); the page reads it on mount and after each
  focus (`useFocusRead`) under `Deferred`. Sessions are filed on the day they ENDED. Nothing is
  stored.
- **Every block hides without its data, and every judgement is a rule the app already has**:
  totals (sessions, working sets, volume — two dumbbells counted twice, as the timeline — and
  the recorded time); a year's best month (most sessions, then volume; only once two months
  trained); the biggest session (volume, opening its summary); consistency (weeks with a
  session and the longest run of them, adherence from `training_days` — trained against
  skipped — once `MIN_MARKED_DAYS` were marked); the records (`records.ts`, the strongest kind
  first); the strongest gains and the lifts that dropped (`liftChanges`: the trends' read — the
  best of the last two sessions against the first two at comparable sets, at least four
  sessions; a gain from `NORMAL_VARIATION`, a drop only past `DROP_THRESHOLD`, 5 %, so a bad day
  is never a "downgrade"); body weight as WEEKLY AVERAGES (the 7 days from the first weigh-in
  against the 7 to the last, three weigh-ins each, two weeks apart — a thin week is never
  judged) read against the phase running at the end: a cut is on track going down, a bulk going
  up, maintenance and a recomp within 1 % (or `FLAT_KG`), with the phase's planned pace over the
  same days beside it, and no verdict without a phase; the tape's most improved site and the
  one that went the wrong way (first and last reading of the period, `TAPE_NOISE_CM` 0.5 cm:
  waist and hips are good going down on anything but a bulk, every other site good going up
  except on a cut, where losing some is expected; the neck says nothing); the first and last
  check-in with a photo (the front pose first) — drawn ONLY while `usePhotosLocked` is false,
  else the lock glyph, "Photos locked" and a link into the compare screen behind its own gate;
  the diary (`foodDayState`: a fast is a day of 0, a day marked unknown or gone by empty is left
  out of every average and COUNTED, and the page says so, the reports' words; targets are the
  phase's on each counted day, adjustments made after a day taken back); and last the
  "Anomalies", the period's effort findings (`effortAnomalies`, the beginner presets' failure by
  design left out) on `EffortCheckList` with what to do.
- **Inside the design system**: one idea per card (`HighlightCard`: a label, ONE big number that
  shrinks to fit its line at any font scale, a sentence), the hero's number the one lime, "what
  went the other way" said as worth a look, never red and never a failure. Each card's header
  is one screen-reader stop read as drawn; lists under it are read row by row. No springs, no
  entrance of its own beyond the page's. No share card yet (the session template does not fit a
  period; a cheap follow-up once the format is chosen).
