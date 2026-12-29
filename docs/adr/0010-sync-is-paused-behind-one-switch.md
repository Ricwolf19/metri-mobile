---
status: accepted
date: 2026-12-01
---

# Sync is paused behind one switch

The server's mirror keeps every lifter's rows in a single table, and metri's own database is due to be
reshaped before sync is rebuilt for the store launch. Until then `SYNC_PAUSED` stops every push and pull.
The engine stays compiled and tested behind it instead of being removed, and deletes keep being recorded,
so resuming does not bring deleted rows back.

## Consequences

- The engine looks alive in the code and never runs. That is intended.
- A table added during the pause has to reach the web's contract before sync resumes, or the server
  rejects every push that holds it.
- Several tables are local only for now, and a new one has to say whether it is for now or by design.
