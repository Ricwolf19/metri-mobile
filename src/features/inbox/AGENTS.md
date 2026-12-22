# The inbox (`src/features/inbox/`)

Read with the root `AGENTS.md`. The analytics its rules read are in
`src/features/training/AGENTS.md` (Analytics, Adherence), `src/features/metrics/AGENTS.md` (the
week's sets), `src/features/nutrition/AGENTS.md` (the reports) and `src/features/body/AGENTS.md`.

- **The bell** (`components/InboxBell.tsx`, owner's call 2026-12-02, after FatSecret's bell) sits
  in every tab's header row, left of the book (`TabHeader`, one self-contained line). Its lime
  badge counts the unread notes, the first steps neither done nor read, and the unseen news
  ("9+" past nine; a fresh install shows the seven steps, the roadmap note and the newest news —
  eight when onboarding filled the profile), drawn for the eye and hidden from a screen reader,
  which hears the bell's name instead ("Inbox, 3 unread"); it counts UNREAD only — nothing read,
  done or deleted. It opens `InboxSheet`: a tall
  `<Sheet fill>` (`75%`, pull to `92%`, the same height on either segment)
  with Messages | What's new, and on each open a
  fresh body (`useOpenKey`) that starts on Messages unless only news is unread. A row
  (`InboxRow`) is its kind's glyph, what it is and when (`useDateFormat`), the title, two lines of
  body (`ClampedText`) and "Opens metrifitness.com" for a web page; unread is a lime dot AND the word
  ("Unread", "New") AND a bold title, never the dot alone, and the row's text is one button whose
  spoken name carries the whole body. A tap marks it read and follows it: a tab is switched to
  (`router.navigate`, `isTabHref`), a screen pushed after the sheet closes (a Modal stays drawn
  over a push), a web page opened through `openExternal` with the inbox left open.
- **Three sections in each segment** (owner's call, 2026-12-03: "a clear badge and a clean
  container section"): **Unread**, its count on a lime badge and "Mark all as read" on its title
  line; **Read**, a grey badge and "Delete all read", which moves them to Deleted (no Undo rows:
  they wait there); **Deleted**, a grey badge, FOLDED on every visit ("Show" / "Hide", spoken
  "Show deleted"), each row with Restore and when it went ("Deleted 3 Dec 2026"; a mark an older
  build wrote has no date and keeps the row's own meta), newest first, and "Clear all" — a
  `HoldButton`, since nothing brings those back. Each is `InboxSection`: a `SectionLabel` with the
  badge in its `info` slot (a number drawn and read right after the heading, `useNumberFormat`)
  and the bulk action in `right` (`SectionAction`), then its rows on one `Card` with a hairline
  between them; a section with nothing in it is not drawn. A section's action acts on its own rows
  only. In Messages, Getting started heads the pane as a section of its own (its progress the
  hint, its bar under it) and the three hold the notes; a step's read mark is per row. **A read
  row is told by its weight, never by faded copy** (owner's decision, 2026-12-21, replacing the
  2026-12-03 faded row: the root text-role rule keeps every sentence at ink-300 or lighter): the
  title drops from bold to medium and stays ink-50, the body stays ink-300 (`LEAD_TEXT`), the
  meta and the web line ink-400 (`META_TEXT`) read or not, the unread dot and word leave, and only
  the glyphs (decoration) go to ink-500. A deleted row (under Deleted) is drawn the same way.
- **Every note, step and piece of news carries its actions as buttons** (owner's request,
  2026-12-02: "mark them as read, or do it, or undo it, and see it"; the icons 2026-12-03),
  siblings of the row's text button — never nested in it, so a screen reader reaches each — each
  named with the row's title ('Mark "…" as read'): the text buttons first, Do it (a step to do, a
  reminder) or Open (an insight, a page, a done step, a piece of news with a link), which is the
  row's own tap, lifted to 44 dp by `ACTION_SLOP`; then, at the end of that line, the icon
  buttons (`IconButton`, 47.5 dp with its slop, `gap-5` so two slops never overlap;
  `row-actions.ts`): the double check (`DoubleCheckIcon`, "Mark as read") ⇄ the closed envelope
  (`MailIcon`, "Mark as unread") — a done step has neither: it no longer counts — and the bin. The
  bin deletes (a tap: it is no data, and Deleted gives it back) and leaves `DeletedRow` in its
  place — "Deleted: …" and Undo — for the rest of the visit, never on a timer a screen reader could
  not reach in time (a toast would draw under the sheet's Modal); Deleted counts it at once. Every
  mark, the deletion, the undo, the restore, both bulk actions and "Clear all" are spoken
  (`announce`), never toasted: the list shows the outcome.
- **Getting started** (`start.ts`, owner's request 2026-12-02: unread notes for what a beginner
  should do). Seven one-time steps, in a first week's order — fill in the profile (sex, age,
  height, weight), pick a program and the training days, log a first workout, a first weigh-in
  (or tape), start a nutrition phase, log a first food, take a first progress photo — each
  checking ITSELF off from rows the app already keeps (`startedSteps`, `inbox.repo.ts`: one
  `LIMIT 1` read per step, read-only — any program ever started, a FINISHED session, a reading
  with a weight or body fat or a tape site, any phase, a diary entry, a photo or clip), never from
  a tap. Never more than seven: a first look is a short list. The roadmap on metrifitness.com stays a
  note of its own (`roadmap`), since the app cannot see a page read in the browser and a step
  must check itself off. The steps head Messages under "Getting started" and "3 of 7 done" (words,
  and a lime bar for the eye that a screen reader skips; `StartBar`), then the notes' sections. A
  done step shows a check AND "Done", is drawn as read and leaves the count; reading one without
  doing it keeps it listed, drawn as read, but stops its badge; deleting hides it and takes it out of the
  total (Deleted offers back only a step still to do). The
  section is listed only while a step not deleted is still to do (`startList`), so a set-up
  lifter never scrolls past a finished checklist. Each step's "Do it" goes where it is done:
  `/profile`, the Train tab (program, workout), `/body/checkin`, `/body/goal`, `/food/add` (the
  logger, as the app icon's "Log food"), `/progress` (the timeline, which explains a check-in
  before asking for the camera). A step's id in the marks is `start:<step>` (`startTaskId`): a
  contract, never rename one.
- **Fully offline.** Nothing here fetches or sends: the notes are worked out on the phone from
  SQLite, the marks stay in MMKV, and metrifitness.com is only ever opened as a link. No push
  notification comes from it either — the reminders stay `features/notifications`'.
- **Notes** are pure rules (`rules.ts`) over ONE read pass (`inbox.repo.ts`: the active enrollment,
  its current phase's exercises and this week's prescription of them — `startWorkout`'s read, the
  slot joined to its `currentWeek` config, `setGroups` summed — the last finished session, the
  lifter's own last calendar mark, two weeks of working sets through `loadedSets` +
  `muscleIndex`, the running phase, the diary's seven days before today, the last weigh-in WITH a
  weight). Every rule reuses a number the app already computes — never new maths — and every
  threshold is a named constant with its reason beside it: not training
  (`NOT_TRAINING_MIN_DAYS`, past the plan's own longest rest, on a planned day or the day after,
  counted from the newest of the last session, the lifter's own last mark on the calendar — a day
  marked trained or active, a rest, a skip with a reason; never an automatic miss, `isAutoMissed`
  — and the program's start; never before a first session, which the first steps already ask
  for), too much volume (the Metrics bars: `setsThisWeek` + `muscleBalance` past
  `WEEKLY_SET_TARGET` AND past what the running phase plans the muscle this week, counted the
  bars' way — `headShares` × the week's sets: Foundations asks 24 triceps sets from its second
  week, and the plan done as written is never a note; its words are the Metrics manual's "past
  20, more sets rarely help"; the fatigue model is left out on purpose — a model, never a reading
  to alarm on), a planned primary mover with no set in `UNDER_TRAINED_DAYS` (the body map's
  `DETRAINED_DAYS`), calories off the phase target by more than `KCAL_TOLERANCE` and protein
  short (`PROTEIN_SHORT_SHARE`) on most days — both only with
  `MIN_LOGGED_DAYS` logged, read through `weekReport` so an unlogged day stays unknown, a day
  marked unknown is left out and a fast counts as 0 (the week's `day_marks`, none before the
  phase), and the note says how many of the phase's days that week were unknown and that they may
  explain the result (`unknownDays`, optional in the stored note, owner's call 2026-12-10) — no
  weigh-in for `WEIGH_IN_GAP_DAYS` while a phase runs, and once each the roadmap and (after a
  first session) the knowledge check on metrifitness.com (`roadmapUrl`, `quizUrl`). No red, no
  "failed": over or under is said in words, like the diary's.
- **Highlights' note** (owner's request, 2026-12-21): in a month's first week
  (`closedPeriodOn`, `HIGHLIGHTS_NOTE_DAYS`) a note offers the month just closed — in January
  the whole year before — once the lifter finished a session in it (`inboxInputs.closed`, one
  bounded count, no read outside that week). Its id is `highlights:<period>` (`2026-11`,
  `2026`), so it speaks once per period; it is the one note whose destination carries data:
  `messageLink` opens `/highlights?period=…`, every other note its rule's target.
- **One note per rule per week, at most**: a weekly rule's id carries the week's Monday
  (`volume-high:2026-11-30`), so read and deleted marks hold all week and next week's note is a
  new one; the two one-time notes are `roadmap` and `quiz`. A deleted note follows the read
  marks' rule exactly: while its id is still worked out it stays out of Unread and Read (and,
  cleared for good, out of Deleted too); only a NEW occurrence — next week's id — comes in as
  unread. A note stores data, not words
  (`types.ts`); its kind and destination follow from its rule (`RULE_META`, also the order of a
  day's notes) and its words are written at render (`copy.ts`), so the language and the number
  format follow the app. A note keeps the day it FIRST appeared (`withFirstDates`).
- **When the work runs**: `useInboxRefresh` in the tabs layout works the notes and steps out on
  mount and on every foreground, at most once a day per lifter (`isRefreshDue`), and afresh
  whenever the inbox opens (`inboxOpened` → the handler it registers), the one moment they are
  read — so a lapse already trained away is gone. Never per render. The steps alone are also
  re-checked when a table an OPEN step reads is written (`STEP_TABLES`, SQLite's change listener,
  coalesced one second through `makeLiveRunner`; `refreshStartTasks` writes only when a step
  changed), so a first food logged anywhere leaves the bell at once, not tomorrow; a step already
  done never listens again. The bell itself reads only the MMKV store, so a header never reaches
  into SQLite (and renders under Jest with no database).
- **State** (`store.ts`, MMKV, device-only — never synced or exported, a reading aid like the
  guides' read marks): `inbox.messages` caches today's notes and steps as
  `{ v, userId, day, messages, tasks }` (`CACHE_VERSION`, 2 since the steps: bump it when a
  note's shape changes, and an older cache is worked out again, never misread; a note naming an
  unknown rule or a step naming an unknown step is dropped), `inbox.read` is an id list of notes
  and steps alike (`keepIds`: an id still computed keeps its mark, the stale ones are capped at
  the newest 100; Mark as unread takes a mark back, `withoutIds`), `inbox.newsSeen` the what's-new
  ids seen — absent, every item but the newest counts as seen (`seedSeenNews`), so a first look
  is one piece of news, not a backlog; "Mark as unread" on news takes one off (`markNewsUnseen`).
  `inbox.dismissed` (the key's name is a contract: the marks it held still count) holds the
  DELETED marks (`DeletedMark`, 2026-12-03): `{ id, at, purged? }` for a note, a step or a piece
  of news (`news:<id>`, `newsMarkId`, so a news id never collides with a rule's), `at` the epoch
  ms it went, kept oldest first so the list's order is the deletion order. The shape before —
  a bare list of ids — still parses (`parseDeleted`: undated marks; junk dropped, each id once).
  Restore drops a mark (`withRestored`); "Clear all" sets `purged` (`withPurged`): the item leaves
  Deleted and never comes back while its id is worked out, and `keepDeleted` prunes the marks the
  way `keepIds` does (news ids always live). The bell, the segment labels and the sections read
  the same pure helpers (`noteSections`, `newsSections`, `unreadCount`, `deletedMessageMarks`,
  `restorableMarks`; `state.test.ts` walks read → unread → deleted → restored → purged).
- **What's new** (`whats-new.ts`) is CONTENT, curated, bilingual beside the data (never the
  dictionaries), newest first. Not the changelog: `CHANGELOG.md` is release-please's English
  developer text, and the release check's `notes` are the same text, fetched for accounts only
  (a local user never has them). A release with something a lifter would notice adds its item ON
  TOP (`whats-new.test.ts` holds the order, both languages and the web links); an item may wait
  for its `version` until its release is cut. `web` items are metrifitness.com's own news, opened in the
  browser in the app's language. "See every release" opens the GitHub releases page
  (`betaLinks.releases`, as the beta and FAQ screens do). Ids are a contract: never rename one.
  It takes the notes' sections and buttons (`NewsPane`). **Looking is not reading** (owner's
  call, 2026-12-03, replacing "looking at What's new marks it seen"): an item is read once it is
  opened, marked with its double check or "Mark all as read" — else "Mark as unread" could never
  hold — so the bell keeps counting news until then.
