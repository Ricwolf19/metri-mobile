# UI primitives (`src/components/`)

Read with the root `AGENTS.md`, which holds the app-wide UI conventions (screens, tokens, forms,
overlays, motion, text, accessibility). This file holds the primitives' own rules.

## Screen, the top bar and the keyboard

- **The top bar's hairline** (root, "Screens"). The bar is ink-900 like the page and draws its hairline
  only while content sits under it (`scroll-edge.ts`, iOS's scroll-edge look): a scroll `Screen`
  feeds it from its own scroll view; a static one whose list scrolls itself right under the bar
  makes a `useScrollEdge()`, hands it over as `scrollEdge` and gives the list its `onScroll`
  (`useReorderableScrollEdge` for a `ReorderableList`), with `TOP_BAR_GAP` in the list's content;
  content pinned under the bar (a search above its list) keeps a fixed `pt-2` instead.
- **The room around the bar's content** (owner's report, 2026-12-03: on the session summary the
  Reopen pill sat 2 dp from the status bar and from the hairline, so a scrolled page ran into
  it). `TopBar`'s row keeps `py-2` — 7 dp, `TOP_BAR_GAP`'s room — above and below whatever it
  holds: a two-line title, a larger font, a 44 dp pill grow the bar instead of touching its
  edges. The back target stays 44 dp and gives back in negative margin (`-my-1.5`) what it takes
  beyond the 34 dp line, so a bar of one line, or a title and subtitle, stays 48 dp; an action
  draws at the 31.5 dp disc (`IconButton`, slopped to 44) and keeps that height too.
  `titleScroll` keeps the title on ONE line that scrolls sideways (`ScrollRow`, its edges
  fading) instead of growing the bar — the session's split name, read over the work area — and
  it stays the page's `header`. Under the row, while a session runs, sits the session bar
  (`ActiveSessionBar`, `src/features/training/AGENTS.md`), inside `TopBarFrame`: the frame
  measures both into the toast anchor and draws its hairline under both.
- **`Screen` and the keyboard.** The `footer` rides the keyboard (`KeyboardStickyView`);
  a scroll `Screen` keeps `KEYBOARD_CLEARANCE` (`components/ui/keyboard-room.ts`: a hint, then the
  next field or the Save) plus the lifted footer between a focused field and the keyboard, and a
  static one pads to the footer's top — measured from where its body really sits on screen
  (`automaticOffset`): read relative to its parent it sat at y 0 under the top bar and padded short
  by the bar and the status bar, so the workout screen's docked controls stayed behind the
  keyboard. A screen with its own `KeyboardAwareScrollView` uses the
  same constant (the workout screen adds its docked unit's measured height — the rest timer and
  the set's ± bar — which rides the keyboard in the static `Screen`'s padding) — at 24 every
  action under a field sat behind the keyboard.
