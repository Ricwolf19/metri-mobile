# The keyboard under a screen

For a screen with its own `KeyboardAwareScrollView` or a control docked above the keyboard (the
workout screen is the example), and for changes to `Screen`. Sheets: `docs/ui/sheets.md`.

A keyboard-aware scroll view of a screen's own takes everything `Screen` gives its own:

- `bottomOffset` from `KEYBOARD_CLEARANCE` (`keyboard-room.ts`), plus the measured height of
  whatever is docked above the keyboard. At 24 every action under a field sat behind it.
- **Content never shorter than its frame** (`flexGrow: 1`). As the keyboard hides,
  keyboard-controller closes the whole gap past the content's end, so a short page fell back
  faster than the keyboard.
- **`useKeyboardTakeover`**: a page dragged while the keyboard is up belongs to the lifter until it
  has hidden, or the return jumps to where the push left it.
- **`enabled={!useSheetOwnsKeyboard()}`** on the scroll view, the avoiding view and the sticky
  footer. A keyboard opened inside a Modal is reported to every listener, so the screen behind a
  sheet scrolled for a field it could not see. Read it in a leaf around the scroller, so a keyboard
  showing re-renders that alone.

A static `Screen` pads with `automaticOffset`. Without it the avoiding view reads its position
relative to its parent and pads short by the top bar and the status bar, which leaves docked
controls behind the keyboard.

The hand-off rules are pure and tested in `keyboard-handoff.ts`. Its timeout is a fallback for a
lost `didHide`, never the mechanism. `BlockingOverlay` stays out of the hand-off, since its work
starts on its own `onShow`.
