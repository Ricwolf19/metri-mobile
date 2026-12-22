# Calculators (`src/features/calculators/`)

Read with the root `AGENTS.md`, whose "Two units" names the two settings. They mirror
metrifitness.com's (`lib/calculations`, `lib/calculators` there): ids, fields, metric ranges, steps,
quick values, hints and the maths are 1:1, so change both sides together. Read
`src/components/AGENTS.md` before changing `RangeField`.

## Units

- A body measure follows the app-wide unit and a load on the bar the gym's (owner; `measures.ts`).
  DOTS splits on purpose: the lifter in the scale's unit, the total in the bar's, so its field says
  "Body weight", never a bare "Weight".
- A calculator HOLDS kg and cm, and converts only at the field and at the result. Every kept run and
  profile snapshot stays metric, because the water target and the prefill read them so.
- Seed an lb or inch field with the fact AS STORED, never back from the field's cent (`seedOf`): the
  round trip read a check-in's tape 0.1 % off its own estimate.
- A unit switch rewrites the fields in render (`valuesIn`) and never re-seeds. A value past the new
  range is held at its end without being lost.
- Read a result that echoes the typed numbers in their own unit: Epley and Brzycki run on the load as
  lifted, since through kg's tenth 225 lb × 5 came out 262.6.
- Water stays in L and ml whatever the unit. The two converters follow no setting: their own fields
  name the units.

## Fields

- A measured field carries an `imperial` scale of its own: a range that makes sense in lb or inches,
  never the kg numbers relabelled. Every default and chip sits on its slider's grid
  (`measures.test.ts`).
- End a range where its model still reads: macros body fat stops at 59.5, since at 60 `macroTargets`
  takes it as unknown and puts protein back on bodyweight.
- A field the formula ignores stays visible and disabled, with its reason (`usedWhen`).

## The prefill

- Open on the lifter's own numbers and say so (owner). `readCalcFacts` seeds once through `PREFILL`,
  the web's map; nothing re-seeds under an edit. Every new field that means a fact about the lifter
  joins the map, and a lifted load or an exercise's activity never does.
- Two differences from the web are deliberate: the profile's weight and body fat win over the logs
  (`buildCalcFacts` says why), and a fact keeps its precision instead of snapping to the step.
- A phase's goal weight and rate seed together or not at all (`SEED_TOGETHER`): alone, the weight sat
  beside the default pace and quoted a surplus nobody planned.
- `seedCalcValues` returns which fields a fact filled, so the screen never guesses. Each carries
  `SourceTag` until its first edit, and `PrefillNotice` goes with the last tag.
- The tag sits UNDER the field's chips and hint: above, its line vanishing would pull the slider out
  from under the finger.
- "Use defaults" and the notice's close change nothing stored, so both are a tap. Dismissal lasts the
  visit, as on the web.

## Share result and the web link

- Share a result as an image and as a link the web opens (owner). Nothing is sent until one is
  tapped, so a local lifter may tap them like any link out. The card is in
  `src/features/share/AGENTS.md`.
- THE URL CONTRACT is metrifitness.com's (`lib/calculators/share.ts`, `app/s/[id]/page.tsx` there),
  built by `web-link.ts`: every field under its own name, always in kg and cm. Renaming a field here
  breaks links already shared (`web-link.test.ts`).
- The web's compare mode has no counterpart here.
