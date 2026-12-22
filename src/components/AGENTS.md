# UI primitives (`src/components/`)

The primitives' own rules. The root `AGENTS.md` holds the app-wide UI conventions (screens,
tokens, forms, motion, accessibility). Each primitive's props and mechanics are in its own
comment: read the file before changing it. Longer material sits in `docs/ui/`, each file named
below with the moment to read it.

## Screen, the top bar and the keyboard

- **A screen whose own list scrolls under the bar** makes a `useScrollEdge()`, passes it as
  `scrollEdge` and gives the list its `onScroll` (`useReorderableScrollEdge` for a
  `ReorderableList`), with `TOP_BAR_GAP` in the list's content. Skipped, the bar never draws its
  hairline. Content pinned under the bar (a search) keeps a fixed `pt-2`.
- **`TopBar` grows with its content**: `py-2` stays above and below a two-line title, a larger
  font or a 44 dp pill. `titleScroll` holds the title on one scrolling line, for a title read over
  a work area (the session).
- **The `footer` rides the keyboard**, and a focused field keeps `KEYBOARD_CLEARANCE` under it
  (its hint, then the next field or the Save). `Screen` does both.
- **The keyboard hands off to the next tap** (owner). `Sheet` and `DialogView` wait for its
  `didHide` before they rise (`usePresentAfterKeyboard`), so callers never add a wait. A tap
  outside a field dismisses it while doing its job (`KeyboardTapAway`), so scrollers keep
  `keyboardShouldPersistTaps="handled"` and nothing moves focus just to drop a keyboard.
- **A control that works on the number being typed spreads `keepsKeyboard`**, as `RangeField`'s ±
  and the session's docked bar do.
- **Read `docs/ui/keyboard.md` before** giving a screen its own `KeyboardAwareScrollView`, docking
  a control above the keyboard, or changing how `Screen` pads, lifts or returns.

## Overlays and sheets

- **iOS frosts, Android dims, through `<Scrim>`.** Android's blur samples a target view, and a
  Modal is a separate window with none in reach. Pointing `blurTarget` at the app captures the
  whole tree per frame and destabilised rendering. Animate only the dim, never the blur layer.
- **`<Sheet>` is the one overlay that starts closed.** Its rise is a layout effect that re-runs on
  every open. Every other overlay rests visible with no animation running (root, "Motion").
- **Every sheet has ONE header row, with no grip (owner)**: `title`, the X and, once the content
  outgrows the first stop, a chevron to the full screen and back. A body never repeats the title
  or a Close button.
- **Apply and Cancel are the header's ✓ and X (owner)**: at opposite ends, since a pair at the end
  of a long form scrolled away. Pass `onApply` + `applyLabel` (the words a button would show),
  `applyDisabled` and `dirty`: on `<Sheet>`, on the `<SheetForm>` of a form inside it, or through
  `useSheetHeader` from any other body. `dirty` makes every close ask first.
- **These keep their button in the body**: a destructive hold, an action that navigates, shares or
  opens another sheet, a step back inside the sheet, and the one typed option in a sheet of
  one-tap choices (the rest ± sheet), where a ✓ would read as applying the whole sheet. A picker
  whose tap IS the choice has no ✓.
- **`applyAt="thumb"` moves the ✓ to the bottom-right corner (owner)**, for a sheet worked
  one-handed between sets (`WeightCalculatorSheet`, `SwapScopeSheet`); every other sheet keeps it
  in the header. Never draw one at each end. A plain body then ends in `<SheetEndRoom />`; scroll
  bodies keep that room themselves.
- **Pick the size by content**: no `snapPoints` hugs the content, `PICKER_STOPS` is for option
  pickers, and `openFull` (owner) is for a lot to read or a long list, so it rises as a screen of
  its own. Small pickers stay small.
- **A body with no height of its own (a FlashList) needs `<Sheet fill>` and a `flex: 1` body**;
  content-sized, it opens as its header alone.
- **A form in a sheet is a `<SheetForm>`**, which reveals the focused field; a bare
  `ScrollArea inSheet` never follows focus on iOS. With something after the scroll body, pass that
  body `beforeFooter`.
- Tests of what a sheet holds stub it with `@/test/sheet-stub`.
- **`Switch` keeps its track dark and gives lime to the thumb alone (owner)**: a lime-flooded
  track was too bright. Its palette is `switch-style.ts`.
- **Read `docs/ui/sheets.md` before** changing `Sheet`, `sheet-math.ts` or `sheet-bottom.tsx`, or
  when a sheet flickers, opens invisible or moves the screen behind it.

## Holds and toasts

- **`<HoldButton>` fires on its own timer**, never `Pressable.onLongPress`: Pressability drops its
  timer when a held finger drifts ten points, so the fill reached 100 % and nothing fired.
