---
status: accepted
date: 2026-12-10
---

# An unlogged day is unknown, not zero

A missing number beats a wrong zero. A day with nothing logged, or one the lifter marks unknown, stays out
of every average, target and verdict, and whatever leaves days out says how many. A day the lifter marks as
fasted is different: it is a real zero, and it counts.

## Consequences

- Every reader of food or water asks `day-marks.ts` what a day is, never whether its total is 0.
- Averages cover fewer days than the calendar shows, so the count is always said beside them.
