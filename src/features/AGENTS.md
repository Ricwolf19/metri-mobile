# Smaller feature modules (`src/features/`)

Read with the root `AGENTS.md`. A feature with its own `AGENTS.md` (the root's index) is not here:
these modules are each too small for one, so read only the section you are touching.

## The widget (`widget/`)

- Android only, and rendered headless: no provider, no session guaranteed, and a throw blanks it.
  Copy and hex are resolved when the snapshot is built (`computeWidgetSnapshot`), never at render.
- It repeats the app's rules, never its own: the split up next is the Train tab's
  (`nextPendingSplit`), and the week wears the calendar's adherence colours, each with a second cue
  (`dayVisual`).
- "Mark today" re-checks the day and the open workout in the handler (`task-handler.tsx`): a render
  can be stale, and it must never overwrite a rest or missed day.

## App-icon shortcuts (`quick-actions/`)

- The OS keeps the ids between launches: add, never rename.
- A shortcut never starts a split. Train opens the tab, which owns the one Start.
- Mount `useQuickActions` in the tabs layout: the root layout would navigate before the navigator
  and the lifter exist. A delivered action routes by its id through our table (`quickActionHref`),
  never by a payload's href.
- Switch to a tab, never push it (`isTabHref`): a push from a nested screen mounts a second
  `(tabs)` tree.

## The phone-calendar mirror (`calendar/`)

- Opt-in, and not a notification: its switch sits on the notifications screen but outlives the
  master switch. A refused permission is an answer; the switch stays off and says where to grant it.
- `sync.ts` is the only module importing `expo-calendar`. It writes to a calendar metri creates for
  itself (a local account on Android, so no Google account syncs it) and never reads another
  calendar's events. Turning it off deletes that calendar and everything in it.
- A training day is an all-day event with no alarm (owner: a day, not an hour). Each platform stores
  one differently: go through `allDayBounds`.
- The sync diffs against the ids and keys it wrote (`settings.calendarState`). Changing the key's
  shape (`sessionKey`) makes every upcoming event be replaced once.

## The privacy lock (`app-lock/`)

- Two sections, each optional: the profile/settings screen and progress photos. Every `/progress*`
  route wraps itself in `<LockGate section="photos">`, a new one included: locked, nothing of the
  screen mounts, so no photo is read behind it.
- A surface outside those routes that shows or exports what they hide asks `isLocked('photos')`
  first.
- Open any system screen over a private section through `keepUnlockedWhile` (a picker, a permission
  dialog, the share sheet): Android reports it as going to the background, and the relock would
  unmount the screen waiting for the answer.
- The unlock lives in memory only. `lock.ts` is the only module importing
  `expo-local-authentication`; metri stores which sections ask, never a biometric or a PIN.
- A phone whose screen lock was removed opens: a lock nothing can satisfy would shut the owner out.

## Online features (`online/`)

- metri's core is offline. What reaches the internet for a lifter is opt-in, one feature at a time,
  off by default, and metri says it recommends it (owner). Off, nothing of it leaves the phone and
  nothing of it shows but its invite.
- `ONLINE_FEATURES` (`features.ts`) names every service reached, how, everything sent and what stays.
  Closing the consent sheet undecided records "off", so the invite stops asking.
- A local lifter may turn one on. It reaches the named third party straight from the phone, and
  metri's server only through the root's ONE exception, USDA through metrifitness.com (root, "What
  this is"). Another feature that needs metri's server is a new owner's decision.
- Adding or changing one changes four places together: its entry, its copy in both dictionaries,
  `legal/content.ts` and the web's privacy policy, web first. The current legal copy is marked
  PROVISIONAL in the code: the owner has not reviewed it yet.
- Being offline is `useIsOffline` (one shared listener). An unknown is not offline. Only the tab
  header's badge and the online search read it; nothing else gates on it.
- The one feature so far is the food search: `src/features/nutrition/AGENTS.md`, "Online food
  search".

## The release check (`release/`)

- Accounts only: a local user never fetches, and gets the installed version and the web download
  link. A failed check is silent, since a wrong prompt is worse than none.
- "Newer" is not "download an APK": the same `runtimeVersion` is an OTA update, only a runtime
  change is an APK (`updateKind`). Announce an OTA version only once it is staged.
- Each version gets one local notification, under the master switch and an existing permission; it
  never prompts for one. Release emails are an account toggle, mirrored by `pushProfile`.
- `ota.ts` is the update flow's only caller of `expo-updates`. "Download" opens the web's download
  page, never an APK's URL.
- An update is also offered once as a popup, and the Home card stays as the reminder (owner). A
  downloaded OTA update is offered to every install, local ones too: `expo-updates` fetches it at
  launch for everyone.
- The popup speaks only on a calm Home (`UpdatePrompt`): in front, no workout open, no dialog, sheet
  or one-time notice up. A blocked moment records nothing, so the update waits for the next arrival.
  A new one-time notice on Home joins its `modalOpen`, through the rule that opens it.
- **It closes only on its two buttons** (owner; `UpdateDialog`): a tap beside it, or back, lost it
  unread. It is recorded when ANSWERED, so an app closed under it offers it again.

## The demo seed (`dev/`)

- `bun run dev:seed` (`--ios` for the simulator) opens `metri://dev/seed`, which WIPES the user's
  training, body and diary rows before writing three months of demo data. Development builds only.
- Its copy stays out of the dictionaries on purpose.

## Near you (`nearby/`)

- A link out to a keyless Google Maps search (`mapsSearchUrl`): no location permission, no request
  from the app, nothing counted. `legal/content.ts` says so under Permissions; keep both true.
- It ports metrifitness.com's `lib/nearby.ts` plus `sporting-goods`: change the queries on both.

## Section manuals (`manuals/`)

- A section that takes reading carries a manual: a "?" right after its title (`SectionLabel`'s
  `info`, `ManualButton`) (owner). Its content is a typed module beside the feature
  (`<feature>/manuals.ts`); a new module joins `manuals.test.ts`.
- Its copy is the app's real rules and the guides' numbers, never new science. Change what a section
  does, change its manual.
- Every `docId` opens a "How metri works" guide at its section (owner), written as a `DocLink`
  (`src/features/docs/AGENTS.md`). Health is the exception, since no how-* guide covers Health
  Connect.
- Place the "?" where its sheet can open: the food logger's is on its own screen, not on the
  Nutrition tab's sheet (a sheet over a sheet), and the session's is in the pinned strip, never
  among the set rows.
