# Sheet internals

For changes to `Sheet`, `sheet-math.ts`, `sheet-header.tsx` or `sheet-bottom.tsx`, and for a sheet
that misbehaves. How to use one: `src/components/AGENTS.md`, "Overlays and sheets". The files'
comments explain each part; these are the invariants that cross them.

## Opening and closing

- **`shown` starts at 0 and the rise is a `useLayoutEffect` keyed on the open counter.**
  `Animated.View` paints its first frame from the shared value at mount, so starting open, or
  rising from a plain effect, drew the sheet open for a frame and then dropped it. If a sheet opens
  invisible, suspect this effect not re-running.
- **Every close path plays the fall before the Modal unmounts**, so the next mount starts at 0.
- **Nothing in the slide or the scrim waits on a measurement**: the slide travels the height CAP
  and the scrim follows `shown` alone. Dividing by the measured height, a frame late, flickered
  every first open.

## Stops

- **The top stop of a sheet that can grow is always the whole screen (owner)**, whatever percentage
  the caller wrote. It can grow once its content overflows the first stop, unless
  `expandable={false}`; gating on overflow keeps the chevron from stretching nothing.
- **At the full stop the sheet is a screen (owner)**: only the X and hardware back close it, a pull
  collapses it, and no scrim shows above it, with the keyboard up too.
- The overflow latch and the chevron's direction belong to one OPEN, so key them on the open
  counter: one `<Sheet>` instance serves every selection.

## The header

- The body's ✓ wins over the sheet's, and its callback is read only on a press, so a form that
  re-renders per keystroke does not re-render the header.
- **The ✓ is shut from the press until the render after it, and while the sheet falls**: a second
  tap there applied twice.
- "Unsaved changes" is asked from INSIDE the sheet's Modal (`DialogView`), since iOS cannot present
  a root Modal over it. It uses `useUnsavedGuard`'s words: change them together.
- Buttons sit `gap-5` apart so their slops never overlap.

## The bottom edge and the keyboard

- **The last scroll body runs through the bottom safe area to the physical edge**, by one rule
  (`useSheetBleed`) shared by `ScrollArea inSheet`, `SheetForm` and `ExerciseList inSheet`. Give
  `ScrollArea`'s outer box no bottom padding, or the list stops short again.
- **A sheet rides the keyboard at its own height and shrinks only past the ceiling**
  (`keyboardLimit`).
- **A sheet owns the keyboard from its first frame to the end of its fall** (`holdSheetOpen`), and
  it changes hands only while none is up, so neither side's animation is cut. The screen's half:
  `docs/ui/keyboard.md`.
- The Modal is edge to edge on BOTH bars (`statusBarTranslucent` + `navigationBarTranslucent`), or
  an older Android pads twice and shifts the screen behind. `BlockingOverlay`'s does the same.
- `SheetForm` moves a field only when the keyboard covers it: pulling each focused field to the top
  shoved the form around on every tap.
