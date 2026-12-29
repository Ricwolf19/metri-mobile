# Calculators (`src/features/calculators/`, `src/app/calculators/`)

## Mirrored with metri-web

- **The maths, ids, fields, metric ranges, steps, quick values, hints and prefill map are
  metrifitness.com's, 1:1** (its `lib/calculations` and `lib/calculators`). Change both sides together,
  or the two quote different numbers for the same body. `parity.test.ts` holds this side.
- **The prefill differs in two places on purpose.** The profile's weight and body fat win over the logs,
  and a fact keeps its precision instead of snapping to the slider's step.
- **A new field that means a fact about the lifter joins `PREFILL`**, on both sides. A lifted load or an
  exercise's activity never does.

## Units

- **A calculator holds kg and cm, and converts only at its fields and its result.** Kept runs stay metric
  too: the water target and the prefill read them so.
- A body measure follows the app's unit and a load on the bar the gym's (owner): `docs/ui.md`, "Two
  units".

## Share result and the web link

- **The link's parameters are the web's contract** (`web-link.ts`; its `lib/calculators/share.ts`): every
  field under its own name, in kg and cm. Renaming a field breaks links already shared.
