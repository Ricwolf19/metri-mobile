---
status: accepted
date: 2026-09-20
---

# One foreground service and one notification carry the session

While a session runs, one Android foreground service owns the rest countdown and one notification that
changes face: training, rest, rest over. With the app in the background there is no React tree to ring
the alarm, Android stops plain audio when the screen goes off, and exact alarms are denied by default
from Android 14 on.

## Considered options

- **An `AlarmManager` trigger alone**: denied by default from Android 14. It stays armed only as the
  fallback for a service the system killed.
- **A notification per state**: a second id is refused while the service runs, so the one id is
  re-displayed.

## Consequences

- An action on the card can arrive with no React tree, so its path touches only MMKV and the
  notification library, with copy frozen when the record was written.
