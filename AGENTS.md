# AGENTS.md

**metri**: offline-first workout, food and body tracker. Expo, React Native, TypeScript strict, Bun.
Native modules, so it runs on a **development build**, never Expo Go.

This file holds what every change must respect. The rest is behind a pointer. `(owner)` marks a
product decision, reversed only on the owner's word. `(ADR 0012)` names the file in `docs/adr/` that
holds the why: read it before changing or working around what it marks.

## What this is

- **Accounts are optional.** `users.authKind` is `local` (device only) or `remote` (a Better Auth
  mirror). Signing in ADOPTS the local row under the same id (`adoptLocalUser`): one person, one row
  (ADR 0004).
- **Local users never reach metri's server**, with one exception (owner; ADR 0013): the opt-in online
  food search (`docs/nutrition.md`, "Online food search"), which sends the search words,
  the app's language and a picked food's id, with no account data, session or cookie. A second
  exception is a new owner's call.
- **The core works offline for everyone.** What reaches the internet is opt-in, one feature at a
  time: `docs/small-features.md`, "Online features".
- **Nobody is ever gated out of their own data.** Export and import are unconditional; sync is the
  only paid capability.
- **Scoped means scoped**: a module's import validates and writes only its own tables, whatever the
  file holds, and its export holds only them. **No import writes before its review** (owner): the
  lifter sees what lands, what is already here and what cannot be read, then presses Import.
- **Premium is a work in progress and sync is paused** (owner): `/plan` says there is nothing to
  request yet, and offers no email or link. An account is deleted only through metrifitness.com's
  contact page, never a public issue (it would show the email).

## Read before touching

**No doc loads by itself. Before the first edit in an area, read its row's doc.** `src/features/<area>/` is
`docs/<area>.md`, save `plan` (import-export), `docs` and `explore` (guides), `health` (metrics), and
`app-lock`, `online` and `manuals` (small-features). A folder with no doc explains itself in its comments. Any
screen also needs `docs/ui.md`.

| Touching                                                                              | Read                                               |
| ------------------------------------------------------------------------------------- | -------------------------------------------------- |
| **anything the lifter sees or reads**: a screen, form, string, colour, number or date | [`docs/ui.md`](docs/ui.md)                         |
| a primitive in `components/`: sheets, dialogs, keyboard, type, charts                 | [`docs/components.md`](docs/components.md)         |
| programs, sessions, sets, load, effort, records, injuries, analytics                  | [`docs/training.md`](docs/training.md)             |
| food search, diary, water, recipes, food import, reports                              | [`docs/nutrition.md`](docs/nutrition.md)           |
| weigh-ins, tape, phases, planning a cut                                               | [`docs/body.md`](docs/body.md)                     |
| progress photos, the camera, compare                                                  | [`docs/photos.md`](docs/photos.md)                 |
| any export, import, backup or program QR; a new `EXPORT_VERSION`                      | [`docs/import-export.md`](docs/import-export.md)   |
| a synced table or column, a delete of one, the engine                                 | [`docs/sync.md`](docs/sync.md)                     |
| sign-in, refusals, cooldowns                                                          | [`docs/auth.md`](docs/auth.md)                     |
| notifications, the rest timer, reminders                                              | [`docs/notifications.md`](docs/notifications.md)   |
| guides, markdown, links into them, Guides & tools                                     | [`docs/guides.md`](docs/guides.md)                 |
| calculators                                                                           | [`docs/calculators.md`](docs/calculators.md)       |
| the Home tab                                                                          | [`docs/home.md`](docs/home.md)                     |
| the bell and its notes                                                                | [`docs/inbox.md`](docs/inbox.md)                   |
| the Metrics tab, Health Connect                                                       | [`docs/metrics.md`](docs/metrics.md)               |
| the timeline                                                                          | [`docs/timeline.md`](docs/timeline.md)             |
| month and year highlights                                                             | [`docs/highlights.md`](docs/highlights.md)         |
| share cards                                                                           | [`docs/share.md`](docs/share.md)                   |
| PDFs                                                                                  | [`docs/print.md`](docs/print.md)                   |
| the privacy lock, an online feature, a section's "?" manual                           | [`docs/small-features.md`](docs/small-features.md) |
| CI, EAS, OTA, the fingerprint                                                         | [`docs/releases.md`](docs/releases.md)             |
| a name for a concept (an id, copy, a test, an issue)                                  | [`GLOSSARY.md`](GLOSSARY.md)                       |
| a choice that looks odd, or a rule marked `(ADR …)`, before changing it               | [`docs/adr`](docs/adr)                             |

### Where a fact lives

**The code is the source of truth.** What a module does and why goes in its comment, beside the thing that
would make it wrong. Numbers, layouts, file lists and prop names stay in the code. The rest has one home
each, and everywhere else points:

- **`docs/<area>.md`**: an area's rules that reading its code can't tell you. An owner's decision, a rule
  that spans files, a contract with the web repo or stored data, a trap that cost an incident. What only
  some of that work needs goes in `docs/<area>/<topic>.md`, named by the area's doc with when to read it.
