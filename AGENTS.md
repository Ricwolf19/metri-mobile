# AGENTS.md

**metri**: offline-first workout, food and body tracker. Expo, React Native, TypeScript strict, Bun.
Native modules, so it runs on a **development build**, never Expo Go.

**The code is the primary source.** Read the module for structure, names, values and layout; these
docs hold only what it cannot tell you: decisions, contracts, promises and traps. `(owner)` marks a
product decision, reversed only on the owner's word.

## What this is

- **Accounts are optional.** `users.authKind` is `local` (device only) or `remote` (a Better Auth
  mirror). Signing in ADOPTS the local row under the same id (`adoptLocalUser`): one person, one row.
- **Local users never reach metri's server**, with one exception (owner): the opt-in online food
  search (`src/features/nutrition/AGENTS.md`, "Online food search"), which sends the search
  words, the app's language and a picked food's id, with no account data, session or cookie. A second exception is a new owner's call.
- **The core works offline for everyone.** What reaches the internet is opt-in, one feature at a
  time: `src/features/AGENTS.md`, "Online features".
- **Nobody is ever gated out of their own data.** Export and import are unconditional; sync is the
  only paid capability.
- **Scoped means scoped**: a module's import validates and writes only its own tables, whatever the
  file holds, and its export holds only them. **No import writes before its review** (owner): the
  lifter sees what lands, what is already here and what cannot be read, then presses Import.
- **Premium is a work in progress and sync is paused** (owner): `/plan` says there is nothing to
  request yet, and offers no email or link. An account is deleted only through metrifitness.com's
  contact page, never a public issue (it would show the email).

## Where the rules live

Read the area's file before changing it. A nested `CLAUDE.md` holds one line, `@AGENTS.md`.

| Working on                                                           | Read                                   |
| -------------------------------------------------------------------- | -------------------------------------- |
| Programs, sessions, sets, load, effort, records, injuries, analytics | `src/features/training/AGENTS.md`      |
| Food search, diary, water, recipes, food import, reports             | `src/features/nutrition/AGENTS.md`     |
| Weigh-ins, tape, phases, planning a cut                              | `src/features/body/AGENTS.md`          |
| Progress photos, the camera, compare                                 | `src/features/photos/AGENTS.md`        |
| Any export, import, backup or program QR; a new `EXPORT_VERSION`     | `src/features/plan/AGENTS.md`          |
| A synced table or column, a delete of one, the engine                | `src/features/sync/AGENTS.md`          |
| Sign-in, refusals, cooldowns                                         | `src/features/auth/AGENTS.md`          |
| Notifications, the rest timer, reminders                             | `src/features/notifications/AGENTS.md` |
| Guides, markdown, links into them                                    | `src/features/docs/AGENTS.md`          |
| Calculators                                                          | `src/features/calculators/AGENTS.md`   |
| The Home tab                                                         | `src/features/home/AGENTS.md`          |
| The bell and its notes                                               | `src/features/inbox/AGENTS.md`         |
| The Metrics tab, Health Connect                                      | `src/features/metrics/AGENTS.md`       |
| The timeline                                                         | `src/features/timeline/AGENTS.md`      |
| Month and year highlights                                            | `src/features/highlights/AGENTS.md`    |
| Share cards                                                          | `src/features/share/AGENTS.md`         |
| PDFs                                                                 | `src/features/print/AGENTS.md`         |
| Widget, shortcuts, calendar mirror, privacy lock, updates, manuals   | `src/features/AGENTS.md`               |
| Anything in `components/`: sheets, dialogs, keyboard, type, charts   | `src/components/AGENTS.md`             |
| CI, EAS, OTA, the fingerprint                                        | `.github/AGENTS.md`                    |

`README.md` and `README.es.md` are the presentation card; change both together.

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
- Every production bug fix ships with the test that would have caught it.
- Typed routes are generated: after adding or renaming a route run `bun start` once, or typecheck
  fails on the stale cache.
- Generated, never hand-edited: `src/db/migrations/` (`bun run db:generate`), the food data
  (`scripts/build-foods.ts`, `scripts/build-off-mx.ts`), the guides (`scripts/sync-docs.ts`).

## Architecture invariants

