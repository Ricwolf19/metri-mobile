# Sets and load

Read before changing the weight field, the weight sheet, plates, stacks, the dumbbell rack, a
`LoadDetail` or anything that reads `set_logs.load`. What the number means and the wire format are in
`src/features/training/AGENTS.md` ("Sets and load").

## The number and its picture

- **`rowInputMode` decides what the ± step**: the weight PER SIDE on a bar or a plate-loaded machine
  (the total follows), ONE dumbbell along the rack, a stack's pins, else the total.
- **Every change to the number re-derives its picture through `deriveLoad`**, so a bump never drops
  the plates. The sheet is the one caller that hands its own `load`.
- `reconcileLoad` drops a detail that no longer adds up to the row, and stamps `hands` on every
  write. `seedRow` stamps it on every prefill.
- **Only a side the ± stepped snaps** (0.25 kg / 0.5 lb), on confirm. A typed, seeded or corrected
  number is logged exactly as it reads: an exact 101.3 stays 101.3.
- A correction seeds the logged number to the cent, never the display's rounding, which re-saved
  13.37 as 13.25.
- A band's number is its rating, a plain number like body weight's added load
  (`LOAD_KIND_FOR.band` is null). On both the weight may stay empty and logs 0 (`weightOptional`): a
  pull-up with nothing added is a whole set.
- Pre-upgrade dumbbell rows carry no detail and count ×1, so weekly volume steps up when a lifter
  starts using the sheet. Accepted: no migration.
- A variant swap clears the slot's draft details and per-side text (`clearDraftLoads`).

## How many dumbbells

- **The count is the exercise's, never asked** (owner; `exerciseHands`): one for a lift that holds
  one in both hands, for a kettlebell and for a unilateral lift, except those done with a pair
  (`PAIR_PER_SIDE`). Else a pair.
- The sheet never shows a doubled total. "Per side" is said only where the number IS one side's.

## Machines

- The catalogue cannot know how a machine is loaded, so the card asks once (`MachineLoadChooser`),
  and the exercise page or the row's kit changes it.
- **The choice IS the kind of the saved `exercise_settings.load`** (`machineLoadKind`): `barbell` with
  the sled as its bar = plates per side, the same with `sides: 1` = one post, `machine` = a stack.
- `exercise_settings.load` is written by the sheet's Apply and that chooser only. It is no slot field
  and never propagates.
- "Stack" is saved as soon as it is chosen, and Apply saves a described stack with no pin: the plate
  weight typed on the first open used to be lost.

## Stacks and racks (`ladder.ts`)

- Both are a `Ladder`: a start, a step and `jumps` where the step changes. Real stacks rarely keep
  one plate weight from top to bottom.
- **Walk a saved stack's pins in kg and convert pin by pin** (`stackPins`), and keep the saved stack
  while its fields are untouched (`untouchedStack`). Walking the other unit's rounded fields drifted
  past the plate change, and a kg stack in a lb gym lost its pin.
- The dumbbell rack is a DEVICE setting per unit, plus the odd dumbbells the ladder misses
  (`extras`, additive), written at once even if the sheet is cancelled.
- `rackWeights` is THE list for the grid, `rungOf` and the ±. A dumbbell ± moves one rung whatever
  the step: "nearest the target" hopped over the lifter's odd 12.
- A lb gym has lb plates and a 45 lb bar (`defaultBarKg`), never a converted 20 kg bar.

## The weight sheet (`WeightCalculatorSheet`)

- **Laid out for the fewest taps: open, pick, ✓** (owner). The total and the exact weight stay above
  the scroll, then the picks, then the base they go on, which changes least.
- **✓ sits in the thumb corner** (`applyAt="thumb"`), since the sheet is used one-handed between sets
  (owner). The sheet's rules are `src/components/AGENTS.md`'s.
- **Plates, pins and rack dumbbells are PICKED; "Exact weight" is the way in for the rest** (owner).
  The last one touched wins and clears the other. It is logged once, to the cent (`exactLoad`), and
  never joins the rack.
- It is never focused on open where the sheet picks, since picking is the fast path.
- **A kettlebell and a plain number are TYPED** (`typedMode`, owner): the field opens focused, "done"
  applies, and for a plain number the plates sit under it. A band's rating gets no plates.
- Apply hands the row machine text (`machineText`), never the lifter's decimal comma.
- **`LoadGrid` lays every load out** (owner): "Show more" was one more tap before the pick.
- **The pick tapped again clears it** (owner): a pin or a dumbbell. The bar, the mode and per side /
  one post always keep a choice.
- **Plates are round tokens as wide as their number** (owner): tap adds, a − under it removes, never
  a +. The −'s place is kept empty and inert, so nothing resizes and the − never lands where the
  thumb was adding.

## The line under the row

- **The load reads as WORDS** (owner; `loadSummary`, `LoadSummaryLine`): the kit, then one side's
  plates, off the draft's own picture. Plate swatches and "2×(20 + 2.5)" shorthand were tried and
  read as nothing.
- When no plates make the number, say so. Never invent a split.
- A logged weight opens `LoadPreviewSheet`, read-only. A bar set without a detail is drawn on the
  default bar and says so.