- **The push and the return are the keyboard's own frames** (owner's report 2026-12-03: the
  page went back "too quickly, or in parts"). keyboard-controller already scrolls per frame of
  the keyboard; two of its rules made the return jump, and `Screen` sidesteps both. A hide closes
  the room the push scrolled into past the content's end by running that whole gap back over the
  keyboard's travel: on a page shorter than its frame the gap counted the empty frame too, so the
  page fell back faster than the keyboard and sat still before it had gone — a scroll `Screen`'s
  content is never shorter than its frame (`flexGrow: 1`), so the gap is the push and the return
  mirrors it. And a hide returns the page to where it sat before the push STARTING from where the
  push left it, so a page the lifter had scrolled meanwhile jumped there first: a drag with the
  keyboard up takes the page over (`useKeyboardTakeover`, `takenOver` in `keyboard-room.ts`:
  `disableScrollOnKeyboardHide` until the keyboard's `didHide`), and the hide leaves it where they
  left it, closing only the room under its end. Any `KeyboardAwareScrollView` of a screen's own
  takes the same two (the workout screen's content is already `grow`).
- **The keyboard hands off to the next tap** (owner's report, 2026-12-21: the session's ✓ with a
  set field focused opened the effort sheet while the keyboard was still falling, and the sheet,
  which rides the keyboard, sank mid-rise; and a tap on any other control left the keyboard up
  until another field took focus). Two rules, `keyboard-handoff.ts` (pure, vitest):
  **An overlay asked for with the keyboard up rises once it has hidden** — `Sheet` and
  `DialogView` read their `visible` through `usePresentAfterKeyboard`, which dismisses the
  keyboard and presents on its `didHide` (`KeyboardController.dismiss()`'s promise), with
  `KEYBOARD_HIDE_FALLBACK_MS` only as a fallback, never a fixed delay; with no keyboard up it
  opens in the same frame. Every caller gets it; none waits on its own. `BlockingOverlay` is left
  out: its work starts on its `onShow`. **A tap outside a field dismisses the keyboard as it does
  its job**: `KeyboardTapAway` at the app's root (`_layout.tsx`; a Modal's touches reach it
  through the React tree) dismisses on the end of a TAP — a drag keeps the keyboard, a page
  scrolled with it up being the lifter's (`useKeyboardTakeover`) — while the scrollers keep
  `keyboardShouldPersistTaps="handled"`, so the control still gets the first tap. What keeps
  the keyboard spreads `keepsKeyboard` (its `onTouchStart` bubbles first): a field's box
  (`Input`, so its clear or show button and a tap on another field; `SetInput`), a
  `RangeField`'s − [field] + row and the session's docked ± bar, which step the number being
  typed. Nothing moves focus elsewhere to get rid of a keyboard.

## Overlays and sheets

- **iOS frosts, Android dims, and that is deliberate**: iOS blurs the window, so `BlurView` works inside a `Modal` with no setup, while
  Android's blur copies a target view hierarchy into a bitmap every frame and our overlays live in
  modals — a separate native window with nothing in reach to sample. Without a `blurTarget` the
  native view silently renders NO blur (the method falls back to `'none'`), and naming one around
  the whole app drags the entire tree through a per-frame capture: it arrived late, stuttered and
  destabilised the render pass. Don't retry that. Never animate the blur layer either — changing a
  blur view's opacity recomputes the effect per frame; only the dim carries a transition.
- **`<Sheet>`.** An overlay's resting state must be visible without any animation running
  (root, "Motion"). The ONE exception is `<Sheet>`, whose `shown` (0 closed … 1 open) starts CLOSED: `Animated.View`
  paints its first frame from the shared value as it is at mount, so starting open drew every
  first open fully shown for a frame, then dropped it below the edge to rise (the "double
  render" seen in the gym). Its rise is a `useLayoutEffect` keyed on an open counter that
  re-runs on every open and every close plays the fall before the Modal unmounts; the
  memoization bug was an effect that did not re-run, not this shape. If a sheet ever opens
  invisible, that layout effect is the first suspect. The slide travels the sheet's height CAP
  (`sheetTranslate`: it can never be taller, so nothing waits on a measurement) and the scrim
  follows `shown` alone (`scrimOpacity`) — dividing by the measured height, which lands a frame
  late, dimmed, cleared and re-dimmed every first open.
- **The sheet's header, not a grip** (owner's call, 2026-12-02, after FatSecret: dragging a grip
  was the hard way). Every sheet opens with ONE header row: its optional `title` on the left (the
  body's gutter, so it lines up with the body), and in the corner the X (`IconButton`, "Close")
  and, on a sheet that can grow, a chevron beside it — ^ takes it to the FULL stop, v back to its
  first stop. The two
  sit `gap-5` apart (17.5 dp), so their 8 dp slops never overlap (at `gap-3` a tap between them
  was a toss-up). "Can grow" is `computeStops`'s, and it is the DEFAULT (owner's call,
  2026-12-03: the weight sheet and others had no way to full size): `expandable` (opt out with
  `false`) and content that overflows the first stop (the latch) — the content-sized default's
  first stop is `FIT_CAP` (92 %), and a single explicit stop gets the full one above it — so a
  sheet that fits stays small with no chevron that would stretch nothing. The top stop of such a
  sheet is always the full one, whatever percentage the caller wrote, and so is any stop that
  would reach the status bar (`'100%'`). Once latched the sheet STRETCHES to its stop (`stretch`
  → `minHeight`), so ^ fills the screen even where the content ends sooner.
  **The full stop is the WHOLE screen, a screen of its own** (owner's call, 2026-12-03: "no space
  left at the top… like a new dedicated screen"): the surface runs under the status bar and pads
  its header below it (`statusPad`; the frame is the larger of the window and the safe-area frame,
  since an Android window may stop short of a bar), its top corners square off and its hairline
  fades over the last 28 dp (`screenShare`), and with the keyboard up the bottom inset the lift
  tucks away counts as room (`keyboardLimit`'s `cover`), so no scrim and nothing behind shows
  above it. There only the X and hardware back close it: the scrim's tap is off (`disabled`) and
  a pull on the header collapses it, never closes it (`atFullStop` holds the drag at the first
  stop; a swipe down lands on the stop below, `restStop`). From a lower stop, where the scrim
  shows, a tap on it and a pull down still close. `openFull` rises at the full stop when the
  content cannot fit the first (the session's weight sheet, `['50%', '100%']`); content that
  fits still opens small. The
  chevron's direction is JS state keyed on the open counter (null until a resize: an open rests
  where it rose), told by every resize (`toggleTarget` / `isExpanded` / `restStop`,
  `sheet-math.ts`). The resize is a timing (`SNAP_MS`), which
  follows the system's reduced motion. The X, the scrim and hardware back close it; a drag on the
  header still resizes and a pull down closes, as secondary gestures that cost nothing (the pan
  leaves short movements to the buttons). Content-sized sheets keep their size — a small one
  stays small; only its grip became the X row. Callers that head their own body still do, under
  the header (a new sheet passes `title` instead, as the pickers do: `OptionSheet` and `TagPicker`
  head theirs with the field's name, which used to scroll away with the options); a caller's own
  Close button duplicates the X
  and goes (the load preview's did).
- **Apply and Cancel are the header's ✓ and X** (owner's call, 2026-12-10, replacing "a form's
  Cancel beside its Apply stays": the pair scrolled away under a long form, and the session's
  weight sheet cost a scroll before every Apply). A sheet that holds a form or applies a choice
  ends its header in a ✓ — `IconButton tone="brand"`, the one accent disc, named by `applyLabel`
  with the words its button used to show ("Save", "Add to Lunch", "Copy to 3 days") — and its X
  moves to the LEADING end as the Cancel (spoken "Cancel"): the two opposite answers at opposite
  ends, never side by side, as Material's full-screen dialog and iOS's sheets place them; the
  chevron stays `gap-5` before the ✓. No Apply, Save, Add or Cancel button is left at the end of
  a sheet's body — except in a sheet of one-tap choices with one typed option beside them (the
  rest ± sheet's "Use 2:15"): a ✓ there would read as applying the whole sheet. The props (`SheetHeaderProps`, `sheet-header.tsx`): `onApply` + `applyLabel`
  (required together), `applyDisabled` and `dirty`, plus `title`. The sheet's owner sets them on
  `<Sheet>`; a form that lives INSIDE the sheet (keyed by `useOpenKey`) sets them on its
  `<SheetForm>` — `onApply={() => form.submit()}`, `applyDisabled={!form.canSave}`,
  `dirty={form.isDirty}` — and any other body through `useSheetHeader` (the copy calendar); the
  body's wins, its title falling back to the sheet's, and its callback is read only on a press.
  The ✓ goes through the form's own gate (`submit`), and the sheet adds its own: shut from the
  press until the render after it, and for good while the sheet falls (a second tap there
  applied twice). `dirty` makes every hand-made close — the X, the scrim, hardware back, a pull
  down (which settles back) — ask first, `useUnsavedGuard`'s words: Save and leave (only while
  the ✓ is open), Discard (held, as every irreversible action), Cancel. The question is asked
  from INSIDE the sheet's Modal (`DialogView`, the provider's dialog without the provider): on
  iOS a root Modal cannot present over a sheet's. What keeps its button in the body: an action
  that is not the sheet's answer — a destructive hold (remove an entry), a Start that navigates
  (the split preview), Share (the composers), Restart or Download (the update), a step back
  inside the sheet (the food search's Back), an action opening another sheet (an entry's Copy to
  other days) — and a picker whose tap IS the choice (`OptionSheet`, the effort sheet, the jump
  sheet) has no ✓ at all. Tests that stub the sheet use `@/test/sheet-stub` (the header's X and
  ✓ named and fed as the real one's).
- **The thumb ✓, the one exception to the header's** (owner's request, 2026-12-21: "I train
  one-handed and it's always at the top"; the old full-width Apply and Cancel bars took too much
  room). A sheet worked between sets passes `applyAt="thumb"` (on `<Sheet>` or its `SheetForm`):
  its ✓ leaves the header for a round 56 dp lime disc over the body's bottom-right corner, 16 dp
  in from the edge and above the bottom safe area — the keyboard, which covers that strip, lifts
  it with the sheet — named by `applyLabel` and gated as the header's. The header then keeps only
  the X, in the corner, spoken "Cancel": ONE ✓ per sheet, never one at each end. The body keeps
  that corner clear after its last row (`endRoom` through `sheet-bottom.tsx`: `ScrollArea inSheet`
  adds it to its trailing spacer, `SheetForm` reveals a focused field above it, a plain body ends
  in `<SheetEndRoom />`). Thumb sheets: the session's load sheet (`WeightCalculatorSheet`) and the
  swap's scope (`SwapScopeSheet`). Not the rest ± or the effort sheet: one tap there IS the
  choice, so they have no ✓ to move. Every other sheet keeps its ✓ in the header.
- The sheet's LAST scroll body (`ScrollArea inSheet`, so `SheetForm`, and `ExerciseList inSheet`) runs through the
  sheet's bottom safe area to the physical edge — ONE rule, `useSheetBleed` (`sheet-bottom.tsx`):
  a negative margin of the inset, a trailing spacer as tall after `SHEET_END`, the bottom fade
  riding up by `covered` while the keyboard hides that strip; one with a footer after it passes
  `beforeFooter`, and ScrollArea's outer box never takes bottom padding. A ScrollArea keeps a
  tap on its buttons with the keyboard up (`keyboardShouldPersistTaps="handled"` by default). A body with no height of its own (a FlashList) needs `<Sheet fill>`
  and a `flex: 1` body — content-sized, the add-exercise sheet opened as its search alone and the
  spotlight resized under the finger; every other sheet hugs its content. **A sheet owns the
  keyboard**: keyboard-controller reports a keyboard opened inside a Modal (and the event a Modal
  fires as it attaches) to EVERY listener, so the screen behind padded and scrolled for a field it
  could not see. A sheet counts itself up from its first frame to the end of its fall
  (`holdSheetOpen`, `sheet-open.ts`) and the screen behind passes `enabled={!useSheetOwnsKeyboard()}`
  to its keyboard-aware scroll view, avoiding view and sticky footer (`Screen` does; so does the
  workout screen, from a leaf around its scroller so a keyboard showing re-renders that alone) —
  handing over only while no keyboard is up, so neither side's keyboard is cut off mid-animation;
  a screen that MOUNTS under a sheet starts with the sheet owning it (the spotlight pushes a
  screen while its search keyboard is still up). Its Modal is edge to edge on both bars (`statusBarTranslucent` +
  `navigationBarTranslucent`, as is `BlockingOverlay`'s): short of the navigation bar, an older
  Android sat the sheet above the bar and could shift the screen behind at the end of its scroll.
  A sheet with no `snapPoints` fits its WHOLE content up to 92% of the screen
  (a form shows every field at once), and the full screen past it; option
  pickers pass `PICKER_STOPS` (half, and the full screen from the header's chevron when the list
  is longer). **A sheet that shows a lot rises as a screen of its own** (owner's call,
  2026-12-10: "places that show a lot of content should take the full screen instead of
  rendering half"): `openFull` on the details, the reading and the long lists — the weight
  sheet, a day's detail, a split's preview, a program's quick view, a muscle's breakdown, a
  section's manual, the guides' browser, the session's add-exercise list and the food search of
  a recipe or a saved meal — so each opens at the full stop once its content runs past the
  first, and its chevron takes it down; one that fits still opens small. Small pickers stay
  small (`OptionSheet`, `TagPicker`, the swap and jump lists, a guide's headings). The rise starts in a layout effect — a plain effect drew the first open
  fully shown for a frame, then jumped away to rise. With the keyboard up a sheet rides it at its
  own height while that fits under the ceiling and shrinks only past it (`keyboardLimit`). A sheet
  holding a form uses `<SheetForm>` (not a bare `ScrollArea inSheet`): once the keyboard settles, a
  field the keyboard covers comes up just far enough for itself and `KEYBOARD_CLEARANCE` under it,
  never past its label, and a field already in view stays where it was tapped
  (`fieldRevealOffset`, measured without the safe-area strip under the keyboard) — a plain
  ScrollView never follows focus on iOS, and pulling every focused field to the top shoved the form
  around on each tap.
- The `Switch` keeps its track dark (ink off, a lime tint over the
  card on) and gives lime to the thumb alone, which slides and grows on ONE reanimated progress
  (180 ms ease-out, `ReduceMotion.System`) that starts AT the value, so its resting state draws
  with nothing running (owner's call, 2026-12-01: the lime-flooded track was too bright; palette
  in `switch-style.ts`).

## Holds and toasts

- **`<HoldButton>`** (every irreversible action, root "Editors"). Its fill leads with a soft edge (`SOFT_EDGE`, a ramp in the fill's own tint, on a track that runs that
  far past the button so the solid part still reaches the end as it fires): paint only, where a
  hard line used to sweep across. Its firing is the component's OWN timer (armed on press-in,
  disarmed on press-out), never
  `Pressable.onLongPress`: Pressability drops its long-press timer when the finger drifts more
  than ten points while the press stays active, so a thumb that moved watched the fill reach
  100 % and nothing fire.
- **Toasts** (root "Editors": a toast only tells what the screen can't show). A toast drops in under the top chrome of the screen in focus — its top bar, or the status bar alone on a tab — by ONE rule
  (`top-bar-anchor.ts`: a bar claims its measured height while its screen is focused, and a
  release clears only its own claim, so the blur of the screen below never undoes the bar on top;
  the old `insets.top + 60` hung every tab's toast under a pill that is gone), gliding when a
  change of screen moves the anchor, and leaves with an UPWARD swipe (a heads-up banner's gesture), never a sideways one.
  Its message is `ITEM_TITLE`; only the launch's first toast says "Swipe up to dismiss"
  (2026-12-21: the line under every toast was noise).
  Its pan claims a sideways drag too (`PAN_SLOP` both ways) and only `swipeDismisses`
  (`toast-swipe.ts`: up, and more up than sideways) lets it go: with the pan failing sideways, the
  press underneath survived the drag and its release dismissed the toast like a tap.

## Strips and fades

- **A strip's fade** (root: a strip of badges scrolls, it never wraps). A fade must match the fill under it, so whatever PAINTS a fill declares it: `Card` (by its
  `surface`) and `Sheet` wrap their content in `<OnSurface>` (`components/ui/surface.tsx`; nothing
  declared = ink-900), a one-off box wraps its strips in `<OnSurface surface=…>`, and a
  `ScrollRow`/`ScrollArea` placed straight on one takes `surface`. A TRANSLUCENT fill
  (`bg-red-500/10`, `bg-ink-850/40`) is declared as `<OnSurface tint={{ token, alpha }}>`
  beside its class, and the fade ends in that tint laid over the surface beneath it
  (`tintedFill`: one opaque colour computed from the tokens, never raw hex — a Tailwind stock
  colour the app tints with, like `--red-500`, gets its channels in `tokens.ts`). Owner's
  report: fading into the card instead, the skipped set's red row ended in a dark band. The
  gradient is RN's native `experimental_backgroundImage` (New Architecture), never a new
  dependency, its colours from the tokens. **A strip runs to its surface's edge** (owner's
  report 2026-11-24: content stopped at the padding line and its fade left a band of bare
  background beside the edge): one that spans its
  container's full padded width passes `bleed` = that padding (`gutter.ts`: `SCREEN_GUTTER` px-5,
  `CARD_GUTTER` p-5, `TIGHT_GUTTER` p-4, `SHEET_GUTTER` the sheet body's 20 — rem is 14, so px-5
  is 17.5) and its content keeps the same padding inside, so nothing moves at rest. Never bleed a
  strip that shares its line (a label beside it, the session strip while a chip is lifted) or sits
  in a nested inset box; inside a FlashList the padding goes in `contentContainerStyle`, or the
  list's own frame clips the bleed. The gradient is an eased curve (1 − smoothstep, 9 stops; row
  32 dp, area 36): opaque at the edge, never the solid band it once opened with, whose kink read
  as a hard cut. A `ScrollRow` keeps a chip's tap with the keyboard up
  (`keyboardShouldPersistTaps="handled"`, like every scroller holding buttons): by default the row
  spent it on dismissing the keyboard, so a "Last training" weight needed a second tap after typing. `ScrollRow` and `ScrollArea` re-read their geometry on `onScrollEndDrag` and
  `onMomentumScrollEnd` as well as `onScroll`, because a throttled `onScroll` misses the last frame
  of a fling and leaves the fade over the very item just scrolled to.
- **A fade follows the scroll** (owner's report 2026-12-03: at an end it vanished at once, and
  came back whole a pixel away). Its opacity is the content still hidden past its edge over the
  fade's depth (`edgeRoom` past the scroller's slack, then `fadeOpacity`, `edge-fade.ts`): clear
  at the end, whole a depth away, in step with a slow scroll both ways — no timer, nothing
  animated. `ScrollArea` keeps that room on the UI thread (`makeEdgeTracker` writes two shared
  values from its scroll events, `EdgeFade` maps them, the bottom one still riding the keyboard
  by `covered`), so its list never re-renders as it scrolls; `ScrollRow` re-renders per scroll
  event anyway (its centring keeps the geometry), so its fades take the opacity in that render
  — nothing more per row at rest, which matters where rows repeat down a list. `edgeRoom` and
  `fadeOpacity` are worklets, for a strip that tracks its room on the UI thread (the session's).
- **Selectors draw every label at ONE size** (owner's report 2026-12-02: the meal ideas' filter
  drew "Breakfast" smaller than its neighbours, each label shrinking to fit on its own, and
  nothing said more options were there). A `SegmentedControl` shares its track equally while the
  widest label, at its natural width, fits its share (`segmentsFit`, `segment-fit.ts`: measured
  off screen by an invisible column of the faces, hidden from touch and screen readers, fitted
  until both widths land so two or three short options draw right on the first frame); past that
  the track becomes a strip that scrolls (`ScrollRow fill`, the track's padding as its bleed, the
  fades in the track's ink-800, the track clipping them inside its border), each segment as wide
  as its label, and it opens on the chosen one (`centerX`; `ScrollRow` spends that one shot only
  once the row overflows). No caller picks: the rule is the primitive's, so a Spanish label or a
  large font scrolls where English fits. The chosen segment stays a light pill (a shape, never
  colour alone), every target 44 dp — a `md` segment is 37.5 dp (a 20 dp `text-sm` line,
  `py-2.5` at rem 14) and an `sm` one 27 (`py-1`, the same 14 dp text), slopped to 47.5 and 51,
  and a `ChipRow` or jump-row pill is 36 (`py-2` and a 1 dp border), slopped to 48. The track is
  one `radiogroup` named by the label, each segment a `radio` (`checked`, `disabled`). A `Segment` and a `ChipItem` take an
  optional `icon`
  (Iconoir, from the barrel) drawn before the label in its ink — for options a glyph says faster,
  like the meals (`nutrition/meal-glyphs.ts`); never decoration on every row.

## Fields and feedback

- **No placeholders** (root; owner's report 2026-12-01: an empty control is an empty box). The sweep that day took it out of `LoadPickerField`
  (the unit stays; its dumbbell glyph went later that day, owner's call: the number alone;
  empty, its spoken name is "Weight (kg)"), `Select` and
  `ControlledSelect` (no `placeholder` prop: "—" on a new exercise's equipment is now its hint,
  "Optional: …") and `TagPicker` (no `placeholder` prop: "Pick at least one muscle" is its
  `hint`), and the never-drawn "Pick a time" of `StartTimeField`, whose value is always a time.
  A `Select` or `TagPicker` is named by its `label` (`Select` takes `accessibilityLabel` when a
  section label names it) and speaks its choice with it ("Equipment: Barbell").
- **"Read more" is not a link** (owner's call, 2026-12-03: a program's "Read more" sat over its
  guide's link, both lime and underlined, and read as two links). `TextLink` — lime, underlined,
  role `link` — is ONLY for navigation and knowledge (a guide, another screen, a page out).
  Showing more of the copy right above it is `ReadMoreButton` (`components/ui`): the accent
  words with a plus ("Read more +"), a minus once open ("Read less −"), NO underline, role
  `button`, 44 dp through its slop. An in-place toggle passes `expanded`, so a screen reader hears
  the state; one that opens the rest elsewhere (a card's detail) leaves it out and keeps the plus.
  A list of them takes a spoken name that says which ("Read more about {name}"). `ClampedText`
  draws it; never draw "Read more" as a `TextLink` or by hand.
- **A number a tool moves up and down is `RangeField`** (`components/ui`, owner's call,
  2026-12-01: metrifitness.com's calculator field, ported): the label on the left with the value and its
  unit on the right (`useNumberFormat`), a − [field] + row (44 dp buttons, `haptic('tap')`,
  disabled at the ends) and a slider under it — a 10 dp ink track, a lime fill, a white thumb in a
  lime ring. ± moves by `step` from wherever the value is — the number being typed, if any, and
  its ends follow it; the slider snaps to the step counted from `min` (Radix's rule); a typed
  number stays a draft until blur, then lands rounded to two decimals and clamped (`parseDecimal`
  reads either separator) — never silently: a clamp writes metrifitness.com's "Enter a value from {min}
  to {max}." under the field (`input.outOfRange`, the ends with the unit in the lifter's number
  style) and `announce`s it once, until the next valid edit (a ±, the slider, a number typed in
  range, a value set from outside; `typedInRange`) — and a field left as it was reports nothing (a
  measured field turns what it shows back to kg or cm, so an unchanged 154.32 lb rewrote its 70
  kg) — the maths is `range-math.ts`, tested on vitest. The slider is gesture-handler +
  reanimated, no native dependency: a tap or a sideways drag picks on the UI thread and reports a
  value only when the step changes, a vertical drag fails so the screen scrolls, and its resting
  place is laid out in PERCENTAGES from the value, so it draws right on the first frame with
  nothing measured or running (the measured width only turns a touch into a value). A screen
  reader hears one `adjustable` control (the label, the value with its unit, `increment` /
  `decrement` a step) and the two buttons.
- **Touch feedback** (root: `lib/haptics.ts`, a named cue). Android plays through `performAndroidHapticsAsync`
  (`View.performHapticFeedback`), which follows the system's own touch-feedback switch — so there
  is NO in-app setting — and needs no VIBRATE permission; the richer constants exist only from
  Android 11/14 and throw below, so every cue carries a fallback and a refused constant is never
  tried again. Calls are fire-and-forget and swallowed. Where it fires: the primitives' changes
  (`ChipRow`, `SegmentedControl`, `OptionSheet`, `Switch`, `Stepper`, a `RangeField` ± — never
  its slider's steps —, a `WheelPicker` row passing the band), a `HoldButton` (a tick as the fill starts, `heavy` as it fires), and the session —
  ± steps (a tick as a hold opens the step strip, `confirm` as a preset is kept), a change to the rest (`tap`), a set logged or corrected, an effort picked, a chip lifted / moved / put down, the
  workout finished. Rest-over has none: the alarm's repeating buzz (`lib/sounds.ts`) already is
  one.

## The text hierarchy

- **Type is px, spacing is rem** (owner's report, 2026-12-21: title, lead and hint blurred
  together, every hint and label under Material's 12 sp floor). `tailwind.config.js` pins
  `text-xs`…`text-6xl` to Tailwind's nominal px (= dp) with their line heights (xs 12/16, sm
  14/20, base 16/24, lg 18/28, xl 20/28, 2xl 24/32) and `leading-3`…`leading-10` to the px they
  name, while spacing stays rem ×14 (`tailwind-config.test.ts`). The sizes below are dp. Nothing
  reads under 12: an arbitrary `text-[9px]`–`[11px]` is a bug (a count inside a badge excepted).
- **One field label, one lead, one notice.** A field's name is `FieldLabel` (`LABEL_TEXT`,
  capped, ink-500 when disabled; `Input`, `Select` and `SegmentedControl` draw it and hide it
  from screen readers, since the control speaks it). `ScreenLead` clamps at `lines` (3) with a
  measured "Read more" and takes a `note` (HINT, its own block) for a disclaimer; `ScreenTitle`'s
  subtitle and `SectionLabel`'s hint clamp at 3 too. A warning or an aside is `<Notice
tone="warn" | "info">` (a glyph carries the tone, never colour alone, and its word is spoken
  first), a short list of sentences is `<BulletList>`, a sheet's purpose is `Sheet`'s `lead`.
  `Input` is 48 dp (`min-h-12`, a 16 dp value; `multiline` opens as a 96 dp box with its text at
  the top) and speaks its hint or error as its `accessibilityHint`, but never ANNOUNCES an
  error itself (senior review, 2026-12-21: one per field per change spoke several at once, and
  one present at mount too): a refused submit announces once, the FIRST invalid field's message
  in the form's order (`useSaveForm`), and a screen that refuses inside its `onSave` (the
  account forms) announces its own refusal. `Select` matches its height.

- **One ink per role** (root, "Text colour is a role"; `typography.ts`, held by
  `typography.test.ts`: the order title → body → lead → meta, read copy at 7:1 and meta at 4.5:1
  on ink-900/850/800, no role in ink-500). The roles, with what they look like:

  | Role                 | Constant                             | Ink | Where                                                                |
  | -------------------- | ------------------------------------ | --- | -------------------------------------------------------------------- |
  | Page / section title | `LARGE_TITLE` 28, `SECTION_TITLE` 20 | 50  | `TabHeader`, `ScreenTitle`, `SectionLabel`                           |
  | Card title           | `CARD_TITLE` (16, semibold)          | 50  | a card's name, `SwitchRow`, `ReorderRow`, a manual's part            |
  | Row / item title     | `ITEM_TITLE` (15/21, semibold)       | 50  | a row's name, a small block's heading, a toast's message             |
  | Value                | `VALUE_TEXT` (bold; caller sizes)    | 50  | `Stat`, `Stepper`, `ChartReadout`                                    |
  | Body                 | `BODY_TEXT` (15/23)                  | 200 | a paragraph, a dialog's message, an answer, a step, `BulletList`     |
  | Lead                 | `LEAD_TEXT` (14/21)                  | 300 | `ScreenLead`, a section's hint, a card's description, a `Sheet` lead |
  | Hint                 | `HINT_TEXT` (13/19)                  | 300 | a field's hint and error, `SwitchRow`'s body, `EmptyState`, a note   |
  | Label                | `LABEL_TEXT` (12, mono, uppercase)   | 300 | `FieldLabel`: a field's or stat's name, a group's name in a sheet    |
  | Meta                 | `META_TEXT` (12)                     | 400 | a date, a unit, a count, a caption, an axis, a row's data line       |
  | Faint                | ink-500, no constant                 | 500 | disabled, a state, a bullet or separator glyph                       |

- **A heading that is a value holds one line** (2026-12-10: a long day's title wrapped under its
  stepper and pushed the day down). `FitText` takes its forms LONGEST FIRST, each whole and
  unambiguous, shrinks the line down to `FIT_MIN_SCALE` (0.8) and, where even that cannot hold
  the longest, shows the first shorter form that fits (`fitIndex`, `fit-text.ts`), each measured
  at its natural width in an unseen copy (hidden from touch and screen readers) — never an
  ellipsis that could make "Nov 2…" another day. `SectionLabel`'s `fit` puts its title through it
  (`true`, or the shorter forms), its "?" kept right after the text.
- **A row is its name over a data line**: the name `ITEM_TITLE` / `CARD_TITLE` (ink-50: the
  sweep of 2026-12-02 lifted the names left in ink-100 and 200), the line under it `META_TEXT`
  when it is data ("3 sets · 2 min rest") and `LEAD_TEXT` / `HINT_TEXT` when it is a sentence.
  A label beside its value (a profile row, the load preview) is ink-300 and the value ink-50. A
  control's own states (a chip, a segment, a disabled field, an unlit chart label) keep their
  palette: the roles are for copy.
- The exceptions keep their own palette (root, tokens): the share card, the PDF, the QR code
  and the bar graphic.

## Containers

A `Card` marks off ONE group of content on a page that holds several, so a scrolling eye can
tell where one ends (owner's call, 2026-12-03: "a container is for delimiting something… only
when it is required"; the session's exercise card only cost room). So:

- **One level: never a box inside a box.** Inside a card, a sub-group is set apart by a hairline
  (`border-t border-ink-700 pt-4`) or by space, never by a second bordered or filled box.
  `EmptyState` drops its dashed box inside a card by itself (it reads the fill `Card` declares).
  A control keeps its outline — a field, a picker, a chip is a control, not a container — and
  the `sunken` inset stays for code and formulas.
- **A page or a sheet with one subject draws no card around it** — the session's exercise, a
  form, a sheet's body: the screen or the sheet is the container.
- **A heading's lone companion needs no card**: one line of copy, one button, one row sits on
  the surface under its `SectionLabel`.
- **A list of rows is one card in slices** (`cardSlice`) or rows on the surface between
  hairlines; a card per row only where each row is an object of its own to open (a program, a
  check-in).
- **Ruled sections** (owner's request, 2026-12-21: Train's five titles, each over one row, read
  as a wall of titles). `SectionLabel`'s `rule` draws a hairline (`h-px bg-ink-700`, the tab
  bar's) the content's width above the title, inside the heading's block, `mt-9`'s room split
  around it (`mt-5` over it, `mb-5` under it); decoration, hidden from screen readers, and a jump
  to the section lands on the line. Rule a section when the one before it ENDS on the bare page
  — a lone row, a control, a button, paragraphs — so nothing tells where it stops: the Train
  tab past its first section, the settings' run of lone controls, a calculator's reading, the
  check-in's and the recipe / saved-meal forms' sections, Nutrition's phase and reports, Home's
  "For you". Never on a screen's first section, never under a card (its edge already parts them:
  Metrics, Highlights, the summary, `/plan`), never between a title and its own content, never
  in a sheet's short list, and not where the groups already carry their own mark (the check-in's
  region rails, the timeline's months). A component that heads a section the screen orders
  takes `rule` from the screen (`PrivacyLockCard`), since only the screen knows what is above.

## Lists and stat rows

- **Long lists are `FlashList` (v2) and the list IS the scroller**: a FlashList inside a
  `Screen scroll` renders every row, so its screen is a non-scroll `Screen` (its list carries
  `TOP_BAR_GAP` and reports its scroll to the bar, "Screens") with the search fixed above the
  list and the rest as `ListHeaderComponent`. `ExerciseList`
  (library, editor picker, the session's add sheet — `inSheet` shrinks it to the sheet's cap and
  the keyboard the way `ScrollArea inSheet` does), session history (headings and rows as one flat
  list), the food search and the Guides & tools index (labels, guide rows and tool cards as one
  flat list) are; a short bounded list stays a plain map. A list drawn as slices of one card uses `cardSlice(index, count)`
  from `Card.tsx`, never a copy of its classes.
- **Stat rows shrink, never wrap.** Three `<Stat>` to a row leaves ~90dp per column and an
  uppercase mono label with wide tracking is the widest text the app renders — the label
  auto-shrinks (`adjustsFontSizeToFit`), the value too before it would clip (a number cut to
  "1,23…" reads as another number), and the unit is `shrink-0`, so Spanish can't knock the
  values off a shared baseline. Every row is a `<StatRow>` (`Stat.tsx`), which owns the gap
  between its columns (owner's report 2026-12-03: eight rows were a bare `flex-row`, and on
  Health Connect the neighbours' names ran into one line) — never a hand-rolled row. Never four to a row: `ExerciseTrendCard` runs its four as two by
  two, and calories with their macros are always `MacroStats` (`nutrition/components`: a phase's
  targets, a food, an amount, a meal, a day plan, the day sheet's food). A list row never carries a third column of copy (a session count, a set total) beside a
  name — it rides on a line under the name, which may take two lines.
- **Reordering is a drag over a phantom slot** (owner's call, 2026-12-03: "a fixed position that
  appears like a phantom position"). An editor's list is `ReorderList` (`react-native-reorderable-list`
  under it) of `ReorderRow`s: a hold (500 ms, the grip at once) lifts the row — opaque, lime
  border — it follows the finger, the others slide aside on a timing, a dashed lime
  `ReorderSlot` the row's size marks where it lands, the list auto-scrolls near its ends (the
  library's constant step, or one scaled by the finger's depth in the zone through
  `autoscrollSpeedByDepth` — a prop our patch adds, `patches/`, which the session's chip strip
  feeds `autoscrollSpeed`; the editors' lists keep the constant step), and the
  drop calls `onMove(from, to)`, which the editor persists at once (`moveItem`,
  `reorder-math.ts`). Lift, each new slot and the drop are felt (`reorder-haptics.ts`: `lift`,
  `tick`, `tap`). The gutter sits on each block (header, rows, footer), never on the list's
  content: the slot is an absolute box at the content's corner, and Yoga's errata place one past
  or short of content padding. A screen reader cannot drag: the row's text element carries
  "Move up" / "Move down" (only the moves it can make) and announces where it landed
  (`reorder.position`). The session's chip strip reorders the same way (`features/training/AGENTS.md`).

## Charts

- **Charts** are `TrendChart` (series over time) and `BarChart` (Nutrition's weekly reports) in
  `components/ui`, drawn by `victory-native` on Skia; `CalcChart` stays for the calculators'
  visuals. Every word is React Native `Text` — the readout above (`ChartReadout`, always two lines
  so scrubbing never moves the plot), the axis values beside, the dates and bar labels under —
  because canvas text ignores the OS font size; Skia draws shapes only. A tap picks the nearest
  point or bar, a sideways drag scrubs, a vertical drag fails the pan so the screen still scrolls
  (`useChartScrub`; the pick is JS state, changed only when the index does). The chart calls
  `onScaleChange` on every render, so whatever it stores there is equality-guarded (it looped
  otherwise), and its y scale is NICED: axis values come from `yScale.domain()`, never from the
  domain passed in. Bar labels thin out from the last bar, which always keeps its own
  (`labelStride`). `BarChart` takes, additively (2026-12-01, for Nutrition's reports): `current`,
  the bar read at rest (the last by default); `guides`, levels across the plot told apart by MARK
  (a goal dashed, an average solid) and named with their values in a legend of RN text, the y
  domain reaching the highest (`barDomainMax`); and `stack`, each bar's `parts` in their colours
  with a legend; and a plain bar's own `color` (2026-12-10: a day's calorie status), the unlit
  ones drawn one dimmed `Bar` per colour (`barColorGroups`), never the colour alone — the
  caption says it. A pick belongs to the series as drawn (`seriesKey`: x and y, a stacked bar's parts
  included — `barSeries`), so new data, or new values on the same bars, drops it. No entering animation: a chart's resting state is drawn. `victory-native` is
  pinned to 42.x — 43 imports a renamed `react-native-skia` package, not the
  `@shopify/react-native-skia` Expo SDK 57 ships.

## Deferred mounting and focus reads

- **A push** (root "Motion") is react-native-screens' `fade_from_bottom`: Android's own 7.x
  activity open (the page rises 8 % over 350 ms and fades in over 210 ms, decelerating), the
  screen it leaves held solid underneath; iOS runs the same at `animationDuration` 350. The `fade`
  it replaced cross-faded both pages in 150 ms — half-transparent together mid-way, so the frame
  dimmed and each ghosted through the other, and a heavy first render ate frames of a nine-frame
  animation, so it jumped. Android fixes the duration in its resource; only iOS reads ours. A
  nested `Screen` (one with a `header`) wraps its body in `LayoutAnimationConfig skipEntering`:
  the `FadeInUp` blocks that mount with the page arrive with its push instead of fading a second
  time after its bar (a block mounted later still fades). Tabs keep their blocks' entrance (they
  mount at launch, with no push) and switch with the navigator's native-driven `shift`.
- **Synchronous reads a tab refreshes on return go through `useFocusRead`** (`lib/useFocusRead.ts`: once at mount, again after each focus
  transition has FINISHED) — reading them in the focus event, or on every render, re-ran the
  muscle model and three queries while the tab animation was still drawing. A CHANGED `read`
  (a new window, a resolved user) re-reads in that same render: waiting for the transition
  there meant its 450 ms fallback, and the body map drew the old window's sets against the new
  window's target (the colour flash).
- Every Metrics section (the body map, the heaviest block, leads), the knowledge base's topics past the second and a doc's
  markdown body mount through `<Deferred>` (staggered), so a push paints its header first. **"After the transition" means the
  navigator's `transitionEnd`** (`lib/useTransitionSettled.ts`, with a 450 ms fallback for a
  screen mounted without one): `InteractionManager.runAfterInteractions` is a deprecated stub in
  RN 0.86 (`setImmediate`), so `Deferred` and `useFocusRead` used to mount and re-read INSIDE
  the push — the docs screen's remaining jank. A deferred block holds a skeleton meanwhile
  (the one loading look; a spinner is for work the user started). A body that would otherwise
  be WATCHED laying out — a guide's markdown, whose native text draws a beat after it lays out
  and grows again — mounts out of sight under a skeleton of the page and shows in one piece
  (`DocBody`, `src/features/docs/AGENTS.md`, owner's call 2026-12-03).
- **A deferred block reserves its last real height, else a skeleton of its shape** (owner's
  request, 2026-12-21: a generic slab under every block made the page jump as the content
  landed, and stacked slabs had no section spacing). A `Deferred` with an `id` (`metrics.body`,
  `nutrition.reports`, `summary.time`) measures its children each layout and keeps the height
  keyed by id + window width + font scale (`heightKey`, `deferred-heights.ts`: in memory, and in
  MMKV `ui.deferredHeights` a beat after the last change — a capped map of `HEIGHT_CAP` (64),
  oldest out, read through `parseJson` so a bad value reads as none), so the next wait — this
  visit or the next launch — holds exactly that room (`deferred-reserved`, the shape clipped
  inside it). A rotation or a font change is a new key, never a wrong height. A block whose
  height follows its data (the summary's exercise list) takes no `id`. Never measured on this
  phone, it draws the `fallback` its caller shapes like the section: `SectionSkeleton`
  (`SectionLabel`'s `mt-9` — or `rule`'s line and split room — its title and `lead` lines at
  their roles' real line heights, set by an unseen line of that text so a large font grows it
  too), then `SkeletonCard` (the card's edge, fill and padding; `stats`, a `chart` height,
  `lines`, `NavRow`-tall `rows` between hairlines) and `SkeletonEntryRow` (a data row). On a
  card a bar is `onCard` (ink-700: ink-800 is the card). Metrics' registry carries each
  section's `Skeleton` (`metrics/components/SectionSkeletons.tsx`). The pulse is decoration:
  its resting opacity is visible with nothing running, and under reduced motion it stands
  still.

## Spotlight

- **The pull** (`Screen`'s `onPullHold`, owner's call 2026-12-02, Obsidian's "pull down to open
  the command palette"): at the top of a tab, pull down and LET GO once it says so. It used to
  fire on a 1 s still hold, and a release before that cancelled — on Android, where a pull at
  the top moves nothing and reports nothing, people pulled and let go, the one gesture it threw
  away ("it never gets active"); `pull-hold-controller.test.ts` plays that exact sequence. The
  pure reducer (`pull-hold.ts`) hears a pull from TWO sources, because a pull at the top is not
  one event everywhere. The scroll view's OWN `onScrollBeginDrag` / `onScroll` /
  `onScrollEndDrag`, when it takes the drag: iOS bounces, so a pull is a negative offset that
  arms at `ARM_PULL` deep and disarms pushed back past half of it; Android
  (`overScrollMode="never"`) emits no scroll event at all while a finger pulls at the top, so
  there a drag that never moved the content arms after `ARM_MS` (300 ms). And the finger's own
  touches (`onTouchStart/Move/End/Cancel` on the scroll view, `pull.touch`), when it never takes
  the touch (owner's report, 2026-12-03, Pixel 8: a pull at rest at the top did nothing, again
  and again, until the page had been scrolled a little; and content that fits the screen is
  never dragged on Android): past `PULL_SLOP` (16 dp, beyond both platforms' own slop, so a
  scroll view that takes the touch has cancelled it first) straight down it is a pull, armed at
  `ARM_TRAVEL` (64 dp) of travel. A scroll view that takes the touch cancels the finger's
  touches and its drag carries on; each source ends only its own pull, so it opens once. "At the
  top" is within `TOP_SLOP` (2 dp): a page resting a pixel off zero read as scrolled. A finger's
  pull under way claims the touch (`onMoveShouldSetResponderCapture`), so a card it began on is
  not pressed too. Letting go armed opens; sooner, or scrolling the content, does nothing; a
  pull whose end never comes is let go after `STALE_MS`; a screen that unmounts mid-pull stops
  its timers (`dispose`, from `Screen`'s cleanup), so nothing arms, buzzes or fires for it.
  `PullIndicator` says it in words in the accent
  colour over the top of the content — "Pull to search" after `SHOW_MS` (so a scroll that merely
  began at the top never flashes it), "Release to search" once armed, with `haptic('tap')` —
  fading, no spring. Touch events only listen; **never put a gesture detector on the scroll
  view** — a `Gesture.Native` + `Pan` wrapper stole its touches on the emulator and nothing
  scrolled. Only the four tab screens opt in (`TabScreen`); a nested screen has no pull. Search
  left the menu (owner's call, 2026-12-03: the pull is the way in); a screen reader, which cannot
  pull, opens it from the gear's Search accessibility action (`HeaderMenu`).
- **The palette** (`features/spotlight/`): an Obsidian-style command palette in a `<Sheet fill>`
  titled Search, at ONE 92 % stop (it must not resize under the finger as results come and go) — a plain list of
  rows, each a glyph, a title and its kind on a line under it (never chips), with the search
  field at the BOTTOM above the keyboard (the sheet rides it) and an x that clears it. Nothing
  typed: the last picks that still exist (`spotlight.recent` in MMKV, `hitKey` = kind + id, eight
  kept, four shown) and the quick actions. Typed (`useDebounced`, 130 ms: the first letter at once): Quick
  actions, Screens, Exercises, Guides, Calculators under small headers, five each; the keyboard's
  search key opens the first hit for the field's text as it stands, never the debounced list's (a
  quick "squ" + Search opened a hit for "s"). A pick is taken once per open: the sheet stays
  pressable through its fall, and a double tap pushed the screen twice. `search.ts` is pure and
  tested: case and accents folded (`fold`),
  title prefix > word prefix > anywhere > every typed word, a title in the other language matched
  too. The actions are the app-icon shortcuts' and Home's routes (`catalog.ts`); a tab is
  switched to, never pushed (`isTabHref`). Sources are read once per open, so typing never
  touches SQLite. `useSpotlight` lives in `context.ts`, apart from the provider (SQLite, the
  guides), so the menu and the tab frame load neither.

## The jump row

- **Train, Metrics and Nutrition name their sections** (owner's request, 2026-12-02: "like Guides
  & tools, a way to move across the subsections"): `<TabScreen jump={…}>` draws a row of chips
  under the title (`SectionJump.tsx`), one per section in page order, and a tap scrolls the tab's
  `Screen` there. Each stop is the `anchor` of that section's `SectionLabel`; the lists live beside
  their feature (`metrics/jumps.ts`, `nutrition/jumps.ts`, `training/jumps.ts`, which lists only
  the Train sections on the page), and `manuals.test.ts` fails a stop whose `anchor` is in no
  source. Pinned, it lights the section being read (`sectionInView`: past a third of the page
  under the row, or the last one in view at the end) and keeps that chip in view (`ScrollRow`'s
  `focusX`, a jump rather than a glide under reduced motion); at rest it lights nothing.
  Headings are measured against the scroll content ON DEMAND (`measureLayout`,
  `getInnerViewRef`): a heading's own `onLayout` never fires when a block above it grows. A tap
  on a section that has not mounted yet (`Deferred`) waits for its heading and lands as it
  arrives; after a jump the row holds that stop until a finger moves the page. The bookkeeping
  is the module-scope `makeSectionJump` (`section-jump.ts`, vitest), fed by `Screen`'s
  `scrollRef` and `scrollListener` (`scroll-relay.ts`: the screen's own handlers first). The lit
  chip is the badge of where the page is (owner's call, 2026-12-03: "make it tappable, to move
  between sections more easily"): it carries a chevron, is named "Section: <name>", and tapped
  it lists every section in a sheet (`JumpSheet`, `PICKER_STOPS`, the one shown checked) —
  picking another jumps there, picking the one shown only closes. The other chips jump at once.
  No haptic (a jump is navigation, so not `OptionSheet`, which ticks), no animation under
  reduced motion.
- **The pinned row is a copy OUTSIDE the scroll view** (owner's report, 2026-12-10: a chip
  "doesn't jump, while scrolling or at any moment"). It used to pin as the scroll view's
  `stickyHeaderIndices`, and React Native moves a sticky header with a native-driven translate
  the Fabric shadow tree never hears of (its own listener for that never fired here): on the
  emulator a pinned chip drawn at 67 dp measured at −547 dp. A press measures its rect from that
  tree, so any drift of a real fingertip read as leaving the chip and cancelled the tap (a
  zero-drift `adb` tap landed, so it looked intermittent), and a tap mid-fling only stopped the
  fling. Never pin it inside the scroll view again. Now the row is drawn twice: in the content
  under the title, and as `Screen`'s `overlay`, laid over the top of its frame (`PINNED_FRAME`,
  ink-900, its hairline cutting the page off), where its layout is true and a touch is its own.
  The UI thread shows the copy, and lets it be touched, on the very frame the in-flow row
  reaches the top (`useScrollOffset` against the row's measured top, the worklet `isPinned`), so
  the handover never flickers; both copies are one height, so nothing moves. Exactly one copy is
  reachable at a time: the hidden one takes no touch and is out of the screen reader's reach
  (the JS side's `pinned`, the same rule), and the copy on screen leads sideways while its twin
  follows it without animating (`strip`), so the handover never jumps sideways either. A second
  cause sat behind the first: the strip glided to the lit chip with the scroll view's animated
  scroll, which reports momentum, and while momentum runs a React Native scroll view takes every
  touch on its items (`_isAnimating`), so a chip tapped as the row followed the page only stopped
  the row. `ScrollRow`'s `focusX` glides on the UI thread instead (a frame at a time, no
  momentum; a drag takes the row back), for every strip that follows a focus. Checked on the
  emulator on Train, Metrics and Nutrition: at rest, pinned, with the fingertip drifting, a
  second chip 250 ms after the first, and mid-fling. The glide is ONE mechanism,
  `useScrollGlide` (`scroll-glide.ts`): the session's chip strip slides to the chip in view
  through it too, since its list's animated `scrollToOffset` is the same momentum-reporting
  scroll (held by `SessionChipStrip.test.tsx`; not yet checked on the emulator).
- **Subsections are listed in the sheet, never as chips** (owner's call, 2026-12-10). A
  `JumpItem` may carry `subsections` in page order; the sheet lists them under their section,
  indented on a hairline rail like a table of contents, each spoken with its section ("Water, in
  Today", `jump.inSection`), and a tap goes straight there. A subsection's stop is a
  `<JumpAnchor anchor>` around its block (its heading is the card's own title, not a
  `SectionLabel`); jumping to one holds it like a section, checks it in the sheet, and lights
  its section's chip (`sectionOf`). The row stays one chip per section.
