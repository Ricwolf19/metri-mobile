---
status: accepted
date: 2026-12-21
---

# A free session is a sentinel, not a program

A free session belongs to no program, but a session's enrollment and split columns are required and synced.
It stores one fixed id (`FREE_SESSION_ID`) in both. No row has that id, so every read scoped to an
enrollment or a split leaves it out without knowing about it.

## Considered options

- **A hidden program per lifter**: it would put a fake program on the wire, in every list and in the
  export, with an active enrollment for the calendar to judge.
- **Making the columns nullable**: a change to synced columns, which are wire format.

## Consequences

- A new read that joins splits or enrollments has to handle a free session itself (`isFreeSession`).
- Before sync resumes, the web has to accept rows whose parents do not exist.
