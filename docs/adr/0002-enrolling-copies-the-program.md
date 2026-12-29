---
status: accepted
date: 2026-06-13
---

# Enrolling copies the program

Starting a program deep-copies its template (phases, splits, slots and prescriptions) into rows the
lifter owns, and the session reads only that copy. The template is shared and re-seeded by releases, so
the lifter can edit their copy without touching it, and a re-seed leaves a program under way as it is.

The same reasoning freezes a session's prescriptions when it starts and an entry's totals when it is
logged: a later edit never rewrites what was done or eaten.

## Consequences

- Fixing a preset does not reach running programs. That takes a guarded correction in the seed
  (`correctEnrolledCopies`), which leaves slots the lifter edited alone.
- History and copies point at template and exercise ids, so those ids are never renamed or reused.
- Ending a program keeps its copy, which is what lets the lifter continue it.
