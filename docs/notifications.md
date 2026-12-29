# Notifications, the session service and the rest timer (`src/features/notifications/`)

Before changing what the session's card says of a workout, read `docs/training.md`.

## The session's card and the rest

- **One card, one foreground service, for the whole workout** (ADR 0006). It changes face under the SAME
  id: a second id is refused while the service runs.
- **The service owns the countdown.** The `AlarmManager` trigger is only its fallback, since Android 14
  denies exact alarms by default.
- **`endSession` is the only place the service stops.** Call it after finishing or abandoning the log,
  never on a screen's unmount.
- **`startRest`, `extendRest` and `endRest` are the only places a rest changes state** or the alarm goes
  quiet. A screen never touches the alarm.
- **An action press can arrive with no React tree**, so its path touches only MMKV and notifee, with copy
  frozen when the record was written.
- **notifee keeps ONE background handler per process**, registered in `index.js`. A second module
  registering its own silently unhooks the card's buttons.
- `rest-notification.ts` is the only module on `react-native-notify-kit`, `service.ts` the gateway to
  `expo-notifications`, and `lib/sounds.ts` the only one on `expo-audio`.
- `takeRestBefore` is where `set_logs.rest_before_seconds` comes from. It spends the rest it reads.

## Channels

- **A registered channel is immutable** on every phone that has it. To change its sound or importance,
  give it a new versioned id, and retire the old one (`RETIRED_CHANNELS` for the session's).
- A sound's filename takes no dashes: Android copies it to `res/raw`.

## Scheduled reminders

- **The events are a fixed catalogue** (`events.ts`), each ON by default (owner). The lifter tunes them
  and never adds one.
- The OS permission is asked by the first reconcile with something to book, never by a foreground top-up.
- **Nothing derives a reminder from the program or a phase** (owner): the days are the lifter's own pick.
- **Removing an event adds its id to `RETIRED_EVENT_IDS`**, and that id is never reused. The OS keeps
  firing what the catalogue no longer knows.
- **iOS caps a process at 64 pending requests.** Count what a new event books ahead beside the tips' and
  the diary's.
- **The evening diary reminder is booked again after every write to what it reads.** A new table it reads
  joins `DIARY_TABLES`.
