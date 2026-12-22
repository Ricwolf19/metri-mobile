# AGENTS.md

## What this is

**metri** — offline-first workout tracker (Expo SDK 57, RN 0.86, TypeScript strict, Bun). Native
modules (MMKV, notifications) → runs on a **development build**, never Expo Go. Accounts are
OPTIONAL: `users.authKind` separates device-only rows ('local') from Better Auth mirrors
('remote'); `src/app/index.tsx` gates on any user row existing. A later sign-in ADOPTS the local
row in place (same id — `adoptLocalUser`); never create a second row for the same person.
Local users never reach metri's server (`revalidate`/`pushProfile` early-return), with ONE
exception: the opt-in online food search's USDA FoodData Central path through metrifitness.com
(`GET /api/foods/search`, `GET /api/foods/<fdcId>`), which sends the search words and a picked
food's number only — no account data, no session, no cookie (owner's decision 2026-12-21). Every
other server call stays account-only. The core is offline for everyone, and an OPT-IN online
feature may reach a named third party straight from the phone, local users included (owner's
call, 2026-12-10: `src/features/AGENTS.md`, "Online features" — the online food search asks Open
Food Facts directly, and USDA FoodData Central through metrifitness.com, with or without an
account; it replaced FatSecret on 2026-12-21). Export/import
is **unconditional** — local users included — and each module carries its own as the LAST block
of its tab, ONE row ("Export, import, fill it with AI", owner's call 2026-12-03: three cards took
a screen) whose sheet holds every option (`plan/DataEntryRow`; an option runs once the sheet is
gone, so its toast, picker, review and overlay show — `useSheetJob`): Train's "Your training
data" (`plan/TrainingDataCard`) moves `TRAINING_TABLES` as ONE
.json file, Nutrition's "Your food data" (`nutrition/components/FoodDataCard`) moves the diary,
its water, its days marked unknown or fasted and the lifter's own foods, recipes, saved meals and
favorites (JSON; the CSV is the diary and water — `src/features/nutrition/AGENTS.md`), and /plan keeps the full backup of every table (`DataCard`, a card of its own)
beside the body report; each module's import has its "Fill it with AI" prompt (`AiPromptCard`) in that sheet.
Metrics' row, "Your full timeline" (`metrics/components/MetricsDataCard`, owner's request, 2026-12-21),
EXPORTS only: the whole timeline as ONE .json built to be read by a person or an AI
(`timeline/timeline-export.ts`), or that file in a .zip with the progress photos (clips apart),
both OFF each time the sheet opens and unlocked first behind the privacy lock — it imports nothing
(`src/features/plan/AGENTS.md`, "The timeline export"). Files only
(`shareFile` out, the document picker in, both through `lib/file-transfer.ts` and behind
`<BlockingOverlay>`; never pasted text, and never `Share.share` with a `message`, which put the
whole export on Android's sheet as text). Sync is the only paid capability; nothing may ever gate
a user out of their own data. **Scoped means scoped**: a module's import validates and writes only
its own tables, whatever the file holds (a full backup included), and its export writes only them,
with no profile. **No import writes before the lifter has seen what it brings** (owner's call,
2026-12-10): every one of the three shows ONE review of the picked file — what lands, what is
already here, what cannot be read — and writes only on its Import.
How a JSON import writes (fresh ids, the importer as owner, stamped timestamps), the review, and
what each `EXPORT_VERSION` added: `src/features/plan/AGENTS.md`.
Cloud sync is Premium-only and automatic, and PAUSED for maintenance since 2026-12-01
(the note in `src/features/sync/AGENTS.md`). Premium itself is a WORK IN PROGRESS (owner's call,
2026-12-01): `/plan` says there is nothing to request yet and that its first test phase will be
requested from there, with no email or web link to ask through — metrifitness.com says the same. An
account is deleted on request through metrifitness.com's contact page only (`legal/content.ts`; never a
public GitHub issue, which would show the account's email). `README.md` and `README.es.md` (each
linking the other) are the presentation card only; this file and the nested `AGENTS.md` files it
indexes hold the rules (the sync protocol's server half lives in the web repo's `docs/sync.md`).

## Where the rules live

This file holds what every task needs. An area with more rules than that keeps them in an
`AGENTS.md` beside its code, with a one-line `CLAUDE.md` (`@AGENTS.md`) so Claude Code loads
it; read it before working there.