- **A toast drops in under the top chrome of the focused screen** (`top-bar-anchor.ts`), whose
  height is measured, never a constant.
- **Only an upward swipe or a tap dismisses a toast.** Its pan still claims sideways drags
  (`toast-swipe.ts`), or their release would count as a tap. Only the launch's first toast
  explains the swipe.

## Strips and fades

- **Whatever paints a fill declares it**, so a fade inside melts into the real colour. `Card` and
  `Sheet` do; a one-off box wraps its strips in `<OnSurface surface>`, or
  `<OnSurface tint={{ token, alpha }}>` for a translucent fill, beside its class.
- **A strip runs to its surface's edge (owner)**: when it spans a container's full padded width,
  pass that padding as `bleed` (`gutter.ts`). A strip that shares its line or sits in a nested
  inset box takes none. Inside a FlashList the gutter goes in `contentContainerStyle`, or the
  list's frame clips the bleed.
- **A fade follows the scroll (owner)**: clear at an end, whole a fade's depth away, with no timer
  (`edge-fade.ts`). A scroller re-reads its geometry at the end of a drag and of a fling too,
  since a throttled `onScroll` misses a fling's last frame. `ScrollArea` tracks it on the UI
  thread, so a list never re-renders as it scrolls.
- **Fades use the native `experimental_backgroundImage`**, never a gradient dependency, with
  colours from the tokens.
- **Selectors draw every label at ONE size (owner)**: `SegmentedControl` shares its track while the
  widest label fits and scrolls past that. The primitive decides, never the caller.
- **An option's `icon` is for a glyph that says it faster than its label** (the meals), never
  decoration on every row.

## Fields and feedback

- **An empty control is an empty box (owner; root, "No placeholders")**: `Select` and `TagPicker`
  take a `label` and a `hint`, and speak their choice with their name.
- **"Read more" is a `ReadMoreButton`, never a link (owner)**: `TextLink` is only for navigation
  and knowledge, and two lime underlines read as two links. An in-place toggle passes `expanded`;
  one that opens the rest elsewhere leaves it out. In a list, give each a spoken name that says
  which.
- **A number a tool moves up and down is a `RangeField` (owner)**, metrifitness.com's calculator field
  ported: keep its step, rounding and out-of-range message equal to the web's. A clamp is always
  said, and a field left as it was reports nothing, or a unit round trip would rewrite the stored
  value.
- **Haptics fire on a change**: the pickers, switches, steppers and `RangeField`'s ± (never its
  slider), holds, reorder drags, and the session's sets, effort and rest. Rest-over has none,
  since the alarm already buzzes.
- **There is no in-app haptics setting**: Android follows the system's touch-feedback switch. A new
  cue in `lib/haptics.ts` needs a fallback every API level has.

## The text hierarchy

- **Type is px and spacing is rem ×14**, both pinned in `tailwind.config.js` and held by
  `tailwind-config.test.ts`. App copy never goes under 12 dp (owner); only a count or a mark in a
  badge, and share cards, may.
- **One ink and size per role (owner)**: `typography.ts` lists the roles, their sizes and where
  each goes; `typography.test.ts` holds their order and contrast. A caller with its own size takes
  the role's ink (`withInk` swaps it).
- **Use the one component for each job**: a field's name is `FieldLabel`, a page's purpose
  `ScreenLead` (a disclaimer in its `note`), a warning or an aside `Notice`, a short list of
  sentences `BulletList`, a sheet's purpose `Sheet`'s `lead`.
- **A refused submit announces once, the first invalid field** (`useSaveForm`). `Input` never
  announces its own error, or several would speak at once. A screen that refuses inside its
  `onSave` (the account forms) announces its own refusal.
- **A heading that is a value holds one line**: `FitText`, or `SectionLabel`'s `fit`, takes whole
  forms longest first, so no ellipsis makes "Nov 2…" another day.
- **A row is its name over a data line**: `ITEM_TITLE` or `CARD_TITLE`, then `META_TEXT` for data
  or `LEAD_TEXT` / `HINT_TEXT` for a sentence. A label beside its value is ink-300, the value
  ink-50. A control's own states keep their palette: the roles are for copy.

## Containers

A `Card` marks off ONE group of content on a page that holds several (owner: "a container is for
delimiting something… only when it is required").

- **One level: never a box inside a box.** Inside a card, part a sub-group with a hairline
  (`border-t border-ink-700 pt-4`) or space. A control keeps its outline, and `sunken` is for code
  and formulas. `EmptyState` drops its own box inside a card.
- **A page or a sheet with one subject draws no card around it**: the screen is the container.
- **A heading's lone companion needs no card**: one line of copy, one button or one row sits on the
  surface under its `SectionLabel`.
- **A list of rows is one card in slices** (`cardSlice`, never a copy of its classes) or rows
  between hairlines. A card per row is only for objects of their own to open (a program, a
  check-in).
- **Ruled sections (owner)**: give a `SectionLabel` its `rule` when the section before it ENDS on
  the bare page (a lone row, a control, a button, paragraphs), so nothing shows where it stops.
  Leave it off a screen's first section, under a card, between a title and its own content, in a
  sheet's short list, and where groups already carry a mark (the timeline's months). A component
  that heads a section takes `rule` from the screen, the only one that knows what is above.

