# Calculators (`src/features/calculators/`)

Read with the root `AGENTS.md` ("Two units" names the two settings) and
`src/components/AGENTS.md` (`RangeField`).

- **The calculators follow both** (owner's call, 2026-12-01: they were the last screens still
  kg-only beside a lifter's own lb setting): a body weight, a height or a tape (the field's
  `measure`, `calculators/measures.ts`) in the app-wide unit — kg with cm, lb with inches, the
  check-in's pairing (`lengthUnitFor`) — and a load on the bar (1RM, the plates' target and bar,
  the DOTS total) in the gym's. DOTS splits on purpose: the lifter in the scale's unit, the total
  in the bar's; the score has none, and the lifter's field and result row say "Body weight"
  (`calc.bodyWeight`), never a bare "Weight" beside a total in another unit. The plate rack reads
  the gym's unit until the lifter picks one (`gymUnit`). A calculator HOLDS kg and cm — what the
  maths (metrifitness.com's, 1:1, never touched) reads and what every kept run stores:
  `calculation_history` inputs and the profile's BMR/TDEE snapshot stay metric, so the water
  target and the prefill read them as before — and converts at the field (`shownValue` /
  `metricValue`, to the cent) and at the result (`weightIn`). A fact seeds an lb or inch field AS
  STORED, never back from the field's cent (`seedOf`): that round trip read a check-in's tape 0.1
  % off its own estimate (C1). A switch while one is open only rewrites the fields (`valuesIn`,
  derived in render): nothing re-seeds, and a value past the new unit's range is held at its end
  without being lost. Kept results are kcal, % and litres, which no setting writes: water stays in
  L and ml (the water card logs ml; no setting names a volume), macros in grams; the lean-basis
  note writes its protein rate in the body unit, 2.2 g/kg or 1.0 g/lb (`leanProteinRate`, one
  decimal through the number format). A result that echoes the typed numbers is read in their unit
  — Epley and Brzycki run on the load as lifted (through kg's tenth, 225 lb × 5 read 262.6), what
  is left to lose is the two weights' difference. The lb ↔ kg converter follows neither: its
  direction names the unit. Nor does the unit converter (`units`, metrifitness.com's kitchen
  converter, 2026-12-21): its From and To fields name the units, the amount is written in the
  lifter's number style, and a mass read as a volume says it was read as water
  (`calc.unit.asWater`).
- **`RangeField`** (`src/components/AGENTS.md`). Every calculator number field is one, so its
  `min` and `max` are required; a range ends where its model still reads (the macros body fat
  stops at 59.5: at 60 `macroTargets` reads body fat as unknown, and the slider's end put protein
  back on bodyweight). Under it the calculator draws the web's `presets` (a `ChipRow` named "Quick
  values for {field}", `calc.quickValues`, and disabled with its field while the formula ignores
  it — `ChipRow`'s `disabled` dims each chip, a Pressable, so nothing is re-hosted, takes no press
  and says so) and `hint` (a line, plus a link to the calculator that finds the value or a one-tap
  switch of a sibling field). The calculators carry metrifitness.com's eighteen ids, fields, ranges,
  steps, quick values, hints and notes (`parity.test.ts`), and `CALC_DOC` is the first guide of
  the web's `CALC_GUIDES`. Those are the METRIC scales; a measured field also carries its lb /
  inch one (`measure.imperial`, "Two units"), a range that makes sense in that unit and never the
  kg numbers relabelled: a body weight 55–770 lb by the pound, a height by the half inch, a tape
  by the quarter inch, a pound rack by 5 lb with 135 / 225 / 315 among its chips and the load
  sheet's lb bars (`barsFor`) as the bar's. `measures.test.ts` puts every default and chip of both
  on its slider's grid.
- **The prefill** (owner's call, 2026-12-02: open on the lifter's own numbers and say so, as
  metrifitness.com does). On open a calculator is seeded once from `readCalcFacts` (`facts.ts` sets the
  precedence: profile, latest weigh-in / body fat / tape, the active phase, kept runs) through
  `PREFILL`, metrifitness.com's map 1:1; nothing re-seeds under an edit. Every field that means a fact
  about the lifter is mapped (audited 2026-12-02, `prefill.test.ts` holds the map to the fields);
  a lifted load never is (1RM and the plates' target and bar, the DOTS total), nor the burned
  calories' activity (an exercise), minutes or reps, nor either converter. A resting heart
  rate comes only from a kept heart-rate run: Health Connect reads steps, energy and sleep, and
  nothing else stores one. Two deliberate differences from the web: the app reads weight and body
  fat from the profile first (`buildCalcFacts`), and the web snaps a seeded number to the field's
  step where the app keeps the fact as it is (its field takes any value in range, to the cent:
  `toFieldPrecision`). A BULK seeds the deficit calculator with its planned end weight and rate
  (read there as a surplus) as a cut does, on both sides (the web mirrored it on 2026-12-02). The
  goal weight and the rate seed TOGETHER or not at all, on both sides (`SEED_TOGETHER`): a bulk
  slower than the rate field's minimum in the lifter's unit (0.1 kg, 0.25 lb — an advanced
  lifter's 0.07 kg a week) would otherwise land its end weight beside the default 0.5 and quote a
  made-up surplus. `seedCalcValues` returns the values AND `filled`, the fields a fact landed in
  (one it left as it was too: a profile's `male` on a `male` default is still the lifter's; never
  a field held back with its group), so the screen never guesses; `initialCalcValues` is its
  values alone. While any field is filled, `PrefillNotice` sits above the inputs: the web's dot
  and sentence (`calc.profilePrefilled`, its EN and Spanish), a close ("Hide this note",
  `calc.prefillHide`: hides the notice, keeps everything) and "Use defaults" (`withDefaults`: the
  fields still filled back on the calculator's defaults in the units shown now, an edit kept;
  announced, never toasted). Neither is destructive — nothing stored changes — so neither holds.
  Each filled field carries `SourceTag` (`components/ui`, "From your data": profile, logs and kept
  runs alike) until its first edit (a press that leaves the value as it was is none); the notice
  goes with the last tag. Both are sky (`info`, a fact, never lime's selection) and the notice's
  dot is the tag's: the legend. The tag sits UNDER the field's chips and hint: above it, its line
  vanishing on the first edit would pull the ± and the slider out from under the finger.
  Dismissal lasts the visit, as on the web: each open seeds and says so again.
- **Share result and the web link** (owner's call, 2026-12-03: share a result as an image, and as
  a link the web opens). "Share result" (beside Save, disabled until there is a result) opens
  `CalcShareSheet`: the result's card (`calcShareModel`, a `calc` panel card,
  `src/features/share/AGENTS.md` — the hero, the inputs the formula reads, `fieldInUse`, in the
  units shown, up to three rows, the page's address in the footer), then "Open on the web"
  (`openExternal`) and "Copy link" (the clipboard, toasted: it lands out of sight). Nothing is
  sent until one is tapped, and a local lifter may tap them like any link out. THE URL CONTRACT
  is metrifitness.com's (`lib/calculators/share.ts`, `app/s/[id]/page.tsx` there), built by the pure
  `web-link.ts`: every field rides as a FLAT param under its own name — the names
  `parity.test.ts` already holds equal on both sides — in the config's order, in KG and CM
  whatever either side shows (both convert at their fields; up to four decimals), a select by
  its option's value (`formula=epley`, `sex=male`, `activity=moderate`); the plates' `rack` is
  the resolved unit (`valuesIn`). The calculator page is the web's `ROUTES` path per language
  (`CALC_WEB_PATHS`, `/tools/1rm-calculator`, `/es/herramientas/calculadora-1rm`) +
  `?<fields>`; the link to paste is `https://metrifitness.com/s/<id>?locale=<en|es>&<fields>` — the
  web's result page, with its own preview image, that links on to the calculator. A missing or
  unreadable param is the field's default there, an unknown one is ignored, and a URL carrying
  any field is a state the web's prefill never overwrites. The web's compare mode
  (`compare=1&b=…`) has no counterpart here. `web-link.test.ts` pins every calculator's param
  names, so a renamed field fails there before a shared link breaks.
