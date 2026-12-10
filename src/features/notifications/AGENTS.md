# Notifications, the session service and the rest timer (`src/features/notifications/`)

Read with the root `AGENTS.md`. The session these serve is in `src/features/training/AGENTS.md`.

## The session, its notification and the rest timer

- **Rest timer** state is MMKV (`features/training/rest-state.ts`), so it survives leaving the
  screen and the process; `features/notifications/rest-notification.ts` is the only module
  importing `react-native-notify-kit` (Android: OS-drawn countdown + Skip/+30 s/+1 min actions;
  the rest-over trigger shares the notification id so it replaces the countdown). Action presses
  can arrive headless — `index.js` registers the background handler — so those paths touch only
  MMKV and notifee. Scheduled reminders stay on `expo-notifications` (`service.ts`).
- **The session runs as a notifee foreground service** (`session-service.ts`, a pure loop with
  injected clock/sleep/effects), registered at the bundle entry beside the background handler.
  It spans the whole workout — idling at 5 s between rests, ticking at 1 s during one — and
  `endSession` is the ONLY place it stops, **and only when this process started it**
  (`stopService`): notify-kit delivers STOP through `startService`, so with no instance alive
  Android cold-starts one just to stop it and refuses its `startForeground` from the background
  — a fatal `ForegroundServiceStartNotAllowedException` that `reconcileSession` used to trigger
  on every cold launch (notify-kit 10.8 catches it upstream; the guard stays because a stop with
  nothing running is still a pointless service start). A stop that finds the app backgrounded
  waits for the next foreground.
  `endRest` redraws the training face and leaves it running. That is the only reason the alarm can ring at all: with the app merely backgrounded
  there is no React tree left to run it, and Android stops plain audio when the screen goes off.
  The service owns the countdown too, because exact alarms are denied by default from Android 14
  on for anything that is not a clock, so the `AlarmManager` trigger can land minutes late in
  Doze — it stays armed only as a fallback for a service the OS killed (same id, `rest-alarm-v2`
  carries the sound), and the service cancels it on the way to ringing so nothing sounds twice.
  The service needs `foregroundService.types` in the notify-kit plugin config, and a plugin
  change means a prebuild.
- **A registered notification channel is immutable.** Changing a channel's sound or importance in
  code is silently ignored on every device that already has it, which is why the channel ids
  carry a version suffix (`training-v1`, `rest-alarm-v2`) and the old ids (`RETIRED_CHANNELS`)
  are deleted on init. Bump the suffix whenever those settings change. Note a channel cannot carry both a sound and a vibration: Android sets `FLAG_MUTE_HAPTIC`
  as soon as a sound is attached, so the repeating buzz is driven from `lib/sounds.ts` instead.
- **There is ONE training notification** (`rest-notification.ts`, id `session`, channel
  `training-v1`): it changes face — training (next set, target, load, session clock), rest
  (countdown + Skip/+30 s/+1 min), rest over (ringing, Ready/+30 s) — and never disappears before
  finish/abandon. A re-display with the SAME id only re-notifies the foreground service; a second
  id would be refused while it runs. The face is derived from MMKV by `notification-content.ts`
  (pure, tested) and the copy (`NextSetCopy`, the rest labels) is frozen at write time because
  the headless redraws have no i18n. notifee keeps ONE background handler per process, so a
  second module registering its own silently unhooks the actions. The session screen redraws the
  card whenever its next set changes for any reason — a restored skip, a deleted set, a swap, a
  reorder, the unit — from `sessionNext`: the exercise under way, else the first with sets open in the CURRENT order. A skip moves on the same way, not from the exercise skipped (skipping one further down used to point the card past the half-done exercise). **A swiped-away card stays
  away**: the DISMISSED event sets `hidden` on the session record and `draw` skips the training
  and rest faces until the next session (rest-over still rings — it was asked for); a redraw never
  clears the flag, only a fresh workout does. `showSession` writes the MMKV
  record (`training/session-state.ts`); only finish/abandon call `endSession` (AFTER
  finishing/abandoning the log) — never a screen unmount, since leaving the workout does not end
  it — and boot redraws a record whose log is still open, drops one that is not. A session
  touches no scheduled reminder: the check-in hold, the after-session ask and the training-time
  hold went with their events (owner's call, 2026-12-01; `notif.checkinHold` and
  `notif.trainingHold` are retired MMKV keys).
