# Sync (`src/features/sync/`)

Read with the root `AGENTS.md`, whose Sync section names the rules every feature with a synced
table follows. This file holds the engine's.

## Sync (Premium) — the rules that were real bugs

> **Paused since 2026-12-01** (owner's call: the server mirror holds every user's operations as
> rows of ONE table; metri's SQLite gets reshaped first, and sync comes back with only the
> essentials, done properly, close to the Play Store launch). The switch is `SYNC_PAUSED` in
> `features/sync/paused.ts`, and it is the only one: `useAutoSync` starts no cycle and adds no
> listener, `syncNow` throws `SyncPausedError` before it reads the session (no push, no pull,
> whoever calls it), and the state reads `paused` — no line over the tabs, and the menu's
> Account & sync entry (and its sheet's Sync row) says "Paused for maintenance", never an error. Every
> surface that offers sync keeps the plan and says it is paused for maintenance (`SyncPausedNote`:
> the plan's Premium card, the sync panel, the Premium intro, the profile, the quick answers,
> the beta install note), and the legal paragraph follows the flag. Premium is still a plan
> (`can(plan, 'sync')` is untouched); accounts, `revalidate`, `pushProfile` and the release check
> run as before. metrifitness.com pauses its endpoints behind its own switch and answers
> `503 { error: 'sync_paused' }`, which `syncFailure` reads as `SyncPausedError`:
> `classifySyncFailure` says `paused`, the loop stops quietly, nothing reports. Don't delete or
> comment out the engine: it stays compiled and tested (`engine.test.ts` runs it with the switch
> off), and flipping the flag resumes it. Recorded deletions keep queueing in `sync_deletions`
> meanwhile. Resuming is a step in BOTH repos, web first: metrifitness.com's `docs/sync.md` ("Before
> sync resumes") turns its `SYNC_PAUSED` off and sets `SYNC_RESUMED_ON` the same day — its
> tombstone purge stays held for 90 days after that date, since no device pulled during the
> pause — and adds `water_logs` to its `SYNC_TABLES`; only then does this app's flag flip.

Read `src/features/sync/` (and the web repo's `docs/sync.md`) before touching it. Non-negotiables:

- Every `applyRow` is individually try/caught — one bad row must never strand the cursor.
- Incoming keys are intersected against `PRAGMA table_info` (schema drift + SQL-injection guard).
- A table with a secondary unique index needs an `EXTRA_UNIQUE` entry in `engine.ts`.
- Adding a synced table = `tables.ts` here **and** `SYNC_TABLES` in the web repo's
  `lib/sync/contract.ts`. Synced column names are a wire format: **add, never rename.**
  `water_logs` shipped while sync was paused (owner's call, 2026-12-01: no push could reject
  it), so the web's `SYNC_TABLES` must carry it BEFORE sync runs again.
- Repo delete sites for synced tables must call `recordDeletion` right after the hard delete.
- **Local-only tables** (not in `SYNC_TABLES`): `calculation_history` and `exercise_notes` by
  design, and — local only FOR NOW, added while sync is paused (2026-12-02) — a package's
  `food_barcodes`, the diary's shortcuts `food_favorites`, `saved_meals`, `saved_meal_items`,
  `recipes` and `recipe_items`, and (2026-12-10) the diary's day marks `day_marks`
  (`src/features/nutrition/AGENTS.md`). Their deletes record no tombstone (`recordDeletion` takes
  a `SyncTable` only); the export files carry them. Syncing them later is a new synced table like
  any (web-first, `lib/sync/contract.ts`). Until then a recipe's own food, a `custom_foods` row,
  syncs as a plain own food without its recipe. `food_sources` (2026-12-10, the online food
  search's link from an own food to where it came from) is local only BY DESIGN and in no
  export: the own food it points at syncs as any own food, without it.
- Failures are silent by design — the line over the tab bar (`SyncLine`, red after a failure)
  is the only user-facing signal, and the menu's Account & sync entry says it in words (root
  "Screens").
- **A new synced COLUMN needs no web change** — the mirror is opaque jsonb and the client
  intersects incoming keys against its live table (web `docs/sync.md`, "Schema drift"); only a
  new TABLE touches the web allow-list. `exercises.unilateral`, `exercise_settings.load`,
  `set_logs.load`, `routines.rm_test_week`, `workout_logs.warmup_done`,
  `user_programs.effort_mode` and `food_logs.unit_g` (2026-12-10, the unit an amount was counted
  in: a row from a build without it reads its unit from the weight) shipped this way.
- **A free session is a VALUE, not a schema change** (owner's request, 2026-12-21): a
  `workout_logs` row with `user_program_id` = `workout_day_id` = `'free-session'` and week 0
  (`training/free-session.ts`), pointing at no row. The mirror is opaque jsonb, so the server
  takes it as is; the web side's follow-up, before sync resumes, is only to READ it — any view
  of sessions on metrifitness.com must name such a row a free session rather than look up a
  program or split, and never enforce that those ids exist. An ended enrollment now keeps its
  copy (`abandonEnrollment` deletes nothing), so its rows stay on the wire as ordinary rows.
- **A 401/403 is an answer, not a retry.** `syncFailure` raises `SyncAuthError` (`sync/errors.ts`)
  and `useAutoSync` stops the loop instead of backing off into it. An empty
  `authClient.getCookie()` means the session is already gone, so `syncNow` refuses to send at all:
  that cookie-less request raced ahead of `revalidate`'s sign-out and 401'd every foreground.
  A `503` carrying `sync_paused` is an answer too, of another kind: the server's maintenance
  pause (`SyncPausedError`), never a refused session (it signs nobody out) and never reported. A
  bare 503 stays an ordinary failure.
- **New synced tables ship web-first.** The server rejects a whole push containing an unknown
  table, so `metrifitness.com`'s `SYNC_TABLES` must be deployed before the mobile build that writes it.
  The one exception is `water_logs`, shipped while sync was paused: the web side lands before sync
  is switched back on, never after.
