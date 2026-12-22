# Notifications, the session service and the rest timer (`src/features/notifications/`)

Read with the root `AGENTS.md`. Before changing what the card shows of a workout, read
`src/features/training/AGENTS.md`.

## The session, its notification and the rest timer

**One card, one service**

- There is ONE training notification (`rest-notification.ts`, id `session`), and it changes face:
  training, rest, rest over. Always re-display the SAME id: a second id is refused while the
  foreground service runs.
- The foreground service spans the whole workout, not just a rest: with the app backgrounded there is
  no React tree to ring the alarm, and Android stops plain audio when the screen goes off.
- The service owns the countdown, since exact alarms are denied by default from Android 14 on. The
  `AlarmManager` trigger stays armed only as a fallback for a service the OS killed.
- `endSession` is the only place the service stops, and only when this process started it
  (`stopService`): a stop with nothing alive crashed cold launches. Call it after finishing or
  abandoning the log, never on a screen's unmount.
- A swiped-away card stays away until the next workout (`hidden`). Rest over still rings, because the
  lifter asked for it.

**Headless paths**

- An action press can arrive with no React tree, so its path touches only MMKV and notifee. Copy is
  frozen when the record is written (`NextSetCopy`, the rest labels): a headless redraw has no i18n.
- notifee keeps ONE background handler per process, registered in `index.js` beside the service. A
  second module registering its own silently unhooks the actions.
- `rest-notification.ts` is the only module importing `react-native-notify-kit`. Scheduled reminders
  stay on `expo-notifications` (`service.ts`). The service's type sits in the plugin's config
  (`app.json`, `foregroundService`), so changing it means a prebuild.
- The session screen redraws the card whenever its next set changes, from `sessionNext`: the exercise
  under way, else the first with sets open in the CURRENT order, never counted from the one skipped.

**The rest**

- `startRest`, `extendRest` and `endRest` are the only places a rest changes state and the only
  callers that start or stop the alarm, with the service's own loop and `endSession`. A screen that
  stopped it on unmount would silence an alarm the service owns.
- No countdown reads past 5:00: a longer rest is a new rest (owner). The cap is held in
  `rest-state.ts`, not on the screen, so the shade's buttons obey it.
- Shortening past zero ends the rest: it never rings the lifter's own tap.
- `endRest` records the rest it ends, and the next set takes it as `set_logs.rest_before_seconds`
  through `takeRestBefore`, that column's only writer.

**Channels and sound**

- A registered channel is immutable: a new sound or importance is ignored on every phone that has it.
  Bump the id's suffix and add the old id to `RETIRED_CHANNELS`. `service.ts`'s channels are
  immutable too.
- Sound is fixed per channel, so the ringing alert and the silent card need one each. A channel with
  a sound mutes its own vibration, so the repeating buzz comes from `lib/sounds.ts`.
- `lib/sounds.ts` is the only module importing `expo-audio`, and a cue never throws: it must not break
  a save. Notification sounds are a separate path (`app.json`, `sounds`), and Android's `res/raw`
  allows no dashes in a filename: `rest_alarm.wav`.

## Scheduled reminders

- The events are a fixed catalogue (`events.ts`) the lifter tunes and never extends. Each defaults
  ON, and the OS permission is asked only when one is first due (owner).
- Nothing derives a reminder from the program, and starting a phase never moves the weigh-in's days:
  the calendar marks the days itself (owner).
- The weigh-in's default is three days a week because the weekly average needs three to be judged;
  the tape's is monthly, since it changes too slowly to read between weigh-ins (owner).
- Removing an event means adding its id to `RETIRED_EVENT_IDS`: the OS keeps firing what the
  catalogue no longer knows how to cancel. Never reuse a retired id.
- The reconciler records each OS id as it is created, since one it forgets can never be cancelled. It
  runs one at a time (`enqueue`): two overlapping runs cancel ids the other has not stored yet.
- iOS caps a process at 64 pending requests: count what a new event books ahead beside the tips and
  the diary.

**The daily tip**

- One a day at a moment nobody tunes (owner). The moment is SEEDED by the date (`tipMinuteFor`), so
  a re-run books the same one, and each day is a one-shot booked `TIP_DAYS_AHEAD` ahead: a lifter who
  stops opening metri stops getting tips.
- The first return to the foreground of each day tops the run up (`topUpNotificationEvents`, which
  never asks for the permission), because a process can outlive the run.
- Both locale pools hold at least `TIP_DAYS_AHEAD` entries, in the same order (`tips.test.ts`).

**The evening diary reminder**

- On a day whose food or water is still unlogged, for a kind the lifter keeps (`missingOn`), ask
  while it can still be logged: an unknown day never enters a metric (owner).
- It is booked again after every write to what it reads (`useDiaryReminder`), so a day logged or
  marked loses its reminder and the one in the shade at once. A new table it reads joins that list.
- Its own channel (`diary-v1`) draws Android's app-icon dot while it waits; no badge count is set.

## Notification taps

- A reminder's tap opens `data.url` only when `appLinkFrom` accepts it (the `metri://` scheme): a
  payload naming a web page must never open outside the app.