| Area               | File                                   | What it holds                                                                                 |
| ------------------ | -------------------------------------- | --------------------------------------------------------------------------------------------- |
| Training           | `src/features/training/AGENTS.md`      | Programs, adherence, the session, sets and load, prefill, effort, records, swaps, analytics   |
| Sign-in            | `src/features/auth/AGENTS.md`          | The rules mirrored from metrifitness.com, refusals and 429s, resend cooldowns, the reset path |
| Notifications      | `src/features/notifications/AGENTS.md` | The training notification, the session service, the rest timer, channels, reminders           |
| Sync               | `src/features/sync/AGENTS.md`          | The pause, the engine's non-negotiables, synced tables and columns, 401/403 and 503           |
| Nutrition          | `src/features/nutrition/AGENTS.md`     | The food catalogue, the diary, water, unknown and fasted days, the reports, the import, ideas |
| Body               | `src/features/body/AGENTS.md`          | Weekly-average weight, tape sites, nutrition phases, planning a cut                           |
| Progress photos    | `src/features/photos/AGENTS.md`        | Where media lives, check-ins, the camera, compare                                             |
| Knowledge base     | `src/features/docs/AGENTS.md`          | `DocMarkdown`, the guides from metrifitness.com, Guides & tools, the knowledge check          |
| Export, import, QR | `src/features/plan/AGENTS.md`          | The review before an import, how a JSON import writes, each `EXPORT_VERSION`, a program by QR |
| Print              | `src/features/print/AGENTS.md`         | The PDF format, paper that never cuts a word, the program sheet's grid                        |
| Share cards        | `src/features/share/AGENTS.md`         | The session card's styles and formats, the progress card                                      |
| Calculators        | `src/features/calculators/AGENTS.md`   | Their two units, parity with metrifitness.com, the prefill and its notice                     |
| Home               | `src/features/home/AGENTS.md`          | The Home tab's order, the carousel                                                            |
| Inbox              | `src/features/inbox/AGENTS.md`         | The bell, its notes and the rules behind them, what's new, Unread / Read / Deleted            |
| Metrics            | `src/features/metrics/AGENTS.md`       | The Metrics tab, the week's sets, the body map's window, Health Connect                       |
| Timeline           | `src/features/timeline/AGENTS.md`      | Everything recorded on one rail: the events, their order, records, paging, the photo lock     |
| Highlights         | `src/features/highlights/AGENTS.md`    | A month or a year on one page: its blocks, their rules, the period picker, the inbox note     |
| Smaller modules    | `src/features/AGENTS.md`               | Widget, shortcuts, phone calendar, privacy lock, release check, Near you, online features     |
| UI primitives      | `src/components/AGENTS.md`             | `Screen` and the keyboard, sheets, holds, toasts, fades, `RangeField`, charts, spotlight      |
| CI & release       | `.github/AGENTS.md`                    | EAS builds, the OTA channel, the fingerprint, the release workflows, `release.json`           |

## Layout

```
src/app/         Expo Router screens: (auth), (tabs) (Home, Train, Metrics, Nutrition),
                 training/{program,start,edit,workout,history}, explore (the knowledge base),
                 faq, plan, profile…
src/components/  ui/ (shared primitives — import from the barrel; share/ holds the card template),
                 icons/ (Iconoir barrel), TopBar (nested screens), TabBar + TabHeader (tabs)
src/db/          schema.ts, client.ts, migrations/ (generated)
src/features/    training (repos, schedule, editors' components, analytics engine), metrics
                 (tab sections + layout), auth, sync, plan (export/import: the full backup, the
                 training data card, program QR), body (check-in, goals), nutrition
                 (food diary, water, weekly reports + their CSV/JSON import), notifications, calculators, widget, legal,
                 home (the Home tab's sections + its carousel), explore (the knowledge base's
                 sections and cards),
                 release (update check, its popup + card), quiz, docs (content/{en,es}/*: generated from
                 metrifitness.com's guides, plus app-only.ts; the topic browser), share (card models
                 + composer), spotlight (pull-at-top command palette), nearby ("near you" Maps searches),
                 inbox (the header's bell: notes worked out on the phone + what's new),
                 manuals (a section's "?" sheet), dev (demo seed)
src/i18n/        en.ts + es.ts (flat keys), provider
src/lib/         storage (MMKV), date helpers, telemetry, numbers (parse/snap), text (fold), file
                 transfer (a picked file in, a cache file out), small hooks (useDateFormat,
                 useTodayKey…)
src/test/        sql.js harness for repo tests, the render helper, screens/ (a screen's own tests:
                 Expo Router would read a test file in src/app as a route)
```

## Commands

```bash
bun start              # Metro dev server
bun run android|ios    # native build + run (Android needs JDK 17)
bun run verify         # format:check + lint + typecheck + test + i18n:check + deadcode
bun run ci             # verify + secrets:scan + expo-doctor — mirror of CI; pre-push runs this
bun run test           # vitest — colocated *.test.ts: pure logic, or repos against src/test/sqlite.ts (sql.js) with `@/db/client` + `@/lib/crypto` mocked
bun run test:ui        # jest-expo + Testing Library — colocated *.test.tsx: components, rendered through `renderWithProviders` (src/test/render.tsx)
bun run atlas          # bundle the Android JS with Atlas on and open the treemap of what makes it big
bun run db:generate    # regenerate SQL migrations after editing src/db/schema.ts
bun scripts/build-foods.ts   # regenerate the food catalogue (downloads USDA's FNDDS + SR Legacy; formats)
bun scripts/sync-docs.ts [--source <metri-web>/content/docs]   # regenerate the knowledge base from the web's guides
```

`bun run dev:seed` (a development build only) writes three months of demo data:
`src/features/AGENTS.md`.

A knip or i18n:check finding FAILS the gate: delete/unexport dead code, remove orphaned dictionary
keys.

**Two test runners, split by extension.** `*.test.ts` is vitest (node, no React Native);
`*.test.tsx` is Jest on `jest-expo` (`jest.config.js`), because only Jest runs React Native's own
renderer and mocks. Component tests import `describe`/`it`/`expect`/`jest` from `@jest/globals`
(no global test types: they would leak into the vitest files), render through
`renderWithProviders` (i18n + theme), set the locale they assert on (`settings.setLocale('en')`),
and AWAIT `render` and `fireEvent` (Testing Library 14 is async). The native modules that load at
import without a Jest mock of their own are stubbed once in `jest.setup.ts` (Nitro, worklets,
reanimated, keyboard-controller, the markdown renderer — its shipped mock draws the source as one
`Text` and each `[label](url)` as a link that calls `onLinkPress` — and Skia + victory-native,
which draw nothing there — chart maths is tested on vitest); a feature module that binds a native module at import (Health
Connect, the camera) is mocked in the test, and a `jest.mock` factory may only capture
`mock`-prefixed variables. Every production bug fix ships with the test that would have caught it.