## Lists and stat rows

- **Long lists are a `FlashList` that IS the scroller**, on a non-scroll `Screen`: inside
  `Screen scroll` it renders every row. The search stays fixed above the list and the rest rides as
  `ListHeaderComponent`. A short bounded list stays a plain map.
- **Stat rows shrink, never wrap**: every row is a `<StatRow>` of two or three `<Stat>`, and four
  go two by two. Calories with their macros are always `MacroStats`.
- **A list row never carries a third column of copy** beside its name: it rides on a line under it.
- **Reordering is a drag over a phantom slot (owner)**: `ReorderList` of `ReorderRow`s, the order
  persisted on the drop. The gutter sits on each block, never on the list's content, where Yoga
  misplaces the slot. A screen reader moves rows by "Move up" / "Move down", so a new reorderable
  list needs them too.
- **`autoscrollSpeedByDepth` is our patch** to `react-native-reorderable-list` (`patches/`), fed by
  the session's strip alone; upgrading the library means redoing it.

## Charts

- **`TrendChart` is for a series over time, `BarChart` for bars per period**; `CalcChart` stays the
  calculators'.
- **Every word is React Native `Text`, and Skia draws shapes only**: canvas text ignores the OS
  font size.
- **Tell series apart by mark, never by hue alone**: a goal dashed, an average solid, and a bar's
  own colour said again in its caption.
- **Compare before storing anything from `onScaleChange`**: the chart calls it on every render, so
  storing each call loops. Read axis values from `yScale.domain()`, which is niced, not from the
  domain passed in.
- A pick belongs to the series as drawn (`seriesKey`), so new data drops it. Charts have no
  entering animation.
- **`victory-native` stays on 42.x**: 43 imports a renamed `react-native-skia` package, not the
  `@shopify/react-native-skia` Expo SDK 57 ships.

## Deferred mounting and focus reads

- **"After the transition" means the navigator's `transitionEnd`** (`useTransitionSettled`).
  `InteractionManager.runAfterInteractions` is a stub in RN 0.86 that runs inside the push.
- **A synchronous read refreshed on return goes through `useFocusRead`**; reading in the focus
  event or on every render stuttered the tab animation.
- **Heavy blocks mount through `<Deferred>`**, staggered by `order`, so a push paints its header
  first. A skeleton holds their place; a spinner is only for work the user started.
- **A push only fades once**: a nested `Screen` skips its blocks' `FadeInUp`, since
  `fade_from_bottom` already fades the page in. Tabs keep theirs, as they mount with no push.
- **Read `docs/ui/deferred.md` before** adding a `<Deferred>` block or writing its skeleton.

## Spotlight

- **The pull (owner)**: at the top of a tab, pull down and let go once it says so. Only the four tab
  screens opt in (`TabScreen`). A screen reader opens search from the gear's Search action, so keep
  both ways in.
- **Never put a gesture detector on the scroll view**: a `Gesture.Native` + `Pan` wrapper stole its
  touches and nothing scrolled. The pull only listens, to the scroll view's drag events and the
  finger's raw touches, because no single one reports it on every platform (`pull-hold.ts`). Drop
  neither.
- **The palette (`features/spotlight/`)** is a plain list with the search field at the BOTTOM, in
  the thumb's reach. It must not resize as results come and go (`fill`).
- The keyboard's search key opens the first hit for the field as it stands, not for the debounced
  list, and a pick is taken once per open.
- `useSpotlight` lives in `context.ts`, apart from the provider, so the menu and the tab frame load
  neither SQLite nor the guides.

## The jump row

- **Train, Metrics and Nutrition name their sections (owner)** through `<TabScreen jump>`. A new
  section needs its `SectionLabel`'s `anchor` AND its stop in the feature's `jumps.ts`, in page
  order.
- **Subsections are listed in the sheet, never as chips (owner)**: a `JumpItem`'s `subsections`,
  each block wrapped in `<JumpAnchor anchor>`.
- **The pinned row is a copy OUTSIDE the scroll view.** A sticky header there measures where it is
  not drawn, so its taps were cancelled.
- **A strip that follows a focus glides through `useScrollGlide`**, never the scroll view's animated
  scroll, whose momentum swallows every tap on the strip.
- **Read `docs/ui/jump-row.md` before** changing `SectionJump.tsx`, `section-jump.ts` or
  `scroll-glide.ts`.