- **SQLite is the source of truth and drives the UI** through live queries: no store library. MMKV
  (`lib/storage.ts`) holds only small settings, flags and bookmarks.
- **`useLiveQuery` comes from `@/db/useLiveQuery`, and its deps are load-bearing.** The query re-binds
  only when they change, so a screen mounted before auth resolves stays bound to `userId: ''` and
  reads nothing. A writer acting on that empty read loses data.
- **Stored JSON goes through `parseJson` / `parseJsonArray`**: MMKV values outlive the shape that
  wrote them, and one throw takes its whole loop down.
- **No credential material on the device.** `users` is an identity mirror, its email server-owned and
  read-only here (a diverged one duplicates the row).
- **Gate entitlements with `can(plan, feature)`**, never by comparing the plan.
- **Privacy claims are code.** Photos, clips and reminders leave the phone only when the lifter shares
  or exports them. A change to sync, telemetry, sharing or an online feature changes
  `features/legal/content.ts` with it.
- **Sentry is reached only through `lib/telemetry.ts`**: account id only, and no query string in a
  breadcrumb or span (a search's URL holds the lifter's words, `telemetry-scrub.ts`).
- **Telemetry is for surprises only.** An expected refusal is an answer and never reaches
  `captureError`: rejected credentials (4xx), a dismissed share sheet, a paused sync, anything
  `isNetworkFailure` matches. A new call site that can meet one adds its guard. What the lifter sees
  is a translated message, never a raw server string.
- **Files leave through `shareFile` and arrive through the document picker**, both behind
  `<BlockingOverlay>`; never `Share.share` with a message. `shared` is no proof a file left (Android
  resolves it on back), so nothing confirms a share.
- **External URLs go through `openExternal`**, which swallows the OS refusal on purpose.
- **Leave a nested screen for a tab with `router.dismissTo`**: `replace` at the root pushes a second
  `(tabs)` tree.
- **Inactive tabs freeze by `freezeOnBlur`**; never turn on the global `enableFreeze`.

## Code conventions

- Arrow functions everywhere (ESLint). Default-export screens as a named const.
- Imports use `@/` and `@/assets/*`; shared primitives come from the `@/components/ui` barrel, icons
  from the `@/components/icons` barrel (add a mapping there).
- `.svg` and `.sql` imports depend on the Metro and Babel config; keep it.
- **Weekdays are expo-numbered, 1 = Sunday to 7 = Saturday**, in every column and API. Monday-first
  order comes only from `DAY_ORDER`.
- Reanimated under React Compiler: write `.value` only in effects or module-scope factories, before
  `useAnimatedStyle` captures it.

### i18n and copy

- Flat dotted keys in BOTH `src/i18n/en.ts` and `es.ts`; Spanish is natural Mexican Spanish and runs
  about 20 % longer.
- **One idea per sentence** (owner). A colon only introduces a list or a definition. No semicolons, no
  dash asides, "For example, …" rather than "e.g.". "Optional." is its own sentence. A fragment takes
  no full stop. A sentence never starts with a lowercase brand name.

### Colour

- NativeWind tokens, never raw hex. One dark table, `theme/tokens.ts`; accent text is `text-accent`,
  accent fills `bg-lime-400`; icon colours come from `useTheme()` or `tokenHex`.
- Hex is allowed only where colour is data or output: `BarGraphic.tsx` (plates),
  `components/ui/share/palette.ts` (PNG), `features/print/palette.ts` (paper),
  `features/plan/qr-colors.ts` (a camera needs the contrast).
- Lime is selection and active state; `info` (sky) is informational only.
- **Text colour is a role, never taste** (owner): use the constants in `components/ui/typography.ts`.
  Grey is for secondary data; a sentence is never below ink-300.
- State is never colour alone: a glyph or a word rides with it.

### Numbers, dates, units

- Dates render through `useDateFormat()`; stored keys stay `YYYY-MM-DD`.
- Numbers render through `useNumberFormat()`. A pure helper takes the style as a REQUIRED argument. A
  year, id or version goes to `t` as a string. Fields and exports keep machine numbers;
  `parseDecimal` reads either separator. Never comma-join numbers (a decimal comma reads as one).
