# The session screen

Read before changing `src/app/training/workout/[id].tsx`, `ExerciseCard`, the chip strip, the finish
card, the docked bar, the rest timer's controls or `ActiveSessionBar`. The core rules are in
`src/features/training/AGENTS.md` ("The session screen"). The notification and the rest service are in
`src/features/notifications/AGENTS.md`.

## Paging and order

- The page in view is tracked by slot id, never index: missed exercises sit at the end of the strip
  and a reorder must not move the page. It is remembered in the drafts store (`readFocusSlot`), and a
  notification's `?slot=` wins.
- An exercise left half done is settled before a set goes on another one (`pendingElsewhere`), which
  is what lets a session close without asking about open rows.
- A first set ahead of exercises not yet begun asks to move it up (`chronologyMove`): the session
  records the order it was trained in.
- **Nothing pages on by itself** (owner). A settled exercise closes on its finish card. One skipped
  outright, with nothing logged, still moves on.

## The chip strip (`SessionChipStrip`)

- **A chip's FILL is its state (`slotState`); focus is a dotted border, never a fill**: a selected chip
  read as done. Every state but "not begun" also carries a glyph.
- Missed exercises sit after a divider, display only (`sessionOrder`). The snapshot keeps their place
  for a restore, so every reorder writes through `mergeOrder`.
- Chips show the short name (`exerciseShortName`). A tap on another chip only focuses it, and a tap on
  the one in view spells it out. Derive that in render from `focused`, never an effect.
- **Reorder is a drag on a chip** (owner): a hold → arrows → "tap to place" flow read as guesswork. A
  screen reader gets "Move earlier" / "Move later".
- Every drop asks once: today's order, or from now on. The latter reaches every split of the phase
  holding exactly the same exercises (`reorderSplitFromNowOn`).
- A drop never re-centres the strip. It shows the dropped order until the live query catches up
  (`shownOrder`).
- **Slide the strip with `useScrollGlide`, never the list's animated scroll**: Android reads that as
  momentum, and a chip tapped mid-slide only stopped the strip.
- **The strip owns its fling** (`fling-glide.ts`, owner). The library's gesture handler takes the
  finger-up Android's native fling starts from, so a fast flick stopped dead. The glide's first
  instant scroll aborts any native one.
- The autoscroll speed by depth is our patch of the list library (`patches/`).

## The page (`ExerciseCard`)

- **No card and no title** (owner): the sets take the width, and the strip names the exercise. Keep the
  name as a header for screen readers.
- One card is mounted at a time, keyed by slot. Drafts live in a module store (`workout-drafts.ts`),
  since paging or leaving unmounts the page.
- **The active row keeps one height from set to set**: every text line is one line that scrolls
  sideways, and the suggestion line is on every live row or on none.
- Reps sit on the left and the load on the right (owner). Read-only lines keep "80 kg × 6".
- **The header's corner holds every way out of the set as 44 dp glyphs** (owner): skip, a correction's
  trash and X, an extra row's X. A labelled Skip cluttered the line the thumb works on.
- The check is 44 × 44 and top-aligned, at the same height in every mode.
- A set missing a required effort opens the effort sheet from the check, and the pick logs it.

## The finish card (`ExerciseDoneCard`)

- **A collectible card, its design our own** (owner): no game's card art or layout copied.
- The front says only that the exercise is done, with its art. The numbers are on the back.
- The turn is one shared value with each face drawn on its own half: Android does not always honour a
  hidden back face. Both faces share one box, so turning never moves the page.
- The front's spoken name carries every number on the back, so nothing needs turning to be read.
- "Add a set" and "Next exercise" stay under the card on either face, never behind the turn.
- Its record is the one the summary will name (`sessionRecord`).

## The docked bar (`SessionControlBar`)

- **The ± and effort controls are ONE docked bar outside the scroll** (owner), driving whichever row
  has focus, the live one or a correction. Inside the card they scrolled away. Nothing sits over it:
  the row names its own set.
- The card publishes the row as primitives (`onFocusRow`) and its handlers through `controlsRef`, so a
  keystroke never re-renders the screen.
- **Every − / + is one pattern** (owner; `step-presets.ts`): a tap moves by the preset, a hold opens a
  strip where a tap applies once and a hold keeps the preset (a device setting). A screen reader gets
  the same choices as named actions.
- A strip belongs to the row it opened on, and focus moving folds it away.
- Finish is the header's check and nothing else (owner).

## The rest timer's controls (`RestTimer`, `RestAdjustSheet`)

- **ONE ± opens one sheet with every change** (owner). A shift or a preset applies with one tap, and a
  custom time out of bounds says so and waits, never clamped.
- The clock keeps the bar's middle whatever the side zones hold, so nothing moves as it ticks.
- Every end goes through `rest-state.ts` (`MAX_REST_SECONDS`), so the notification's shortcuts obey the
  same cap.
- "Rest over" is announced once per rest, and each change once. The ticking text is never a live
  region.
- The dock is measured as one unit, so a focused field clears it (`bottomOffset`).

## The bar that leads back (`ActiveSessionBar`)

- **It shows on every screen but the session and its summary** (owner), by the screen's OWN route
  (`useRoute`), never the focused one: a screen uncovered by a back must not re-lay out.
- **It reads the MMKV session record (`readSessionRecord`), never SQLite**: it sits in every screen's
  chrome and must draw on the first frame.
- That record's copy is frozen when written and an older one may lack fields, so read each as optional.
- Clocks tick only while the screen is in focus, and nothing in it is a live region.
