# Export, import and sharing a program (`src/features/plan/`)

Read with the root `AGENTS.md`, whose "What this is" holds the export/import promise
(unconditional, scoped, files only). The food import is in `src/features/nutrition/AGENTS.md`.

## The data row

- **A module's data is ONE row, the last block of its tab** (owner's call, 2026-12-03: the data
  card and its AI prompts took a screen and read as one more section): `DataEntryRow` draws the
  module's name over "Export, import, fill it with AI" and a chevron (the jump row's stop is the
  row itself, `anchor`), and a tap opens a content-sized sheet titled with the name, holding every
  option — `TrainingDataCard`'s export, import and prompt; `FoodDataCard`'s import, template, CSV
  and JSON exports and both prompts. **An option runs once the sheet is gone** (`useSheetJob` →
  `whenNoSheet`, `sheet-job.ts`, on the sheet count of `sheet-open.ts`): a toast is drawn in the
  root view under every Modal, so one told over the open sheet was never seen, and on iOS a Modal
  presented while another is still up (the blocking overlay, the import's review) may never show
  — the overlay's work starts only from its `onShow`. So the jobs, the review, `useBlockingTask`
  and the `BlockingOverlay` live in the card BESIDE the row, never in the sheet, which unmounts as
  it closes; one option per open (a second tap during the fall is dropped). The full backup on
  `/plan` stays a card of its own (`DataCard`: one card, two buttons, nothing to fold).
  A row whose sheet only exports says so (`line`: Metrics' "Export everything, with or without
  photos").

## The timeline export (Metrics)

- **Metrics ends on "Your full timeline"** (owner's request, 2026-12-21: Metrics is where the
  whole situation is analysed, and it had no data row). `MetricsDataCard` is the row, the last
  entry of `METRICS_SECTIONS` (its jump stop `metricsData`); `useTimelineExport` holds the jobs
  and the overlay beside it. The file is `buildTimelineExport` (`timeline/timeline-export.ts`):
  the timeline's own model (`buildTimeline` over the whole history, so the weekly averages, tape
  changes, records and calorie targets are the screen's) with what a reader needs added back —
  every set of every completed session (warm-ups flagged, `load` as stored), every diary entry,
  the water per day, the day marks, rest/skip/other days with their reason, injuries and their
  updates, check-ins with each item's kind, pose, time, length and bytes. Top level: `format`
  ('metri-timeline'), `version` (`TIMELINE_EXPORT_VERSION`, its own: add keys, never rename),
  `app`, `exportedAt`, `locale`, `units` (stored units, said once), `displayUnits` (the lifter's
  preference only), `readme` (English lines on how to read it), `range`, `media`, `counts`, then
  the reference lists `phases` (with targets and adjustments), `programs`, `injuries`, and `days`
  OLDEST first, each `{ date, marks?, events }` in the timeline's within-day order. Machine numbers
  in kg/cm/kcal/g/ml, ISO times, owner-scoped; never a stored path. Not `EXPORT_VERSION`'s format.
- **With the photos it is a .zip** (`metri-timeline-<today>/`: `timeline.json` beside the progress
  export's own tree and manifests), written by the progress screen's `writeZips` (stored, read a
  megabyte at a time, parts of whole check-ins past 2 GB, each part with the JSON) and handed to
  `shareFile` in turn on BOTH platforms (`shareZips`) — no folder picker here. Each item's `file`
  in the JSON is its path from `timeline.json`. The sheet's "Include progress photos" and, under
  it, "Include clips" are OFF each time it opens; they say the count and size up front, except
  while the photos are locked. With no media it is the plain .json.
- **Every export asks the privacy lock first** while `isLocked('photos')` — the .json alone
  too (senior review, 2026-12-21: it carries each photo's pose, time and note and each
  check-in's note, which the sheet hides while locked): `useTimelineExport` calls
  `authenticate` after the sheet is gone and before building anything, and a cancel exports
  nothing (`useTimelineExport.test.tsx`).
- **It imports nothing**: the file is derived (averages, names in the lifter's language, rounded
  sums) and cannot be restored without guessing; the body log already travels in and out of the
  full backup on `/plan`, whose review covers it, and a body-only import here would be an import
  with no export of its own to round-trip. Revisit only with a scoped body export beside it.

## The review before an import

- **No import writes before the lifter has seen what it brings** (owner's call, 2026-12-10: a
  picked file used to be restored at once, and a toast said "Imported N rows"). All three — the
  Train tab's JSON, the Nutrition tab's CSV/JSON, the full backup — read and validate the picked
  file first, writing NOTHING, and show ONE review (`ImportReviewSheet`). A file that is none,
  too new, or holds nothing in the module's scope is still refused by a toast, before any
  review. **It is a full-height sheet, not a screen**: a screen would need the parsed file
  carried to it through a store (a backup is megabytes), and the write must run behind the
  card's overlay, which lives beside the row; so the card hosts the sheet beside its overlay
  (`useImportReview`), at its one full stop (`['100%']`, a screen of its own: square corners, no
  scrim, closed by the X or back). It opens from the import's job, so after the data sheet is
  gone (`useSheetJob`), and its **Import** — the sheet header's ✓ (`useSheetHeader`, claimed by
  `ImportApply`) — closes it and runs the write through `useBlockingTask` once it is gone
  (`whenNoSheet`), once per review (a second tap during the fall is dropped); the X is the
  Cancel, and it and back write nothing. A file with nothing to write still opens the review,
  saying why (everything is already here, or nothing could be read), with no ✓. The write
  is SPOKEN once done (`announce`, "Import finished."), never toasted: the review already showed
  what lands; a failed write still toasts.
- **What it shows, in the lifter's words** (never a table's name): a block per module of what
  LANDS — Training (the lifter's programs and the ones followed, by name; the sessions with
  their span and the latest three by weekday, date and split; the sets; the lifter's exercises
  and warm-ups by name; calendar days, exercise notes and settings), Body (weigh-ins with their
  span, measurements, phases), Food (the lifter's foods, recipes, saved meals and stars by name —
  a recipe's own food shows as the recipe; the diary's entries, days and span; the water's
  entries, days and total; barcodes; the days marked unknown or fasted, with their span), Other
  (reminders, calculator results) — then what is **already here and stays** (a calendar day, a
  weigh-in day, a measurement, an exercise's note or settings, a star, a code, a day mark: the
  device wins, and a fast never stays on a day that holds food; the food import's logged
  entries, drinks, foods, recipes and meals), what **changes on the way in** (a running program lands abandoned, a
  running phase ended, beside the one already running) and the rows that **cannot be read** (the
  food import's, as spans split by the style's `listSeparator`, with what a row needs). A list
  of names stops at five with "and N more", so a long file never freezes the sheet; a star on a
  food nobody can name is counted there, not dropped. A table the review has no words for yet
  (one added later) is counted in its module as "Other records", never left out — v12's
  `injuries` and `injuryUpdates` are, for now, under Training. **Scoped means
  scoped**: a module's review counts only its own tables, whatever the file holds.
- **Two pure layers, the UI thin** (`import-review.ts`): a PLAN — `planJsonImport` replays the
  importer's rules (the `onConflictDoNothing` keys, a file's own ids that never meet the device's,
  a code without its food, one running program and phase) against what the device holds
  (`heldForImport` in `import.ts`, read only for the tables in scope the file has rows in;
  `previewJsonImport` joins the two), and the food import builds the same shape from its own plan
  (`foodReviewPlan`, `nutrition/food-import-copy.ts`) — and its COPY, `reviewCopy`, the one the
  sheet draws. The sql.js test holds the preview to what `importUserData` then writes.

## How a JSON import writes

- The JSON import is additive: every id is regenerated (FKs rewritten, including
  inside JSON payloads), ownership is forced to the importer (a NOT NULL owner the file left out
  included, and whatever a file creates — an exercise, a template, a warm-up — lands as the lifter's
  own `isCustom` row: an AI-written one without them read as shipped, a catalog entry or a
  "Recommended" program nobody could edit), `updatedAt` is stamped so sync pushes the rows, a
  program or phase already running on the device wins (the file's lands abandoned / ended), and a
  repeated import duplicates rather than merges — the food import alone skips what is logged. A
  timestamp the importer keeps that does not parse refuses the file as invalid (`TIMESTAMPS` in
  `validate-import.ts`, held to the schema by a test): it fell to NULL on the way in, so a session's
  NOT NULL start failed the whole import with a raw constraint error and a nullable end was lost.
- **A free session travels as its sentinel** (owner's request, 2026-12-21, no `EXPORT_VERSION`
  bump: no key was added). Its `workoutLogs` row carries `'free-session'` as `userProgramId` and
  `workoutDayId` (`training/free-session.ts`); no row of a file has that id, so the remap leaves
  it as it is and the import lands a free session. An ENDED enrollment now keeps its copy, so a
  file carries the routines, splits, slots and weeks of the programs the lifter ended too — an
  import lands them abandoned with their copy, and Continue can pick them up
  (`src/features/training/AGENTS.md`, "Continuing an ended program").
- `EXPORT_VERSION` 3 added export-only `progressPhotos` metadata (never the file paths); 4 adds the
  body and food tables; 5 adds the local-only `exerciseNotes` and `calculationHistory` (sync never
  carries them — a note on an existing exercise keeps the device's copy); 6 adds `exerciseSettings`
  (one per (user, exercise), the device's copy wins) — the `load` and `unilateral` columns ride on
  rows already exported; 7 adds export-only `progressCheckins` (id, date, note) and each media row's
  checkin id, kind, pose and clip length — never a path; 8 adds the lifter's own `warmupRoutines`
  (`is_custom` rows, never the shipped ones); 9 adds `waterLogs` to the food scope and lets a diary
  entry name the `other` meal (owner's call, 2026-12-01: water and a catch-all meal are part of
  what a lifter logs); 10 adds the local-only `foodBarcodes` to the food scope (a package's code on
  one of the lifter's own foods; a code whose food is not in the file is skipped, and the device's
  link wins — `src/features/nutrition/AGENTS.md`); 11 adds the diary's local-only shortcuts to the
  food scope — `foodFavorites`, `savedMeals` + `savedMealItems`, `recipes` + `recipeItems` (a
  recipe's `foodId` is one of the file's `customFoods`, remapped like any id; a star already on
  the device wins); 12 (both owner's calls of 2026-12-10, in one version: neither shipped alone)
  adds the local-only `injuries` and `injuryUpdates` to the training scope (a problem and its
  history travel with the training; a region or a trend this build does not know refuses the
  file, an update whose problem the file does not carry is left out like a code without its
  food, and the swaps recorded on a problem, `injuries.adaptations`, name slots and exercises by
  id, remapped like any id — an undo only ever reaches the lifter's own enrolled slots, whatever
  a file wrote there) and the local-only `dayMarks` to the food scope (a day's food or
  water marked unknown, or its food fasted — `src/features/nutrition/AGENTS.md`, "Unknown and
  fasted days": the device's mark wins, a water fast is skipped, and no fast stays beside food —
  the import clears one its entries fill). Bumps only ever ADD keys, so `validate-import.ts`
  accepts 2–12.

## Sharing a program by QR

- **Sharing a program by QR** (`features/plan/program-share-codec.ts`, pure, and
  `program-share.ts`, the db side). **Only the lifter's OWN programs are sent**
  (`canShareProgram`: `isCustom` and no preset id, `isPresetProgram`) — owner's call,
  2026-12-01: every install already has the built-in programs, so the program screen offers no
  Share on a preset, enrolled or not (its enrolled copy shows under the preset's own id), a link
  to a preset's share screen leaves for the program (`LeaveTo`), and `buildSharedProgram`
  refuses one. The RECEIVER is unchanged: it still parses every payload version, and catalog
  exercises still travel by seed id. ONE program tree — phases, splits, slots, week prescriptions
  and the full definition of every CUSTOM exercise it names (catalog ones travel as their seed
  id; a custom one is `#<n>` into `exercises`) — and nothing about the sender: no logs, no
  enrollment, no weekdays/start minute, no swap countdown. It reads the tree the program screen
  shows (the enrolled copy when it runs there), names as stored (a custom tree has no preset
  copy to resolve), and the builder runs its output through the receiver's parser, so what can
  be sent can be read. JSON → deflate (fflate) → base64url → codes of `FRAME_CHARS` (700, error correction L:
  a ~v19 symbol a phone reads off another screen) shaped `metri:p<version>:<crc32>:<i>/<n>:<chunk>`;
  the CRC of the whole text is the share id, so two programs' codes never stitch together. The
  payload keys are WIRE FORMAT: add, never rename; anything an older build would misread bumps
  `SHARE_VERSION` (2 since the `band` equipment), and that build answers "update metri" (`newer`),
  as it does for a catalog id it lacks (`missingCatalogExercises`). A payload is stamped with the
  LOWEST version that reads it (`payloadVersion`: p2 only when a custom exercise uses a band), so a
  program with nothing new still reaches older builds; equipment a reader does not know reads as
  none rather than failing the parse. Scanned text is untrusted: `parseSharedProgram` rebuilds
  every field (enums, ranges, slug-shaped catalog ids, badge limits from `badge-limits.ts`, unknown
  keys dropped) and inflate stops at 1 MB. Import writes a NEW custom template of the scanner's
  through `importRows` (the export importer: fresh ids, ownership forced, `updatedAt` stamped so
  sync pushes it, `validateImport` as a second gate) and is NEVER enrolled. A custom exercise is
  reused only when the scanner already has one with the same folded name, category, equipment and
  primary muscles; anything less is a new row. The share screen cycles codes every 400 ms under
  its OWN keep-awake tag (a session's must survive it closing); the scanner (`/training/scan`, on
  the Train tab) collects them in any order through `addScannedCode`. `buildSharedProgram` returns
  null only when there is nothing to share (or a preset); a sender tree that fails the receiver's
  parser throws (a defect, reported, `programShare.buildFailed`).
