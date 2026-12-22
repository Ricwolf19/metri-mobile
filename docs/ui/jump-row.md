# The jump row's mechanics

For changes to `SectionJump.tsx`, `section-jump.ts`, `scroll-glide.ts` or `scroll-relay.ts`. How a
tab adds a stop: `src/components/AGENTS.md`, "The jump row".

- **The row is drawn twice**: in the content under the title, and as `Screen`'s `overlay`, outside
  the scroll view. React Native moves a sticky header with a native translate the Fabric shadow
  tree never hears of, so a press measured the chip far from where it was drawn and any fingertip
  drift cancelled the tap. A zero-drift `adb` tap still lands, so test with a drifting finger.
- **Exactly one copy is reachable at a time**, for touch and for a screen reader. Both sides read
  the same rule (`isPinned`), the UI thread on the frame the row reaches the top.
- **Both copies are one height, and the hidden one follows the shown one sideways** without
  animating, so the handover never moves.
- **The glide is ONE mechanism, `useScrollGlide`**, shared with the session's chip strip. A native
  animated scroll reports momentum, and React Native gives every touch to a scroll view in
  momentum.
- **Headings are measured on demand against the scroll content**: a heading's own `onLayout` never
  fires when a block above it grows. A jump to a section still in `Deferred` waits for it.
- **After a jump the row holds that stop until a finger moves the page**, since a stop near the end
  may not reach the reading line.
- The lit chip opens every section in a sheet (`JumpSheet`, owner). A jump is navigation: no haptic,
  so it is not an `OptionSheet`.
- `manuals.test.ts` fails a stop whose `anchor` is in no source.
