---
status: accepted
date: 2026-06-11
---

# SQLite is the source of truth and drives the UI

metri has to work whole in a gym with no signal, so everything the lifter logs lives in one database on
the phone and screens read it through live queries. A write re-renders whatever reads it, which is the
job a global store would do, so there is none. MMKV keeps only small settings, flags and bookmarks.

## Consequences

- A live query re-binds only when its deps change, so the deps are load-bearing: a screen bound to an
  empty user id reads nothing, and a writer that trusts that empty read loses data.
- The server is only ever a mirror. Sync writes to SQLite, and the screens follow.
