# Sync (`src/features/sync/`)

Read with the root `AGENTS.md`, before changing the engine or any synced table, wherever its repo
lives. The server half is the web repo's `docs/sync.md`: read it before changing what goes over the
wire.

## Sync (Premium) — the rules that were real bugs

**The pause**

- Sync is paused until metri's SQLite is reshaped: the server mirror holds every user's rows in ONE
  table, and sync comes back with the essentials only, close to the store launch (owner).
- `SYNC_PAUSED` (`paused.ts`) is the only switch. Leave the engine compiled and tested behind it, and
  keep `recordDeletion` queueing meanwhile.
- A surface that offers sync keeps the plan and says it is paused for maintenance (`SyncPausedNote`),
  never an error. The legal paragraph and the guides follow the flag.
- Resuming is a step in both repos, web first: the web's `docs/sync.md`, "Before sync resumes", then
  this flag. By then the web's `SYNC_TABLES` must carry `water_logs`, which shipped here during the
  pause, or it rejects every push that holds one.

**The engine**

- Try/catch each `applyRow` on its own: one bad row must never strand the cursor.
- Intersect incoming keys with `PRAGMA table_info`: it absorbs schema drift and guards against SQL
  injection.
- A table with a secondary unique index needs an `EXTRA_UNIQUE` entry (`engine.ts`).
- Failures are silent: `SyncLine` and the menu's words are the only signals.

**What goes over the wire**

- A new synced TABLE goes in `tables.ts` and in `SYNC_TABLES` of the web's `lib/sync/contract.ts`,
  deployed there first: the server rejects a whole push that holds a table it does not know.
- A new synced COLUMN needs no web change, since the mirror is opaque jsonb. Add, never rename.
- Every delete of a synced row calls `recordDeletion` right after the hard delete, or the next pull
  brings the row back.
- A free session is a value, not a schema change: `workout_logs` with `FREE_SESSION_ID` in both
  parent ids (`training/free-session.ts`), pointing at no row. Before sync resumes, any web view of
  sessions must name such a row a free session and never enforce that those ids exist.

**Local-only tables**

- A table outside `SYNC_TABLES` records no tombstone (`recordDeletion` takes a `SyncTable` only).
- By design: `calculation_history`, `exercise_notes`, and `food_sources`, which is also in no export.
- Only for now, added during the pause: `injuries`, `injury_updates`, `food_barcodes`,
  `food_favorites`, `saved_meals`, `saved_meal_items`, `recipes`, `recipe_items` and `day_marks`.
  Until they sync, a recipe's own food reaches the other phone as a plain food, without its recipe.

**Refusals**

- A 401/403 is an answer, not a retry: `syncFailure` raises `SyncAuthError` and `useAutoSync` stops
  the loop.
- With no cookie to send, `syncNow` refuses to call at all (`SyncNoSessionError`). That one retries:
  the store can be cold at launch, which must not disable sync for the whole process.
- A 503 carrying `sync_paused` is the server's pause (`SyncPausedError`): it signs nobody out and is
  never reported. A bare 503 is an ordinary failure.