- **Two units.** `settings.units` is the person's (weight, goals, check-ins) and rides the account.
  `settings.equipmentUnits` is the gym's (plates, sets, volume, e1RM), read through
  `useEquipmentUnits`; it is a device setting, and the session's kg/lb toggle writes only it.

### Forms

- react-hook-form through `@/components/form`: `useSaveForm`, the `Controlled*` fields, `submit` /
  `saveNow` for every press (a double tap wrote twice). An edit form takes its row as `defaultValues`
  once; a new row is a `reset` from the event that loads it, never an effect.
- Nothing writes on keystroke. Set rows, calculators and searches are inputs, not forms.
- A sheet's form is its own component keyed by `useOpenKey(visible)`, saved by the header's ✓.
- **No placeholders** (owner), and no stand-in text in any empty control: a `label` names the field,
  a `hint` guides. A search field's `search` is the one exception. A "—" that reads a value stays.

### Editors

- Buffer a draft, persist structure (add, delete, reorder) at once, guard leaving with
  `useUnsavedGuard`. An irreversible action is a `<HoldButton>`.
- **A toast only tells what the screen can't show** (owner). A change the screen already shows is
  spoken with `announce`, the only caller of the accessibility announcer.
- A synchronous transition or bulk write runs in `useBlockingTask` behind `<BlockingOverlay>`, never
  in the tick of the state change (the heavy commit freezes the spinner).

### Screens

- **Four tabs: Home, Train, Metrics, Nutrition** (owner); the guides are the header's book. Navigation
  bars never hide on scroll (owner).
- A tab renders in `<TabScreen>`; a nested screen passes `<TopBar>` as `Screen`'s `header`, with a
  sentence about the page in a `<ScreenLead>`. A guide's page is the one exception (its own heading).
- The docked `TabBar` sits in layout, so a tab reserves no room for it.
- Sync shows on screen only as `SyncLine`, silent in every calm state. Offline is a separate sign, the
  badge on the header's gear.
- While a session runs, every other screen shows the session bar.
- Section headers are `<SectionLabel>`. A long list is a `FlashList` that IS the scroller. A strip of
  badges scrolls (`<BadgeRow>`, `<ChipRow>`), never wraps.
- Every scroller sets `overScrollMode="never"`: Android's stretch swallows the next touch.

### Overlays

- One backdrop, `<Scrim>`; sheets are `<Sheet>`. No third-party sheet: `@gorhom/bottom-sheet` opened
  invisible on devices.
- `<BlockingOverlay>` is a solid surface in a `Modal`: translucent showed the screen mid-render, and
  an absolute child of a scroller drifts off centre.

### Motion

- No springs, no bounce. **A view's resting state is visible with no animation running**: shared values
  start at the shown position. An overlay that waited on an effect to appear opened invisible once
  React Compiler memoised it.
- Functional progress (a hold's fill, a countdown) ignores reduce-motion; decoration follows it.

### Text and accessibility

- Text containers take `min-h-*`, never `h-*`. Controls cap the font multiplier at
  `CONTROL_FONT_SCALE`; body copy never does.
- **NativeWind's rem is 14 dp here**: spacing 10/11/12 are pinned to 40/44/48 dp and other steps are
  ×14 (`p-5` is 17.5), while `text-*` is pinned to nominal px. Quote real dp in comments.
- Controls reach 44 dp by size or `hitSlop`. A tick is never a live region.
- **A plain `View` that toggles its opacity and holds children is `collapsable={false}`**: Fabric
  re-hosts its children mid-commit and Android crashes with "child already has a parent".
- Vibration goes through `haptic(cue)` in `lib/haptics.ts`; never on navigation, scroll or keystroke.

## Commits & release

- Conventional Commits. release-please owns every version and `CHANGELOG.md`.
- **A native module changes the `runtimeVersion` fingerprint and needs a new APK; JS ships over OTA.**
  CI decides by the fingerprint, and an OTA leaves only with a release.
- R8 runs and resource shrinking stays off (it cannot see sounds and images resolved by name). R8
  breakage shows only in a release build: smoke-test a preview APK after a native change.
- `plugins/react-native-flags.js` works around a native text-field crash; delete it once React Native
  no longer declares the flag.
- `patches/` patches the reorderable list in its source and both builds; keep the three equal.