- **`docs/adr`**: why we made a choice that is hard to reverse. The area's doc states the rule and marks it.
- **`GLOSSARY.md`**: what a word means.
- **The issue tracker**: a plan (`docs/agents/issue-tracker.md`). A doc says what is true now.

A new area's doc gets a row above. The root's `AGENTS.md` and `CLAUDE.md` are the only ones: never add one in a
subfolder (owner). `src/test/agent-docs.test.ts` fails on a pointer that leads nowhere. `README.md` and
`README.es.md` are for people: change them together.

## Working here

- Gates: `bun run verify` while working; `bun run ci` adds the secret scan and expo-doctor, and runs
  on pre-push. A knip or `i18n:check` finding fails them: delete the dead code or the orphaned key.
- **Two test runners, split by extension.** `*.test.ts` is vitest on node: pure logic, or repos on
  `src/test/sqlite.ts` with `@/db/client` and `@/lib/crypto` mocked. `*.test.tsx` is Jest: components
  through `renderWithProviders`. A screen's test lives in `src/test/screens/` (Expo Router would read
  it as a route).
- In a `.test.tsx`: import globals from `@jest/globals` (global types would leak into vitest), set the
  locale you assert on, await `render` and `fireEvent`, and mock a feature module that binds a native
  one at import. Shared native stubs are in `jest.setup.ts`.
- Typed routes are generated: after adding or renaming a route run `bun start` once, or typecheck
  fails on the stale cache.
- Every production bug fix ships with the test that would have caught it.
- Generated, never hand-edited: `src/db/migrations/` (`bun run db:generate`), the food data
  (`scripts/build-foods.ts`, `scripts/build-off-mx.ts`), the guides (`scripts/sync-docs.ts`).

## Architecture invariants

- **SQLite is the source of truth and drives the UI** through live queries: no store library
  (ADR 0001). MMKV (`lib/storage.ts`) holds only small settings, flags and bookmarks.
- **`useLiveQuery` comes from `@/db/useLiveQuery`, and its deps are load-bearing.** The query re-binds
  only when they change, so a screen mounted before auth resolves stays bound to `userId: ''` and
  reads nothing. A writer acting on that empty read loses data.
- **No credential material on the device.** `users` is an identity mirror, its email server-owned and
  read-only here (a diverged one duplicates the row).
- **Gate entitlements with `can(plan, feature)`**, never by comparing the plan.
- **Privacy claims are code.** Photos, clips and reminders leave the phone only when the lifter shares
  or exports them. A change to sync, telemetry, sharing or an online feature changes
  `features/legal/content.ts` with it.
- **Telemetry carries the account id only**, and no query string in a breadcrumb or span: a search's
  URL holds the lifter's words (`telemetry-scrub.ts`).
- **Telemetry is for surprises only.** An expected refusal is an answer and never reaches
  `captureError`: rejected credentials (4xx), a dismissed share sheet, a paused sync, anything
  `isNetworkFailure` matches. A new call site that can meet one adds its guard. What the lifter sees
  is a translated message, never a raw server string.
- **Files leave through `shareFile` and arrive through the document picker**, both behind
  `<BlockingOverlay>`; never `Share.share` with a message. `shared` is no proof a file left (Android
  resolves it on back), so nothing confirms a share.
- **External URLs go through `openExternal`**, which swallows the OS refusal on purpose.

## Code conventions

- **ESLint holds what a machine can** (`eslint.config.js`): arrow functions, tokens over hex, the one way
  into each native module, `parseJson` for stored JSON. A new mechanical rule goes there, not in a doc.
- Default-export screens as a named const.
- Imports use `@/` and `@/assets/*`; shared primitives come from the `@/components/ui` barrel, icons
  from the `@/components/icons` barrel (add a mapping there).
- `.svg` and `.sql` imports depend on the Metro and Babel config; keep it.
- **Weekdays are expo-numbered, 1 = Sunday to 7 = Saturday**, in every column and API. Monday-first
  order comes only from `DAY_ORDER`.

## Commits & release

- Conventional Commits. release-please owns every version and `CHANGELOG.md`.
- **A native module changes the `runtimeVersion` fingerprint and needs a new APK; JS ships over OTA**
  (ADR 0003). CI decides by the fingerprint, and an OTA leaves only with a release.
- R8 runs and resource shrinking stays off (it cannot see sounds and images resolved by name). R8
  breakage shows only in a release build: smoke-test a preview APK after a native change.
- `plugins/react-native-flags.js` works around a native text-field crash; delete it once React Native
  no longer declares the flag.
- `patches/` patches the reorderable list in its source and both builds; keep the three equal.

## Agent skills

### Issue tracker

Local markdown in `.scratch/` (git-ignored) or GitHub Issues (public): **ask the dev which, once per
feature**. Before grilling, speccing, ticketing or picking up a feature, read
[`docs/agents/issue-tracker.md`](docs/agents/issue-tracker.md) and the feature's `.scratch/<feature>/state.md`.
Keep that file current after every round, so any session can continue.

### Triage labels

The five default roles, each label named as its role. See [`docs/agents/triage-labels.md`](docs/agents/triage-labels.md).

### Domain docs

Single-context: `GLOSSARY.md` and `docs/adr/` at the root. See [`docs/agents/domain.md`](docs/agents/domain.md).