- **`startRest` / `extendRest` / `endRest` are the only places the alarm starts or stops.** Screens
  never call `startAlarm` or `stopAlarm` themselves; a component that did would silence an alarm the
  service legitimately owns the moment the screen unmounted. `extendRest` takes negative seconds
  (`shiftRestEnd`); a reduction past zero ENDS the rest rather than ringing the lifter's own tap.
  **No countdown reads past 5:00** (`MAX_REST_SECONDS`, owner's call, 2026-12-01: a longer rest is
  a new rest): `startRest` starts a plan's longer rest at 5:00 (`cappedRestEnd`) and
  `shiftRestEnd` never lands more than 5:00 from now (a "+" never shortens a rest an older build
  started above it) — held there, not in the screen, so the shade's +30 s / +1 min obey it too.
  Finishing ends any rest of the workout (`finishNow` → `endRest`; the header's confirm ends it as
  it opens), and the set whose logging finishes the session starts none. `endRest` also records
  the rest it ends (`rest-taken.ts`, MMKV `training.restTaken`, safe headless); the next set takes
  it as `set_logs.rest_before_seconds` (`takeRestBefore`, the only writer: start to Ready/Skip, or
  to the set when never ended, clamped to 30 min), and `closeSession` clears it.
- **Sound cues** go through `lib/sounds.ts` — the only module importing `expo-audio`. Players are
  created once and kept (decoding on first play stutters), every call is try/caught (a cue must
  never break a save) and the rest alarm loops until `stopAlarm()`. Notification sounds are a
  separate path: bundled by the expo-notifications plugin (`app.json → sounds`) and named in the
  notifee channel. **Android resolves them from `res/raw`, whose filenames allow no dashes** —
  `rest_alarm.wav`, never `rest-alarm.wav`. The looping rest-over alert needs its OWN channel:
  sound is fixed per channel on Android, so it cannot share one with the silent countdown.
  **A channel is immutable once a device has registered it** — changing its sound or importance
  in code is silently ignored there, so bump the id suffix (`training-v1`, `rest-alarm-v2`) and
  add the old id to `RETIRED_CHANNELS` or the change only reaches fresh installs.

## Scheduled reminders

