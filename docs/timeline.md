# Timeline (`src/features/timeline/`, `src/app/timeline.tsx`)

Everything recorded, newest first, on one rail (owner). Each number is another module's own: before
changing how one is read, read that area's doc.

- **It stores nothing and edits nothing.** Every event is computed on read, and a tap opens the screen
  that already exists for it.
- **`buildTimeline` is the one model, and the Metrics export reads it too**: a change here changes that
  file (`docs/import-export.md`, "The timeline export").
- **A new event kind also needs its chip** in `matchesFilter`. The compiler asks for the rest.
- **History is paged, never read whole**: every read is bound to the user and the window. Records are the
  one exception, and `sessionRecordsFor` must agree with the session summary's.
- **A session is filed on the day it ENDED**, and nothing after today is history: a copied meal plan is
  only planned.
- **A thin week is shown, never judged.** A day marked unknown is never read against its target.
- **A record is the one lime** on the rail.
- **A thumbnail is drawn only while `usePhotosLocked` is false.** The timeline never unlocks anything.
