---
status: accepted
date: 2026-09-20
---

# The bottom sheet is ours

`@gorhom/bottom-sheet` opened invisible on real devices and was removed the day after it was added.
`<Sheet>` is our own, a React Native `Modal` with a Reanimated slide.

## Consequences

- The keyboard, the safe areas, the stops and the unsaved-changes question are ours to maintain. The
  comments in `Sheet.tsx` and `sheet-math.ts` hold the invariants.
- The bug that ruled the library out can return in our own code. A sheet that opens invisible means its
  rise did not re-run.