## Architecture invariants

- **`useLiveQuery` comes from `@/db/useLiveQuery`, and its deps are load-bearing, not an
  optimisation.** The query is captured on mount and re-bound only when `deps` change, so a
  wrong array pins it to the mount-time arguments — a screen that mounts before auth resolves
  stays bound to `userId: ''` and reads back nothing. An empty result that a writer then acts on
  is data loss, not staleness (the adherence catch-up nearly overwrote a month of history this
  way; the day sheet showed "nothing recorded" over marked days). The wrapper makes `deps`
  mandatory (Drizzle's hook defaults them to `[]`, and ESLint blocks that import), reads
  synchronously (`all()`, no empty first frame) through `useSyncExternalStore`, and re-queries
  ONCE per frame per hook (`db/live-runner.ts`) — SQLite notifies per row, so a 30-set write
  used to re-run every query on the screen thirty times. Inactive tabs are frozen
  (`freezeOnBlur: true` on the Tabs, NO global `enableFreeze`): the "cold launch painted
  nothing after the splash" of the first attempt was `FadeInUp` driving opacity from 0 in an
  effect — every section on Home and Train sits in it, and an animation that does not apply
  leaves the view invisible (seen again on 2026-10-20 after the dev seed's `dismissTo`). The
  fade is a native `entering` animation now, so a view's resting state is visible.
- **Stored JSON goes through `parseJson`/`parseJsonArray` (`lib/safe-json.ts`).** MMKV values
  outlive app updates; a bare `JSON.parse` on a shape an older build wrote throws, and one throw
  inside the notification reconcile loop took every scheduled reminder with it.
- **The database drives the UI.** SQLite is the source of truth; screens react via Drizzle
  `useLiveQuery` (works because `db/client.ts` sets `enableChangeListener: true`). No
  Zustand/Redux/TanStack Query.
- **MMKV (`src/lib/storage.ts`) is for small hot-path key-values only** (settings, flags, sync
  bookmarks) — it never replaces SQLite.
- **Migrations**: edit `src/db/schema.ts` → `bun run db:generate` → generated SQL in
  `src/db/migrations/` (never hand-edit) applies on next launch; `_layout.tsx` gates the app on it.
- **Typed routes** are generated into gitignored `.expo/types/` — after adding/renaming a route,
  run `bun start` once or typecheck fails against the stale cache.
- **No credential material on the device.** Passwords live only with Better Auth on the server; the
  local `users` row is an identity mirror. The email is server-owned — never editable locally
  (a diverged email would duplicate the mirror row on revalidation).
- **Entitlements**: gate with `can(plan, feature)` (`features/auth/entitlements.ts`), never
  `plan === 'premium'`.
- **Privacy claims are code.** "Photos, clips and reminders never leave the device" — unless the
  lifter shares one themselves through the OS share sheet, or exports them to a folder or zip of
  their own (owner's call, 2026-12-10, `src/features/photos/AGENTS.md`) — must stay true and in sync with
  `src/features/legal/content.ts` whenever sync, telemetry or sharing changes (its cloud sync
  paragraph follows `SYNC_PAUSED`, so it never claims a sync that is paused). All Sentry access
  goes through `src/lib/telemetry.ts` (account id only, `sendDefaultPii: false`, empty DSN = off,
  and no request's query string in a breadcrumb or span: a search's URL holds the lifter's words,
  `telemetry-scrub.ts`, owner's decision 2026-12-21) — never import `@sentry/react-native` elsewhere.
- **Animations** use `react-native-reanimated` v4 (shared values + `useAnimatedStyle`; worklets
  wired via babel-preset-expo). React Compiler rules apply: write `.value` only in effects or
  module-scope factories, and before `useAnimatedStyle` captures the value.

## Sync (Premium)

Paused since 2026-12-01: `SYNC_PAUSED` (`features/sync/paused.ts`) is the only switch, and the
engine stays compiled and tested. Read `src/features/sync/AGENTS.md` (and the web repo's
`docs/sync.md`) before touching sync. Every feature that owns a synced table follows it: synced
column names are wire format (add, never rename), a new synced table ships web-first, and a repo
delete site for a synced table calls `recordDeletion` right after the hard delete.

## Conventions

- **Arrow functions everywhere** (ESLint-enforced); default-export screens as
  `const Screen = () => {}; export default Screen;`.
- Imports via `@/` (src) and `@/assets/*`. SVGs import as components; `.sql` imports are wired in
  metro/babel config — don't remove that config.
- **NativeWind tokens, never raw hex** in components: `ink-*`/`accent` come from ONE (dark) table
  in `theme/tokens.ts` — the light scale and the system/light/dark picker were removed on
  2026-10-20 (`settings.theme` is a retired key), so `useTheme()` carries no scheme; `ink-950`
  stays constant; accent text = `text-accent`, accent fills = `bg-lime-400`; icon `color=` props
  use `useTheme()` values, or `tokenHex` of a token: Tailwind's own reds the classes paint are
  listed (`--red-500`, `--red-400`, held to Tailwind by `tokens.test.ts`) so a glyph is its
  label's red, and Android's row ripple is `PRESS_RIPPLE`. `info` (sky) is the one informational
  tone — a per-side tag, "a load detail is saved", the swap-variant glyph (alternatives exist) —
  never a selection or an active state, which stay lime. The sole hex exceptions are
  `components/BarGraphic.tsx` (plate colours are the plate's identity, data not theme: Olympic kg,
  and the colour-coded lb bumpers picked by its required `unit` — 55 red, 45 blue, 35 yellow, 25
  green, 10 white, each the colour of the kg plate it stands in for, the 5 and 2.5 neutral change
  plates; the 45 stands tallest, so a 55 draws at its height; metrifitness.com's `CalcChart` paints the
  same table), `components/ui/share/palette.ts` (a share card is a PNG, always dark, never a
  themed surface), `features/print/palette.ts` (a PDF is paper, always light) and
  `features/plan/qr-colors.ts` (a QR code is black on white whatever the theme — a camera needs
  the contrast). Nutrition's SERIES colours — a meal, a macro, water — are tokens too (`--meal-*`,
  `--macro-*`, `--water` in `tokens.ts`, mapped once in `nutrition/colors.ts`, owner's call
  2026-12-01: a meal keeps one colour from Today to the week's split), Tailwind stock tones that
  clear 3:1 on the card and never a state colour (lime, sky, red); `colors.test.ts` holds them to
  it. Over them sits Nutrition's STATUS layer (owner's call, 2026-12-10: a day over, short or in
  range at a glance): `--status-good|caution|alert` (green, orange, the error red), mapped once
  in the same file, always beside its words or a glyph (`src/features/nutrition/AGENTS.md`,
  "Status colours"). Icons come from the `@/components/icons` Iconoir barrel — add by mapping there, don't import
  `iconoir-react-native` in screens.
- **i18n**: flat dotted keys in `src/i18n/{en,es}.ts` — add to BOTH (tsc + `i18n:check` enforce).
- **Copy punctuation: one idea per sentence** (owner's request, 2026-12-21: colons and dashes ran
  the sentences of "Record a problem" and many leads together). A colon only introduces a list
  or a definition, never joins two clauses. No semicolons and no em-dash asides in UI copy.
  "Optional." stands alone as its own sentence, and an example is "For example, …", never
  "e.g.". A fragment (a row's subtitle) takes no full stop; a sentence does. A sentence never
  starts with a lowercase brand name: rephrase so it starts elsewhere. Both dictionaries follow
  it (natural Mexican Spanish in `es.ts`). A term and its meaning in a manual's reading are a
  `{ term, text }` line (`manuals/types.ts`), not "Term: text".
- **Server/technical strings never reach the UI.** A caught error shows a translated message and
  goes to `captureError` (`lib/telemetry.ts`); raw API text is EN-only and leaks internals.
- **Telemetry is for surprises only.** An expected refusal is an answer, not a defect, and must
  never reach `captureError`: rejected credentials (`AuthRejectedError`, 4xx only — a 5xx still
  reports), a dismissed share sheet, a refused or paused sync session, and anything
  `isNetworkFailure` matches. Every call site that can meet one guards it (auth's
  `isExpectedRefusal`, sync, the update check, Health Connect, the online food search's
  `isQuietFailure` in `features/nutrition/online/client.ts`): a new one adds the guard. Every
  file handed to the OS share sheet goes through `shareFile` (`lib/share-file.ts`, the only module
  importing `expo-sharing`): it resolves to `shared | dismissed | unavailable | failed`, never
  throws, reports only a real failure, and `shareFailed(outcome)` decides the toast. Nothing
  confirms a share: `shared` is no proof a file left (Android resolves it when the chooser is
  backed out too), so the full backup's "Your data was exported." toast went.
- **Expected outcomes never reach Sentry.** Connectivity loss is filtered centrally
  (`lib/network-errors.ts`, used by both `captureError` and `beforeSend` — SDK 57's global `fetch`
  is `expo/fetch`, so offline reads as `fetch failed: …`), and callers filter their own: a rejected
  credential (`AuthRejectedError`), a dismissed share sheet, a refused or paused sync session.
- **Screens** are Material's navigation bar + top app bar, iOS's tab bar + navigation bar (owner's
  call, 2026-11-29: the Uber-style floating pills spent room on a spacer guessed for their height,
  a bar of nothing but a check, and hid on scroll, so every control in them was a moving target).
  **Nothing hides on scroll**: the hide-on-scroll controller is gone, don't bring one back. **Four
  tabs**: Home, Train, Metrics, Nutrition (owner's call, 2026-12-01: four tabs for the daily work,
  and the library one tap away in every tab's header — five icons with five names read as
  clutter, and the knowledge base was the tab least opened). **Tab
  screens have NO top bar.** Their navigation is the docked `TabBar` (`components/TabBar.tsx`:
  full width, solid ink-900, a hairline over the content, the safe-area inset under it, every tab
  44 dp at any font scale, its label Material's 12 (`text-[12px]`, the same as `text-xs` now that
  type is px) on one line that shrinks before it clips — 9 px sat under every platform's floor), which sits IN the tab navigator's layout under the screens, so a tab's content ends at
  its top edge and reserves nothing for it (no `pb-32` guess). A tab renders inside
  `<TabScreen title subtitle?>` (`components/TabScreen.tsx`: the scroll `Screen` on the top edge
  only, the gutter, the spotlight's pull at the top), whose first block is
  `<TabHeader title subtitle?>`: the title (one line, shrinking beside the controls rather than
  wrapping under them), the inbox's bell (`src/features/inbox/AGENTS.md`), the book and the menu
  (last: its dropdown hangs from the gear's measured frame, `menu-anchor.ts`, since the row
  scrolls away with the content).
  The book opens `/explore` (`src/features/docs/AGENTS.md`). The sync avatar and the beta flask
  left the row for the menu (owner's call, 2026-12-02: they cost the title its room), which holds
  Settings (the profile), Account & sync — sync's state in words under it — Notifications, Terms &
  Privacy and Sign out. Account & sync opens ONE sheet (`components/AccountSheet.tsx`): Sync (its
  state, opening the sync panel), Plan (the tier), the Beta program and, for a local lifter,
  "Create a free account" (owner's call, 2026-12-03: none was worth a row of its own). Search left
  the menu the same day: the pull at the top of a tab opens it, and the gear carries a Search
  accessibility action for a screen reader. **Cloud sync's only
  signal on screen is a line over the docked `TabBar`'s hairline** (`features/sync/SyncLine.tsx`,
  `syncLineTone`): a sky segment sweeping while a cycle runs, still red after a failure, NOTHING
  in every calm state (backed up, offline, paused, off) — useful, not annoying; with reduce
  motion the sweep stands still. It is decoration (hidden from screen readers): the menu's
  Account & sync entry is the state in words, so it is never colour alone. **The phone being
  OFFLINE is not sync's state** and has its own sign (owner's call, 2026-12-10): a crossed-out
  Wi-Fi badge on the gear's corner (`TabHeader`'s `OfflineBadge`, `useIsOffline` over
  `expo-network`: ONE listener for every header), only while offline and nothing online, drawn
  over the row so the title, bell, book and menu never move, with its words for a screen reader
  ("Offline. Everything you log is still saved on this phone.").
  **Nested screens** pass `<TopBar showBack title subtitle? right? docId? />` as `Screen`'s `header`, which `TopBarFrame`
  holds FIXED in the layout above the content (never floating over it: the content starts under
  it after `TOP_BAR_GAP`, which scrolls away), and no `ScreenTitle`: the title takes up to two
  lines, the subtitle one, and a sentence that explains the page is a `<ScreenLead>` in the content
  (the bar's one-line subtitle cut it off). The one exception is a guide (`/docs/[id]`, owner's
  call 2026-12-01: big, readable titles, as on metrifitness.com): its bar names its section and the
  guide's own title is the page's heading, large, with its description under it.
  How the bar draws its hairline (`scroll-edge.ts`, `useScrollEdge`) and the room it keeps around
  its content, `titleScroll` included: `src/components/AGENTS.md`.
  `ScreenTitle` is left to the account forms' headings, and the bar has no avatar (the profile is
  the menu's Settings). **While a session runs, every screen but the session and its summary
  shows the session bar** (owner's request, 2026-12-03: feedback after leaving the session) —
  under the `TopBar` inside `TopBarFrame`, and fixed above a tab's scroll content:
  `src/features/training/AGENTS.md`, "The session screen".
  How the `footer` and a focused field clear the keyboard (`KEYBOARD_CLEARANCE`): `src/components/AGENTS.md`.
- **Editors** buffer a draft + `dirty`, persist structure (add/delete/reorder) immediately, and
  guard leaving with `useUnsavedGuard` (Save & leave / Discard / Cancel). Every irreversible action
  is a `<HoldButton>` (press-and-hold) — inline and inside dialogs (`style: 'destructive'` renders
  one; `ghost` draws only the glyph — but a glyph is a small target to hold: among a row's
  inputs a tap that opens the dialog reads better, as the set correction's delete does).
  **A toast only tells what the screen can't show** (owner's call,
  2026-11-29: a toast over the note just saved was noise): an error or refusal not shown inline,
  an outcome that lands out of sight (a program abandoned, a result kept on the profile, a prompt
  on the clipboard, a new exercise or food in a list that does not show it) or one that carries
  news (the program moved back to its week, "adjust the amounts to your targets", a profile
  restored). A confirmation the screen already shows — a note or an editor saved, a deletion, a
  weigh-in, a program started — is spoken instead (`announce`, the same words), never drawn.
  A `<HoldButton>`'s fill and timer, a toast's place and swipe: `src/components/AGENTS.md`.
- **Forms are react-hook-form through `@/components/form`** — `useSaveForm` + `ControlledInput` /
  `ControlledSegmentedControl` / `ControlledSelect` (a one-off control gets RHF's `Controller`). An
  edit form takes the loaded row as `defaultValues` ONCE (a new day/row is a `reset(next)` from the
  event that loads it, never an effect), Save is `disabled={!form.canSave}` (valid AND `isDirty`
  against what was loaded, after `normalize` — a trailing space is no change) and the save resets
  the baseline. `kind: 'create'` forms need only valid values and close after one success. Every
  press goes through `submit`/`saveNow`, which stay shut until the render after a save: a double
  tap or the keyboard's "go" beside the button wrote twice (two local users, two food entries). A
  sheet's form is its own component keyed by `useOpenKey(visible)`, and its Save and Cancel are
  the sheet's header ✓ and X (owner's call, 2026-12-10), handed over on its `<SheetForm>` with
  `dirty={form.isDirty}` so the X asks before discarding: `src/components/AGENTS.md`, "Overlays
  and sheets". Nothing writes on keystroke;
  the live set rows, the calculators and the searches are inputs, not forms, and stay outside
  RHF. `ChipRow`, `OptionSheet` (so `Select`) and `ChoiceCarousel` never re-fire for the option
  already chosen (the load sheet's `LoadGrid`, whose pick may be empty, clears it instead), and
  `upsertExerciseSetting` skips a patch equal to what is stored.
- **`<BlockingOverlay>` is a SOLID surface** (`bg-ink-900`, the mark pulsing inside an orbiting
  arc, always centred): a translucent wait showed the screens behind it mid-render. Use it for
  every synchronous transition — start, finish, discard, a language switch, a bulk write — and
  run the work from `useBlockingTask` (`lib/useBlockingTask.ts`): it starts in the overlay's
  `onShow`, one frame later, never in the same tick as the state change and never after a fixed
  delay (the Modal's own fade outlasted 50 ms and the heavy commit froze the spinner; the
  program-start overlay never showed at all). **Leave a nested screen for a tab with
  `router.dismissTo`, never `replace`**: a replace at the root stack pushed a SECOND `(tabs)`
  tree (all four tabs, `lazy: false`) on every finish.
- **Overlays** sit behind `<Scrim>`, never a bare translucent black — one backdrop for dialogs,
  sheets, the blocking wait and full-screen viewers.
  Why iOS frosts and Android dims: `src/components/AGENTS.md`.
  `<BlockingOverlay>` is a `Modal` for the same reason a sheet is: as a child of a scrolling
  `Screen` an absolute overlay anchors to the CONTENT, so it drifted off centre on a scrolled page.
- **A strip of badges scrolls, it never wraps** — `<BadgeRow>` (read-only: muscles, cues, tags) and
  `<ChipRow>` (single-select) both sit on `<ScrollRow>`, whose edge FADES into the surface behind
  it wherever content is still hidden (`<EdgeFade>`, `edge-fade.ts`; the chevrons were removed
  2026-11-21, owner's call: a fade takes no room and invites no tap). Wrapped strips grew
  downwards and pushed the screen's real subject below the fold, and a `+3` counter names what it
  hides without letting anyone see it. The fades never animate on their own (these rows repeat
  down a list): a fade follows the scroll, clear at an end and whole a fade's depth from it
  (owner's report 2026-12-03, `ScrollArea`'s too).
  A fade's surface and a strip's bleed to the edge, and how a fade follows: `src/components/AGENTS.md`.
- **Motion**: no springs, no bounce. A pushed screen rises 8 % and fades in OVER the screen it
  leaves, which stays solid (`fade_from_bottom`, 350 ms, root `_layout.tsx`; owner's report
  2026-12-02: the 150 ms cross-`fade` dimmed mid-way, ghosted both pages and lost frames to a
  heavy mount) — why, and what the pushed page's blocks skip: `src/components/AGENTS.md`.
  Dialogs only fade (the Modal's own fade); sheets are `<Sheet>`,
  a plain RN `Modal` with a timing rise + scrim fade, headed by an X (and a ^ / v to full height
  on ANY sheet whose content runs past its first stop), never a grip (`src/components/AGENTS.md`);
  the X, the scrim and back close it. Full height is the WHOLE screen, a screen of its own
  (owner's call, 2026-12-03): square corners, the status bar painted, no scrim — only the X and
  back close it there, and a pull collapses it. No third-party sheet: `@gorhom/bottom-sheet` was
  removed after its content-sized modals opened invisible on device, and Select/TagPicker/the
  session's effort picker cannot afford a surface that sometimes fails. **An overlay's resting
  state must be visible without any animation running**: shared values start at the shown
  position and effects only decorate. A Modal-hosted view whose visibility depended on an
  effect-started reanimated animation opened invisible (touches landed, nothing drew) once the
  React Compiler memoized it — verified on the emulator, so don't reintroduce that shape.
  Press feedback is a 110ms timing. Bounded lists that may overflow use `<ScrollArea>`, whose top/bottom
  edge fades where there is more — inside a sheet use `<ScrollArea inSheet>`.
  `<Sheet>` (the one overlay that starts closed) and the `Switch`: `src/components/AGENTS.md`.
- **No overscroll stretch** (`overScrollMode="never"` on every scroller: `Screen`, `ScrollArea`,
  `ScrollRow`, the FlashLists, the reorderable lists, the session's): while Android 12+'s stretch
  relaxes it takes the next touch, so a swipe on a strip right after a vertical scroll, or a field
  tapped right after reaching the bottom of a sheet, did nothing (reproduced on the emulator,
  2026-11-24). A touch during a fling still only stops it — the platform's rule.
- **Two units.** `settings.units` is app-wide (body weight, goals, check-ins, a calculator's body numbers) and
  rides the account profile; `settings.equipmentUnits` is the gym's — sets, plates, bars,
  dumbbells, stacks and every number measured on them (volume, e1RM, trends, session cards) —
  read through `useEquipmentUnits` / `settings.getEquipmentUnits()`, falling back to the
  app-wide unit until chosen. The session's kg/lb toggle writes the equipment unit only. It is a
  DEVICE setting: syncing it needs a profile field on the web side first.
  How the calculators follow both: `src/features/calculators/AGENTS.md`.
- **Dates** render through `useDateFormat()` (user preset in Settings), never `toLocaleDateString`
  in a screen. Storage keys stay 'YYYY-MM-DD'.
- **Numbers** render through `useNumberFormat()` (`lib/number-format.ts`), never `String(n)`,
  `toFixed` or `toLocaleString` in a screen: thousands grouped from 1,000 and the decimal separator
  of the lifter's format, a device setting beside the date preset — 'system' or "1,234.5" /
  "1.234,5" / "1 234,5" (a no-break space), where 'system' writes "1,234.5" in both languages
  (Mexico's convention, like the es-MX dates: "23.000" reads as 23 there). Rounding stays the
  caller's; a change is signed `+` / `−` and a zero carries no sign. A pure helper that writes a
  number takes the style as a REQUIRED argument (`weightText(kg, unit, style)`, `describeLoad`,
  `setText` — as `effortWords` takes the mode), and a number handed to `t` is written by the same
  rules (`interpolate`) — a year or an id goes in as a string, and the slots that name
  something written (`version`, `year`, `id`, `code`, `date`, `time`, `day`, `when`) take strings
  only (`TVars`: a number there is a type error). Numbers listed together are never
  comma-joined, since a decimal comma reads as one: a side's plates are summed ("2×(20 + 2.5)",
  `describeLoad`), a session's reps split by "/" ("6/6/5"), and a plain list of whole numbers (an
  import's unreadable rows) takes `listSeparator` — ", " where the decimal is a point, "; " where
  it is a comma. The compact "23.4k" (`compact`) is
  only for a tight spot — a Metrics tile (today's steps) and a chart's axis; a
  readout, a sentence or a list line writes the whole number. A text field never groups: a draft
  stays machine text, and a `decimal-pad` field (`Input`, `SetInput`, the picker field) writes the
  style's decimal separator over whatever it holds (`fieldText`) — `parseDecimal` reads either
  back. The provider holds the format, so a switch re-renders behind the same overlay as a
  language switch; headless surfaces (the widget, calendar titles) read the stored one (`tFor`'s
  default, `storedNumberStyle`). Exported files keep machine numbers and stored strings (a kept
  calculator result) stay as stored.
- **Section headers** are `<SectionLabel label hint>`, never a hand-rolled copy; the hint always
  stacks below the label (a label + hint on one `justify-between` row overflows in ES). The
  title is `SECTION_TITLE` (`typography.ts`: 20 dp bold ink-50, a step under the page's 28 and
  over a card's title), wrapping, capped at `CONTROL_FONT_SCALE` like the page title; the hint is
  `LEAD_TEXT`, never capped; `mt-9` above unless the caller sets its own, or a hairline in
  that room (`rule`) where the section before ends on the bare page (owner's request,
  2026-12-21; when and when not: `src/components/AGENTS.md`, "Ruled sections"). Owner's call,
  2026-12-01: the 10.5 dp mono uppercase label was too small to read or to tell one section
  from the next. It heads a SECTION: a field's name inside a card is the field's `label`
  (`FieldLabel`). The hint clamps at three lines with a measured "Read more".
- **Text colour is a role, never taste** (owner's call, 2026-12-02: grey on black made every
  section's copy read as if it did not matter). Grey is for secondary DATA; anything read as a
  sentence is light. One ink per role, named in `components/ui/typography.ts`: titles and the
  number being read ink-50 (`LARGE_TITLE`, `SECTION_TITLE`, `CARD_TITLE`, `ITEM_TITLE`,
  `VALUE_TEXT`), body copy ink-200 (`BODY_TEXT`), what a page, section or card is for and a
  field's or stat's name ink-300 (`LEAD_TEXT`, `HINT_TEXT`, `LABEL_TEXT`), meta fragments ink-400
  (`META_TEXT`: a date, a unit, a count, a caption), ink-500 only for disabled, a state (a future
  day, a set not yet reached) or decoration. A sentence is never below ink-300. Use the
  constant where its classes fit; a size of its own keeps its size and takes the role's ink:
  `src/components/AGENTS.md`.
- **Lists and stat rows**: a long list is a `FlashList` that IS the scroller, and a row of `<Stat>`
  shrinks, never wraps, three at most: `src/components/AGENTS.md`.
- **No placeholders.** A field's name is its `label` (or an `accessibilityLabel` when a section
  label above names it) and guidance or an example is its `hint`, which wraps — `Input`'s type has
  no `placeholder` (owner's call 2026-11-21: placeholders clipped, in Spanish above all). The one
  exception is a search field: `search="Search exercises"` draws the magnifier and the short
  placeholder, which is also its spoken name. **Nor does any other control draw stand-in text
  while empty** (owner's report 2026-12-01: "Pick the load" in the weight field was never fully
  shown): an empty control is an empty box.
  Which controls the 2026-12-01 sweep cleared: `src/components/AGENTS.md`.
  A "—" that READS a value — a stat with no data, an unset `Stepper`, the effort chip's dash — is a value, not a
  placeholder, and stays. No marquee: moving text is unreadable and ignores reduced motion.
- **Text on any device**: never a hard `h-*` on a container that holds text (use `min-h-*` and let
  it grow — ES copy runs ~20% longer than EN and phones differ in font/display scale). One-line
  labels clamp with `numberOfLines={1}`; body copy that may overflow uses `<ClampedText>` (measured
  "Read more", expands or navigates); tappable knowledge is a `<TextLink>` (lime underline, same
  look as markdown links), and "Read more" never is: it is a `<ReadMoreButton>` (a plus, no
  underline; `src/components/AGENTS.md`). Controls cap the OS font multiplier with
  `maxFontSizeMultiplier={CONTROL_FONT_SCALE}` (`components/ui/typography.ts`); body copy never.
- **A plain `View` that dims and holds children is `collapsable={false}`.** An opacity flipping
  between 1 and below 1 (`disabled ? 'opacity-40' : ''`) starts and stops the view being a stacking
  context, and Fabric then re-hosts its children between it and its parent. When other views
  change in the same commit, Android's mount layer can insert a child before removing it:
  "addViewAt … The specified child already has a parent", a hard crash (2026-11-17: the
  `SegmentedControl` track on the progress camera, dimmed while Retake/Use showed, crashed every
  "Use photo" — reproduced on the emulator, fixed by the prop, `SegmentedControl.test.tsx` guards
  it). A `Pressable` is safe (it is `accessible`, always a stacking context), and so is a view that
  clips (`overflow-hidden`). Wrappers that only lay out may collapse freely.
- **Accessibility** (audited 2026-11-09, mirrored on metrifitness.com). Selected text sits on lime at
  40 % (`TEXT_SELECTION`, spread on every TextInput through `useTheme().textSelection`; Android
  also gets an opaque caret and handles): the opaque lime made selected text 1.16:1. `ink-400`
  is 136 136 146 and `ink-500` 124 124 134 so muted copy reads ≥ 4.5:1 on ink-900 (`global.css`
  and metrifitness.com's tokens carry the same values). Under a screen reader a `<HoldButton>` ARMS on
  the first activation and fires on a second within 4 s — a TalkBack double-tap is a click, not a
  hold. State is never colour alone: session chips carry a glyph, the calendar strikes a missed
  day and outlines a rest day, the week strip uses shapes. Controls reach 44 dp (size or
  hitSlop). **NativeWind's rem is 14 dp here** (its metro `inlineRem` default), so the SPACING
  scale is NOT Tailwind's ×16: spacing `10`/`11`/`12` are pinned to exactly 40/44/48 dp in
  `tailwind.config.js` (`tailwind-config.test.ts` guards it) — `min-h-11` is the 44 dp floor —
  and every other step stays rem-based ×14 (`h-9` = 31.5, `h-8` = 28, `p-5` = 17.5). TYPE is
  not rem (owner's report, 2026-12-21: `text-xs` drew 10.5 dp and `text-sm` 12.25, so title,
  lead and hint blurred together): `text-*` and `leading-*` are pinned to Tailwind's nominal px
  (`text-xs` 12/16, `text-sm` 14/20, `text-base` 16/24), and the roles read page 28 · section
  20 · card 16 · item 15 · body 15/23 · lead 14/21 · hint 13/19 · label and meta 12
  (`src/components/AGENTS.md`, "The text hierarchy"). A comment quoting dp must say the real
  number. Toasts, the confirmations that are not toasted (Editors), a
  logged set, rest over, each ± step and a kept preset are announced (`announce` in `lib/announce.ts`, the ONE
  caller of `announceForAccessibility` — ESLint refuses another; never a live region on ticking
  text). Functional progress (the
  hold fill, countdowns) uses `ReduceMotion.Never`; decoration follows the system setting.
- **Touch feedback** goes through `lib/haptics.ts` — the only module importing `expo-haptics`. A
  screen names a cue (`haptic('confirm')`; the set is `HapticCue`), never a vibration.
  Where each cue fires and how Android plays it: `src/components/AGENTS.md`.
  Never on navigation, scrolling or keystrokes.
- **Weekdays are expo-numbered (1=Sun…7=Sat)** in every column and API (`workout_days.weekday`,
  `user_programs.training_weekdays`, notification schedules, `WeekdayChips`); Monday-first display
  order comes only from `DAY_ORDER` in `features/training/labels.ts`.
- **External URLs go through `openExternal`** (`lib/open-external.ts`): a web page, a `mailto:`,
  the APK download. It swallows the OS refusal (no browser, an unhandled scheme) on purpose —
  environmental, never a `captureError`. Notification deep links are the other path (`src/features/notifications/AGENTS.md`).
  "Near you" links are links out too: `src/features/AGENTS.md`.

## Commits & release

- Conventional Commits (commitlint); husky runs lint-staged pre-commit and `bun run ci` pre-push.
- **Native vs JS-only dependencies**: a native module (e.g. `react-native-view-shot`,
  `expo-sharing`, `react-native-notify-kit`, `expo-audio`, `expo-blur`, `react-native-health-connect`,
  `expo-haptics`, `expo-quick-actions`, `expo-calendar`, `expo-local-authentication`,
  `expo-camera`, `expo-print`, `expo-video`, `react-native-enriched-markdown`, `expo-mlkit-ocr` —
  the label scan's on-device text recognition, `src/features/nutrition/AGENTS.md`) changes the
  `runtimeVersion` fingerprint → needs a new APK; JS-only
  libs (`react-native-reorderable-list` — patched through bun's `patchedDependencies`
  (`patches/`: the autoscroll speed by depth, its source and both builds), JS only, so the patch
  ships over OTA too — `sql.js`, `react-native-body-highlighter` and
  `react-native-qrcode-svg` — both draw on the `react-native-svg` already bundled — `victory-native`
  on the bundled Skia, `@shopify/flash-list` v2, `fflate`) ship over OTA. Dev-only tools (`jest-expo`,
  Testing Library, `expo-atlas`) never reach the app. Nobody picks: each release is an APK or an
  OTA update by its fingerprint (CI decides), and OTA updates ship only with a release, never on
  a push to main.
  Why Skia and the markdown renderer sit in `trustedDependencies`: `.github/AGENTS.md`.
- The APK ships arm ABIs only (`expo-build-properties` → `buildArchs`) with R8 minification on;
  resource shrinking stays OFF (it cannot see `res/raw` sounds or images resolved by name). R8
  breakage only shows in a release build: smoke-test an EAS preview APK after any native change.
- **React Native's feature flags** are set in `plugins/react-native-flags.js` (MainApplication,
  right after `loadReactNative`; owner's report 2026-12-03, Sentry METRI-MOBILE-B: a native crash
  when a text field connected to the keyboard, since every scroll view around it answered
  Android's focus search by walking a shadow tree a JS commit could free). It turns on RN 0.86's
  own fix (`fixFindShadowNodeByTagRaceCondition`, the only path from 0.87) and turns off the
  clipped-element focus search nothing here needs (no `removeClippedSubviews`). No screen-side
  guard can stand in for it: every field sits in a scroll view. Native, so a change is an APK; it
  writes nothing once React Native no longer declares the flag — delete it then.
- Versions (`package.json`, `CHANGELOG.md`, `app.json → expo.version`) are release-please's; never
  bump by hand.
- The workflows, the EAS build, the OTA channel, the `runtimeVersion` fingerprint,
  `app.config.ts`'s API URL and the release contract: `.github/AGENTS.md`.
