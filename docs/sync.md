# Sync (`src/features/sync/`)

The engine and every synced table, wherever its repo lives. The server half is the web's
`docs/sync.md`: read it before changing what goes over the wire.

## The pause

- **Sync is paused until metri's SQLite is reshaped** (owner; ADR 0010). It comes back with the
  essentials only, close to the store launch.
- **`SYNC_PAUSED` is the only switch.** The engine stays compiled and tested behind it, and
  `recordDeletion` keeps queueing. A surface that offers sync says it is paused, never an error.
- **Resuming is a step in both repos, web first**: the web's `docs/sync.md`, "Before sync resumes", then
  the flag here. By then the web's `SYNC_TABLES` must carry `water_logs`, or it rejects every push that
  holds one.

## What goes over the wire

- **A new synced table is deployed on the web first**, in `SYNC_TABLES` of the web's
  `lib/sync/contract.ts`, then in `tables.ts`. The server rejects a whole push that holds a table it
  does not know.
- **A new synced column needs no web change. Add, never rename**: the mirror keeps every key forever.
- **A secondary unique index on a synced table needs an `EXTRA_UNIQUE` entry** (`engine.ts`), or a row
  made on two devices fails to apply.
- **Every delete of a synced row calls `recordDeletion`** right after it, or the next pull brings the
  row back.
- **A free session holds `FREE_SESSION_ID` in both parent ids** (ADR 0012), pointing at no row. Before
  sync resumes, any web view of sessions must name it a free session and never require those ids to
  exist.

## Local-only tables

A table outside `SYNC_TABLES` records no tombstone.

- **By design**: `calculation_history`, `exercise_notes`, and `food_sources`, which is also in no export.
- **Only for now**, added during the pause: `injuries`, `injury_updates`, `food_barcodes`,
  `food_favorites`, `saved_meals`, `saved_meal_items`, `recipes`, `recipe_items` and `day_marks`. Until
  they sync, a recipe's own food reaches another phone as a plain food, without its recipe.

## Refusals

A 401 or 403 stops the loop. A 503 carrying `sync_paused` is the server's pause, signs nobody out and is
never reported. That code is wire format, and a bare 503 is an ordinary failure.
