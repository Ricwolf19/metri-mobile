# UI conventions (`src/app/`, `src/features/`, `src/components/`)

What every screen's author needs. A primitive's props and mechanics are in its own comment, and
`docs/components.md` is for changing one.

## i18n and copy

- Flat dotted keys in BOTH `src/i18n/en.ts` and `es.ts`. Spanish is natural Mexican Spanish and runs
  about 20 % longer.
- **One idea per sentence** (owner). A colon only introduces a list or a definition. No semicolons, no
  dash asides, "For example, …" rather than "e.g.". "Optional." is its own sentence. A fragment takes
  no full stop. A sentence never starts with a lowercase brand name.

## Colour

- NativeWind tokens (`theme/tokens.ts`), never raw hex. Accent text is `text-accent`, accent fills
  `bg-lime-400`. Icon colours come from `useTheme()` or `tokenHex`.
- Hex is allowed only where colour is data or output: a chart series, a plate, a PNG, a PDF, a QR.
- Lime is selection and active state. `info` (sky) is informational only.
- **Text colour is a role, never taste** (owner): use the constants in `components/ui/typography.ts`.
- State is never colour alone: a glyph or a word rides with it.

## Numbers, dates, units

- Dates render through `useDateFormat()`, numbers through `useNumberFormat()`. A pure helper takes the
  style as a REQUIRED argument. A year, id or version goes to `t` as a string.
- Stored keys stay `YYYY-MM-DD`. Fields and exports keep machine numbers, and `parseDecimal` reads
  either separator. Never comma-join numbers (a decimal comma reads as one).
- **Two units.** `settings.units` is the person's (weight, goals, check-ins) and rides the account.
  `settings.equipmentUnits` is the gym's (plates, sets, volume, e1RM), read through
  `useEquipmentUnits`. It is a device setting, and the session's kg/lb toggle writes only it.

## Forms

- `useSaveForm` and the `Controlled*` fields, with `submit` / `saveNow` for every press (a double tap
  wrote twice). An edit form takes its row as `defaultValues` once. A new row is a `reset` from the
  event that loads it, never an effect.
- Nothing writes on keystroke. Set rows, calculators and searches are inputs, not forms.
- A sheet's form is its own component keyed by `useOpenKey(visible)`, in a `<SheetForm>`.
- **No placeholders** (owner), and no stand-in text in any empty control: a `label` names the field,
  a `hint` guides. A search field's `search` is the one exception. A "—" that reads a value stays.
- **The keyboard hands off by itself** (owner): an overlay waits for it to hide, and a tap outside a
  field dismisses it. A screen adds no wait and no dismiss, and its scrollers keep
  `keyboardShouldPersistTaps="handled"`. A control that works on the number being typed spreads
  `keepsKeyboard`.

## Editors

- Buffer a draft, persist structure (add, delete, reorder) at once, guard leaving with
  `useUnsavedGuard`. An irreversible action is a `<HoldButton>`.
- **A toast only tells what the screen can't show** (owner). A change the screen already shows is
  spoken with `announce`.
- A synchronous transition or bulk write runs in `useBlockingTask` behind `<BlockingOverlay>`, never
  in the tick of the state change (the heavy commit freezes the spinner).

## Screens

- **Four tabs: Home, Train, Metrics, Nutrition** (owner). The guides are the header's book. Navigation
  bars never hide on scroll (owner).
- A tab renders in `<TabScreen>`. A nested screen passes `<TopBar>` as `Screen`'s `header`, with a
  sentence about the page in a `<ScreenLead>`. A guide's page is the one exception (its own heading).
- Sync shows only as `SyncLine`, silent in every calm state. Offline is a separate sign, the badge on
  the header's gear.
- **A long list is a `FlashList` that IS the scroller**, on a `Screen` that doesn't scroll. It hands
  the bar its scroll through `useScrollEdge`, or the bar never draws its hairline. A search stays
  fixed above it.
- A strip of badges scrolls (`<BadgeRow>`, `<ChipRow>`), never wraps, and runs to its surface's edge
  (`bleed`, owner). A one-off box that paints its own fill wraps its strips in `<OnSurface>`, or they
  fade into the wrong colour.
- Every scroller sets `overScrollMode="never"`: Android's stretch swallows the next touch.
- **Heavy blocks mount through `<Deferred>`, and a synchronous read refreshed on return goes through
  `useFocusRead`**: either one inside the transition stutters it. A skeleton holds a block's place. A
  spinner is only for work the lifter started.
- A screen with its own `KeyboardAwareScrollView` repeats by hand what `Screen` gives its own: copy the
  workout screen's.
- **Leave a nested screen for a tab with `router.dismissTo`**: `replace` at the root pushes a second
  `(tabs)` tree.

## Containers

A `Card` marks off ONE group of content on a page that holds several, "only when it is required"
(owner).

- **Never a box inside a box.** Inside a card, part a sub-group with a hairline
  (`border-t border-ink-700`) or space.
- A page or sheet with one subject draws no card around it. Nor does a heading's lone companion: one
  line of copy, one button or one row.
- A list of rows is one card in slices (`cardSlice`) or rows between hairlines. A card per row is only
  for objects of their own to open (a program, a check-in).
- A heading is a `<SectionLabel>`, with its `rule` when the section before it ends on the bare page
  (owner).
- A list row never carries a third column of copy beside its name: it rides on a line under it.

## Overlays

- One backdrop, `<Scrim>`. Sheets are `<Sheet>`, ours and never a third-party one (ADR 0005).
- **A sheet has ONE header row, with no grip** (owner). The body never repeats the title or a Close
  button.
- **Apply and Cancel are the header's ✓ and X** (owner), through `onApply`, `applyLabel` and `dirty`.
  The body keeps only a destructive hold, an action that navigates, shares or opens another sheet, a
  step back inside the sheet, and the one typed option among one-tap choices. A picker whose tap IS
  the choice has no ✓.
- `applyAt="thumb"` is only for a sheet worked one-handed between sets (owner).
- A sheet hugs its content. `openFull` (owner) is for a lot to read or a long list.
- A test of what a sheet holds stubs it with `@/test/sheet-stub`.

## Motion

- No springs, no bounce. **A view's resting state is visible with no animation running**: shared values
  start at the shown position, or a skipped effect leaves the view invisible. `<Sheet>` is the one that
  starts closed.
- Reanimated under React Compiler: write `.value` only in effects or module-scope factories, before
  `useAnimatedStyle` captures it.
- Functional progress (a hold's fill, a countdown) ignores reduce-motion. Decoration follows it.

## Text and accessibility

- Text containers take `min-h-*`, never `h-*`. Controls cap the font multiplier at
  `CONTROL_FONT_SCALE`, body copy never does. Copy is never under 12 dp (owner), save a count in a
  badge or a share card.
- **NativeWind's rem is 14 dp here**: spacing 10/11/12 are pinned to 40/44/48 dp and other steps are
  ×14 (`p-5` is 17.5), while `text-*` is pinned to nominal px. Quote real dp in comments.
- Controls reach 44 dp by size or `hitSlop`. A tick is never a live region.
- **A plain `View` that toggles its opacity and holds children is `collapsable={false}`**: Fabric
  re-hosts its children mid-commit and Android crashes with "child already has a parent".
- Vibration goes through `haptic(cue)`, on a change: never on navigation, scroll or keystroke.
