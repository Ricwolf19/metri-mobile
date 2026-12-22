# Smaller feature modules (`src/features/`)

Read with the root `AGENTS.md`. The larger features keep an `AGENTS.md` of their own (the root's
index lists them); these modules are each too small for one.

## The widget (`widget/`)

- **The widget** (Android only, `features/widget/`) draws a snapshot built by `computeWidgetSnapshot`
  — the workout in progress (from the notification's MMKV record) or the split up next
  (`nextPendingSplit`, the Train tab's rule), six months of finished sessions, the current week
  Monday-first in the adherence colours (`dayVisual`, hex resolved from `THEME_VARS`) — with
  its copy resolved through `tFor(resolveLocale())`, since a headless render has no provider.
  It refreshes on mount, foreground and BACKGROUND (`useWidgetSync`). "Mark today" shows only
  while today is unmarked and no workout is open, and the headless handler re-checks both: a
  stale render must never overwrite a rest or missed day.

## App-icon shortcuts (`quick-actions/`)

- **App-icon shortcuts** (`features/quick-actions/`, `expo-quick-actions`): Train (the Train tab —
  the one Start, and a session under way reopens from there), Check-in, Log food, Progress photo.
  `useQuickActions` lives in the TABS layout (the navigator is up and a lifter exists; the root
  layout would navigate before either) and sets them only for an onboarded user, clearing them
  otherwise; titles come from the dictionaries and are re-set on a language change. A delivered
  action routes by its id through our own table (`quickActionHref`), never by a payload href, and
  the cold-start action is consumed once. Ids are kept by the OS between launches: never rename one.
  Android draws the launcher icon on each (per-action icons need `androidIcons` in the plugin). A tab
  shortcut is switched to, never pushed (`isTabHref`): over a nested screen `dismissTo(href)`, on
  the tabs `navigate(href)` — a push from a screen stacked over the tabs mounted a second `(tabs)`
  tree.

## The phone-calendar mirror (`calendar/`)

- **The phone-calendar mirror** (`features/calendar/`, `sync.ts` the only module importing
  `expo-calendar`) is OPT-IN (`settings.calendarSync`, its switch on the notifications screen,
  outside the master switch — it is not a notification). It writes the ACTIVE enrollment's
  planned training days for the next `WEEKS_AHEAD` (4) weeks into a calendar metri creates for
  itself ("metri"; on Android a LOCAL-account calendar so no Google account syncs it), as
  ALL-DAY events with no alarms (owner's call, 2026-12-01: the training-time reminder whose hour
  it borrowed is gone, and a training day is a day). `allDayBounds` writes them the way each
  platform stores one: Android's provider keeps all-day events on UTC midnights (it snaps any
  other start to the UTC midnight before it, a day early east of Greenwich), iOS reads the local
  day. The pure `planSessions` assumes the plan keeps pace (this calendar week is the cursor's
  program week, each later one the next, rolling into the next phase) and the sync re-runs as the
  cursor really moves: `useCalendarSync` in the tabs layout on mount, on foreground and whenever
  the enrollment row changes. It DIFFS against what it wrote (`settings.calendarState`: the
  calendar id + each event's id and `date|all-day|title` key — the timed `date|minute|title` keys
  older builds wrote never match, so the first sync deletes those upcoming events and writes their
  days again all-day, never twice), keeps past events, and runs one reconcile at a time. It never reads
  another calendar's events — `getCalendars` only finds its own again after a reinstall. Turning
  it off deletes metri's calendar and everything in it. A refused permission is an answer: the
  switch stays off and says where access is granted.

## The privacy lock (`app-lock/`)

- **The privacy lock** (`features/app-lock/`, `lock.ts` the only module importing
  `expo-local-authentication`) is optional per section — progress photos (every `/progress*`
  route: the timeline, a check-in, the viewer, the camera, the gallery import, compare and share) and the
  profile/settings screen — chosen in settings
  (`PrivacyLockCard`); either switch flips only after a successful authentication, and on only
  when the phone has a screen lock at all. `<LockGate section>` wraps the screen: locked, it draws a
  SOLID surface and mounts NOTHING of the screen (no photo is read behind it), asks the OS once
  on arrival and offers Unlock after a cancel, and Back always works. The unlock is IN MEMORY:
  one success opens every locked section until the app goes to the background (never on iOS's
  'inactive', never during the prompt itself — Android's PIN screen is another activity), and a
  process start begins locked. A system screen metri opens over a private section (the photo pickers, the folder picker, the camera permission dialog, the share sheet) goes through `keepUnlockedWhile`: Android reports it as
  going to the background, and the relock unmounted the very screen waiting for the answer. Only
  the two booleans are stored; biometrics and PINs never reach
  metri. A phone whose screen lock was removed opens (removing one takes the old PIN, and a lock
  nothing can satisfy would shut the owner out).

## Online features (`online/`)

- **metri's core is offline; what reaches the internet for a lifter is OPT-IN, one feature at a
  time** (owner's call, 2026-12-10: metri recommends them, and says so). `ONLINE_FEATURES`
  (`online/features.ts`) lists each with its device switch (`SettingKeys`, absent until the
  lifter decides), the services it reaches BY NAME and how, everything it sends, and what stays
  on the phone; `useOnlineFeature(feature)` reads it live (`on`, `decided`). The first time a
  lifter meets a feature it shows an invite where it would act, opening its consent sheet
  (`OnlineConsentSheet`: why metri recommends it, the switch, what it reaches, what it sends);
  closing that sheet undecided records "off", so the invite stops asking, and Settings
  (`OnlineFeaturesCard`, after the privacy lock) holds the same switch and the same sheet. Off,
  nothing of it leaves the phone and it shows nothing beyond its invite. A local lifter may turn
  one on: it reaches the named third party straight from the phone, and metri's server only
  through the root's ONE exception (root, "What this is"): the food search's USDA FoodData
  Central path through metrifitness.com (which replaced FatSecret on 2026-12-21) is for every
  lifter, with or without an account, the words and a picked food's number alone, no session
  (owner's decision, 2026-12-21; `src/features/nutrition/AGENTS.md`, "Online food search"). A new
  feature that needs metri's server is a new owner's call, not a second exception taken for
  granted. Adding a feature means an entry
  here, its copy in both dictionaries, `legal/content.ts`'s "Online features" and the web's
  privacy policy in the same words; never a feature on by default, never a speculative one.
- **Being offline** is read once for every screen (`lib/useIsOffline.ts`, a shared
  `expo-network` listener; `lib/connectivity.ts` says offline only when the phone says so — an
  unknown is not offline). The tab header's badge (root, "Screens") and the online food search
  read it; nothing else gates on it.
- **The online food search** (the only feature for now): `src/features/nutrition/AGENTS.md`,
  "Online food search".

## The release check (`release/`)

- **Release check** (`features/release/`, accounts only): once a day `useAppUpdate` fetches
  metrifitness.com `/api/latest-version`, validates it (`parseLatestRelease`) and caches it in MMKV; a
  failure is silent. "Newer" is not "download an APK": `updateKind` sends a same-`runtimeVersion`
  release through OTA (stage, then "Restart to update") and only a runtime change to the APK. Each
  newer version gets ONE local notification (master switch + existing permission, never prompts;
  an OTA version is announced only once staged, so the tap lands on a card). Release emails are an
  account toggle mirrored by `pushProfile` (`releaseEmails`, server default on). Local users never
  fetch — they get the installed version and the language-aware web download link only.
  `features/release/ota.ts` is the only caller of expo-updates.
- **The update popup** (owner's call, 2026-12-02: professional, easy updates). An update is also
  offered ONCE as a popup when the app opens, never during a workout; the Home card stays as the
  reminder after "Later". `UpdatePrompt`, mounted on Home by `HomeUpdate` (one `useAppUpdate`
  feeds the popup and the card) beside the announcement and the Premium intro, asks the pure
  `updatePrompt` at every ARRIVAL — Home gaining focus, the app back in the foreground, an update
  landing while Home is in front — and offers, the restart first: a DOWNLOADED OTA update to
  every install, local ones too (expo-updates' own state through `usePendingUpdateId` in
  `ota.ts`: its launch check downloads for everyone, `stageOtaUpdate` for accounts) — "Update
  ready", Restart now (`reloadAsync` behind the `BlockingOverlay`; a refused reload toasts that
  the update applies at the next open) and Later; else a release that needs a new APK, accounts
  only (the release check) — "metri <version> is ready", Download (`downloadPageUrl(locale)`
  through `openExternal`, the web's download page in the app's language) and Later. Once per
  update id and per version (`release.updatePrompted`, `release.apkPrompted`, recorded as it
  shows; a version older than the last offered stays quiet, `isUnannounced`). It speaks only on a
  CALM Home: in front (focused — no other tab, no nested screen, so never mid-edit — with the app
  in the foreground), no workout open (`activeWorkoutQuery`, a stale one included: the tabs
  layout owns that moment), and nothing else up — a dialog (`useDialog().isOpen()`: there is one
  dialog at a time and `show` replaces it), a sheet (`anySheetOpen`), the announcement
  (`nextAnnouncement`) or the Premium intro (`premiumIntroDue`), each read through the rule that
  opens it. A blocked moment records nothing, so the update waits for the next foreground or
  Home focus. The dialog is the app's own (`useDialog().confirm`). The one local notification
  per version is unchanged.

## The demo seed (`dev/`)

- **Dev-only demo data**: `bun run dev:seed` (`scripts/dev-seed.ts`, `--ios` for the simulator)
  opens the deep link `metri://dev/seed`; the `src/app/dev/seed.tsx` screen (mounts under
  `__DEV__` only, redirects otherwise) wipes the user's training, body and diary rows, creates a
  local test lifter if the device has none, and writes three months through
  `features/dev/demo-seed.ts`. Its copy is not in the dictionaries on purpose.

## Near you (`nearby/`)

- Every link out goes through `openExternal` (root, "External URLs"). "Near you" (`features/nearby/`, a port of metrifitness.com's `lib/nearby.ts` plus `sporting-goods`)
  is one of these: a keyless Google Maps search (`mapsSearchUrl`) worded in the app's language,
  drawn as chips by `NearbyLinks` — no location permission, no request from the app, nothing
  counted (the web's `nearby_opened` event has no counterpart: telemetry is for surprises), so a
  local user may tap one like any link out. `legal/content.ts` says so under Permissions.

## Section manuals (`manuals/`)

- **A section that takes reading carries a manual** (owner's request, 2026-12-02, after
  metrifitness.com's ⓘ explainers on its analytics cards): a ghost "?" right after its title
  (`SectionLabel`'s `info`, `ManualButton`, 44 dp, named "How to read this: <section>") opens a
  sheet (`ManualSheet`, `PICKER_STOPS` with `openFull`, mounted on the first tap: a screen of its
  own once it runs past half, owner's call 2026-12-10, half from its chevron): the section's name, What it
  shows, How it is worked out (optional), How to read it (two to four short bullets), What to do
  with it, and the guide that goes deeper (the sheet closing first). The content is
  dictionary keys in a typed module beside each feature (`metrics/manuals.ts`,
  `nutrition/manuals.ts`, `training/manuals.ts` — the calendar's lives there and shows on Metrics —
  `body/`, `photos/`, `home/` and `highlights/manuals.ts`), `manual.*` in both dictionaries;
  `manuals.test.ts` holds every line to both languages, every manual to a `docId` and every
  `docId` to a guide and its section in both (`app-links.test.ts` reads the `docId`s too).
  **Every `docId` is a "How metri works" guide at its section** (owner's request, 2026-12-21),
  a `DocLink` (`'<id>#<section>'`, the English slug, opened at the same section in Spanish:
  `src/features/docs/AGENTS.md`), save the health section's (`cardio-and-neat`: no how-* guide
  covers Health Connect). Where each "?" sits: Train's current program
  (`how-training-programs#starting-and-the-training-days`), Metrics' calendar
  (`…#the-calendar-and-adherence`), body map and week's sets
  (`how-metrics-reports#the-body-map-and-the-week-s-sets`), trends
  (`…#exercise-trends-and-the-effort-check`), body (`how-body-photos#weighing-in`), Nutrition's
  day (`how-food-diary#calories-and-macros-against-your-targets`), phase
  (`how-body-photos#your-goal-and-phase`) and reports (`how-metrics-reports#the-nutrition-reports`);
  and since 2026-12-21 the live session (in its pinned strip beside "Exercise n of m", never among
  the set rows: `how-the-session#logging-a-set`), the food logger's screen (`food/add`'s top bar;
  not the Nutrition tab's sheet, where a sheet would open over a sheet:
  `how-logging-food#searching-and-where-results-come-from`), the check-in's Tape
  (`how-body-photos#the-check-in-and-its-eight-sites`), progress photos' top bar
  (`…#taking-progress-photos`), Home's Next training (`app-guide#home`) and the highlights' top
  bar (`how-metrics-reports#your-highlights`). The copy is the app's
  real rules and the guides' numbers, never new science: change what a section does, change its
  manual.