- **Notification events** (`features/notifications/events.ts`) are a fixed catalogue the user
  tunes but never extends. Each carries a `group` (`body` | `nutrition` | `learning`, the settings sections) and
  a `tuning` that decides its controls: `weekly` (the weekdays it fires on, at least one, and one
  time of day), `daily-random` (nothing but on/off), `monthly` (how many times a month, 1–4 —
  `timesPerMonthOf` — the day the spread starts from, 1–28 so no month skips it — `monthDayOf`
  clamps a stored value; named "Day of the month" while once and "Starting day" past that (owner's
  call, 2026-12-01: it is not the month's first reminder) — with the rest spread evenly over 28
  days from it, `monthDaysOf`: twice is the 1st and 15th, four times the 1st, 8th, 15th and 22nd,
  twice from the 20th the 6th and 20th — and one time of day; one OS `MONTHLY` trigger per day),
  `evening` (nothing but on/off: the diary reminder below).
  Every event defaults ON, like the master switch (owner's call, 2026-12-01); the OS permission is
  still asked only when one is first due. The weigh-in is `weekly`, Monday, Wednesday and Friday
  at 07:30 by default — three, the weigh-ins a week the weekly average needs to be judged (owner's
  call, 2026-12-01) — and its days are the lifter's own pick: starting a nutrition phase no longer
  moves them to its check-in weekday; a config saved earlier keeps its own days. Body measurements
  is `monthly`, once on the 1st at 07:30 by default and up to four times a month (owner's call,
  2026-12-01: the tape changes too slowly to read between weigh-ins). The notifications screen is
  one section per subject (owner's call, 2026-12-01: the screen read as one undivided list): "All
  notifications" (the master switch), each `EVENT_GROUPS` entry (`SectionLabel` + its hint), then
  "Phone calendar", which is no notification and outlives the master switch. Every section heading
  is a `SectionLabel`; a control INSIDE a card is named by a field label (the form fields' small
  mono caption), never a `SectionLabel`, which is a heading. Titles are sentence case and never
  open on the lowercase brand ("Daily tip", not "metri tips"). The training-time reminder, the
  session check-in and the calorie nudge are RETIRED (owner's call, 2026-12-01: the calendar marks
  the days itself, so asking was inconsistent; the calorie nudge moved to Home's cards), and
  nothing derives a reminder from the program any more. The tip is ONE a day at a random moment of
  `TIP_WINDOW` (09:00–20:00), no count and no times to set (owner's call, 2026-12-01: tuning a tip
  was more than it is worth): the moment is SEEDED by the date (`tipMinuteFor`), so every
  reconcile books a day where the last one did and nothing doubles or reshuffles, and since a
  repeating trigger would land at one time every week each day is a one-shot, `TIP_DAYS_AHEAD`
  (14) booked ahead from today (`upcomingTips`) — a lifter who stops opening metri stops getting
  tips. A launch books the run and so does the first return to the foreground of each day
  (`topUpNotificationEvents`, which never asks for the permission): a process can outlive a
  fortnight, and the tips stopped while the lifter kept using the app. Consecutive days walk the
  rotating pool in `tips.ts` (`tipForDate`), so both locale pools must hold at least
  `TIP_DAYS_AHEAD` entries, in the same order (`tips.test.ts` enforces it). The reconciler
  **records each OS id as it is created** (an id it forgets can never be cancelled again) and runs
  **one at a time** — two overlapping reconciles cancel ids the other has not stored yet.
  **The evening diary reminder** (`diary-evening`, group Nutrition, owner's call 2026-12-10: an
  unknown day never enters a metric, so the lifter is asked while the day can still be logged) is
  on by default, an opt-out like every event. At `DIARY_REMINDER_HOUR` (20:00) on a day whose
  food or water is still unlogged — no entry AND no mark, for a kind the lifter keeps
  (`missingOn`, `src/features/nutrition/AGENTS.md`) — one notification names what is missing
  ("Today's food and water aren't logged yet", or just the food or the water) and a tap opens
  Nutrition on that day (`metri://nutrition?date=`). It is booked like the tips: one-shots
  `DIARY_DAYS_AHEAD` (7) ahead from the reconcile (`reconcileDiary` in `policies.ts`, the pure
  plan in `diary-reminder.ts`; the diary read headless through `session.getUserId()` and
  `diaryActivity`), and booked AGAIN after every write to what it reads (`useDiaryReminder` in
  the tabs layout: SQLite's change listener on `DIARY_TABLES`, coalesced one second,
  `refreshDiaryReminder` in the same queue, never asking for the permission), so a day logged or
  marked loses its reminder at once. One already in the shade is taken down
  (`dismissNotifications`, `staleDiaryNotes`) once nothing it names is still missing, once its day
  is over, or when the event or the master switch goes off. It posts on its own channel,
  `diary-v1` ("Food and water", `showBadge: true`), so Android draws the app-icon dot while it
  waits and drops it with the notification; no badge count is set (iOS shows none). The calorie
  nudge's id stays retired: this is a new event.
  **Removing an event means adding its id to `RETIRED_EVENT_IDS`** — the OS keeps firing
  notifications the catalogue no longer knows how to cancel. Budget matters: iOS caps a process at
  64 pending requests, and tips alone take `TIP_DAYS_AHEAD`.

## Notification taps

- **Notification taps** open `data.url` only when `appLinkFrom` accepts it (`metri://` scheme
  only) — a payload naming a web page must never open outside the app.
