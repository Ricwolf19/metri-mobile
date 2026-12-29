# UI primitives (`src/components/`, `src/theme/`)

For changing a primitive. Read `docs/ui.md` first: the rules its callers follow, sheets included. How
each one works, and what broke before, is in its own comment and in the pure module beside it
(`sheet-math.ts`, `keyboard-handoff.ts`, `pull-hold.ts`, `section-jump.ts`). This holds only what those
can't say.

- **A number a tool moves up and down is a `RangeField`** (owner), metrifitness.com's calculator field
  ported. Its step, rounding and out-of-range message stay equal to the web's.
- **Charts take a series apart by mark, never by hue alone**, and every word on them is React Native
  `Text`: canvas text ignores the OS font size.
- **`victory-native` stays on 42.x**: later versions import the renamed `react-native-skia`, not the
  `@shopify/react-native-skia` Expo SDK 57 ships.
- A tap on the jump row, or on anything pinned, is tested with a finger that drifts. A zero-drift `adb`
  tap lands even when a real one is cancelled.
