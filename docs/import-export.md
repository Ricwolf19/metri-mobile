# Export, import and sharing a program (`src/features/plan/`)

The promise is the root `AGENTS.md`'s: export and import are unconditional, and scoped. For the food
import read `docs/nutrition.md`, "The food import".

## The data row

- **A module's data is ONE row, the last block of its tab** (owner; `DataEntryRow`), whose sheet holds
  every option. The full backup on `/plan` stays a card of its own.
- **An option runs once the sheet is gone** (`useSheetJob`). Its job, its review and its
  `BlockingOverlay` live in the card beside the row, since the sheet unmounts as it closes.

## The timeline export

- **Metrics exports the whole timeline as ONE file, read by a person or an AI** (owner). It is built from
  the timeline's own model, so its numbers are the screen's.
- **Its format is its own** (`TIMELINE_EXPORT_VERSION`): add keys, never rename. It holds machine numbers
  in the stored units, and never a stored path.
- **It is never imported back.** It is derived, and the body log already travels in the full backup.
- **Photos and clips are OFF each time the sheet opens** (owner).
- **While photos are locked, every export asks for the unlock first**, the plain .json too: it carries
  each photo's pose, time and note.

## The review before an import

- **No import writes before the lifter has seen what it brings** (owner). The full backup, the training
  file and the food file all show ONE review first.
- A file that is no metri file, too new, or empty in scope is refused with a toast. One with nothing new
  still opens the review and says why.
- It speaks the lifter's words, never a table's name. **A new table gets its words in `import-review.ts`**
  (`WORDED`, `reviewCopy`). Without them it is counted as "Other records".
- **`planJsonImport` replays the importer's rules**, so a change in `import.ts` is a change there too.

## How a JSON import writes

- **Additive**: every id is new, inside JSON payloads too, and a repeated file duplicates. Only the food
  import skips what is already logged.
- **What a file creates is the importer's own**, whatever owner the file names.
- **The device wins**: a program or phase already running stays, and so does a row where only one may
  exist.
- **A new column may need a line in `validate-import.ts`**: `REQUIRED` for a NOT NULL one with no default,
  `TIMESTAMPS` for a date. Left out, one bad row fails the whole import with a raw SQLite error.
- **A bump of `EXPORT_VERSION` only ADDS keys**, so every older version still imports. Extend
  `SUPPORTED_IMPORT_VERSIONS` and its list of what each added.
- **Local-only tables travel in the files**, since sync never carries them. Progress photos and check-ins
  are export-only metadata, never a path.
- **What a row points at must be in the file**, or the row is left out: a package code without its food,
  an injury update without its problem. A fast never lands on a day that holds food.
- **`FREE_SESSION_ID` passes through the id remap untouched.** An ended enrollment travels with its copy,
  so it can be continued (`docs/training.md`, "Continuing an ended program").
- An injury region or trend this build does not know refuses the file.

## Sharing a program by QR

- **Only the lifter's OWN programs are sent** (owner): every install has the built-in ones. The receiver
  still reads every payload version and catalogue id.
- **The payload is one program and nothing about the sender**: no logs, enrollment or schedule.
- **Its keys are wire format: add, never rename.** A change an older build would misread bumps
  `SHARE_VERSION`. Each payload is stamped with the lowest version that reads it (`payloadVersion`).
- **Scanned text is untrusted**: every field is rebuilt by `parseSharedProgram`, and inflate is capped.
- An import writes a new custom template and never enrolls it.
