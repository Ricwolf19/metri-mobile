---
status: accepted
date: 2026-09-18
---

# Accounts are optional, and signing in adopts the local lifter

The whole app works with no account. A local lifter is a row on the phone, and signing in later turns
that same row into the account's mirror under the same id, so nothing logged has to move. Sync is the
only paid capability, and export and import are never gated, so nobody is shut out of their own data.

## Consequences

- There is no merge, by design. If an older row on the phone already holds the account's email, that row
  is detached and its data stays orphaned.
- The row is an identity mirror and holds no credentials. Those belong to the server.
- Local lifters never reach metri's server, with the one exception in ADR 0013.
