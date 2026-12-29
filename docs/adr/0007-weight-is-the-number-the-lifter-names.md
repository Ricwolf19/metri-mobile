---
status: accepted
date: 2026-10-06
---

# A set's weight is the number the lifter names

`weight_kg` holds what the lifter would say out loud: the bar with its plates, the pin on a stack, or ONE
dumbbell. How it was built is stored beside it (`load`), and only volume derives a total from the two.
Records, the estimate, the suggestion and prefill read the named number.

## Consequences

- Reading `weight_kg` as the total moved is wrong for a pair of dumbbells. Volume goes through
  `setVolumeKg`.
- Dumbbell sets logged before `load` existed count once, so a lifter's weekly volume steps up when they
  start using the load sheet. Accepted, with no migration.
