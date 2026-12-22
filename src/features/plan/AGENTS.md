# Export, import and sharing a program (`src/features/plan/`)

Read with the root `AGENTS.md`, whose "What this is" holds the export/import promise (unconditional,
scoped). Before touching the food import, read "The food import" in
`src/features/nutrition/AGENTS.md`.

## The data row

- A module's data is ONE row, the last block of its tab, whose sheet holds every option (owner;
  `DataEntryRow`). The full backup on `/plan` stays a card of its own (`DataCard`).
- Run an option once the sheet is gone (`useSheetJob`): a toast is drawn under every Modal, and on
  iOS a Modal presented over another may never show, so the overlay's work would never start.
- Keep the job, the review and the `BlockingOverlay` in the card BESIDE the row: the sheet unmounts
  as it closes.

## The timeline export (Metrics)

- Metrics' row exports the whole timeline as ONE file to be read by a person or an AI (owner). It is
  the timeline's own model (`buildTimeline`), so its averages and records are the screen's.
- The format is its own, not `EXPORT_VERSION`'s: `TIMELINE_EXPORT_VERSION`, add keys, never rename.
  Machine numbers in the stored units, ISO times, and never a stored path.
- It imports nothing. The file is derived and cannot be restored without guessing, and the body log
  already travels in the full backup. Revisit only with a scoped body export beside it.
- Photos and clips are OFF each time the sheet opens (owner). With them it is a .zip through the
  progress screen's own writer (`writeZips`, `shareZips`).
- EVERY export asks the privacy lock first while photos are locked, the .json alone too: it carries
  each photo's pose, time and note. A cancel exports nothing.

## The review before an import

- No import writes before the lifter has seen what it brings (owner). All three read and validate the
  file first, show ONE review (`ImportReviewSheet`), and write only on its Import, once per review.
- Refuse a file that is none, too new, or empty in scope with a toast, before any review. One with
  nothing NEW still opens the review, saying why, with no Import.
- It is a full-height sheet, not a screen: a screen would need a parsed backup of megabytes carried
  through a store, and the write runs behind the card's own overlay.
- It speaks the lifter's words, never a table's name, and says what lands, what stays (the device
  wins), what changes on the way in and what cannot be read. Scoped means scoped here too.
- A table with no words yet is counted as "Other records", never left out. Add its words
  (`WORDED`, `reviewCopy`) when you add the table.
- `planJsonImport` REPLAYS the importer's rules, so changing one in `import.ts` changes both. The
  sql.js test holds the preview to what `importUserData` writes.

## How a JSON import writes

- It is additive: every id is regenerated, references rewritten (inside JSON payloads too), and a
  repeated file duplicates rather than merges. Only the food import skips what is already logged.
- Ownership is forced to the importer, and what a file creates lands as the lifter's own `isCustom`
  row: without that, an AI-written exercise read as one metri ships and nobody could edit it.
- The device wins: a program or phase already running stays, and the file's lands abandoned or ended.
  On a table with one row per day, exercise, code or food, the row already here stays.
- `updatedAt` is stamped so sync pushes the rows.
- A kept timestamp that does not parse refuses the file (`TIMESTAMPS` in `validate-import.ts`): left
  to NULL, it failed the whole import with a raw constraint error or lost a session's end.
- A NOT NULL column with no default joins `REQUIRED` there, for the same reason.
- A free session travels as its sentinel (`FREE_SESSION_ID`): no row of a file has that id, so the
  remap leaves it alone. An ended enrollment travels with its copy, so Continue can pick it up
  (`src/features/training/AGENTS.md`, "Continuing an ended program").
- A bump of `EXPORT_VERSION` only ADDS keys, so every older version still imports. What each added is
  listed on `SUPPORTED_IMPORT_VERSIONS`: extend both together.
- Local-only tables travel in the files, since sync never carries them. `progressPhotos` and
  `progressCheckins` are export-only metadata, never a path.
- What the file points at must be in the file: a package code without its food, or an injury update
  without its problem, is left out. No fast stays on a day that holds food.
- An injury region or trend this build does not know refuses the file. An injury's `adaptations` name
  slots and exercises by id, remapped like any: an undo only ever reaches the lifter's own enrolled
  slots, whatever a file wrote there.

## Sharing a program by QR

- Only the lifter's OWN programs are sent (`canShareProgram`): every install has the built-in ones
  (owner). The receiver still parses every payload version and catalog id.
- The payload is ONE program tree and nothing about the sender: no logs, enrollment or schedule. A
  catalog exercise travels as its seed id, a custom one with its full definition.
- Payload keys are WIRE FORMAT: add, never rename. What an older build would misread bumps
  `SHARE_VERSION`, and that build answers "update metri". Stamp each payload with the LOWEST version
  that reads it (`payloadVersion`), so a program with nothing new still reaches older builds.
- Scanned text is untrusted: `parseSharedProgram` rebuilds every field, and inflate is capped. The
  sender runs its output through the same parser, so what can be sent can be read.
- An import writes a NEW custom template through `importRows` and never enrolls it. It reuses the
  scanner's own custom exercise only when name, category, equipment and primary muscles all match.
- The code is black on white whatever the theme (`qr-colors.ts`): a camera needs the contrast.
