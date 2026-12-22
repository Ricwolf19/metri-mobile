# Timeline (`src/features/timeline/`, `src/app/timeline.tsx`)

Everything recorded, newest first, on one rail (owner). Each number is another module's own: before
changing how one is read, read that module's `AGENTS.md` (training, body, photos, nutrition).

## The model

- **It STORES and writes nothing.** Every event is computed on read, so a correction or a deletion
  anywhere re-reads into the same list.
- **`buildTimeline` (`events.ts`) is the one pure model.** A new event kind joins its union, its place
  within a day, its chip (`matchesFilter`), its row (`TimelineEventRow`) AND the export's `eventOut`
  switch.
- **The export reads the same model** (`timeline-export.ts`): add keys, never rename. It never holds a
  stored path or a thumbnail, and while photos are locked no export, the plain .json included, is
  built before the unlock. Read `src/features/plan/AGENTS.md`, "The timeline export", before
  changing it.
- **A session is filed on the day it ENDED**, and nothing after today is history: a copied meal plan
  is only planned.
- **A thin week is shown, never judged**: a weigh-in's change needs `MIN_WEIGH_INS` in both weeks.
- **A food day reads against that day's target** (`targetKcalOn`), adjustments made later taken back.
  A day marked unknown is never read against one, and a fast is a day of 0 (owner).
- Abandoning or continuing a program is not an event. A problem's start, updates and resolution are
  (owner).

## The window

- **History is paged, never read whole**: every read is bound to the user and the window. The one
  exception is records, which need each trained exercise's whole history; a test holds
  `sessionRecordsFor` equal to the summary's.
- The weigh-ins reach further back than the window, so its first averages are whole.
- The chips only narrow what was read; they never read more.

## The rail

- **A record is the one lime.** Training is neutral ink, the body and the phases `info` sky, a food
  day its meals' colours, a problem red-400. Every disc carries its glyph and every row its words.
- A record's exercises sit under a hairline, never in a tinted box (`src/components/AGENTS.md`,
  "Containers").
- **A tap opens what already exists and edits nothing here.** What has nowhere to go (a phase long
  ended, a deleted program) is a plain row.

## The photo lock

- **A check-in draws thumbnails only while `usePhotosLocked` is false**, exactly when the progress
  screens would. The timeline never unlocks anything, and its reads carry metadata only.
