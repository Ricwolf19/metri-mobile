# Body and nutrition phases (`src/features/body/`, `src/app/body/`)

Weigh-ins, the tape check-in and the phases that set the targets. How a day is read against them is
`docs/nutrition.md`'s.

- **Weight is judged as a weekly average, read with the tape**, never by one weigh-in. Weeks count from
  the phase's start, not the calendar's.
- **One nutrition phase runs at a time, and no index holds it.** The running one is the newest
  `body_goals` row with `endedAt` NULL, so whatever writes a phase ends or closes the other in the same
  transaction (`startGoal`, the JSON import).
- **A running phase is never re-planned silently.** A moved maintenance estimate is offered
  (`TargetsRefreshCard`).
- **A cut's pace is the nutrition guide's** (owner: the coach's course is the main source). The guide and
  the bands in `rate.ts` change together.
- **The macro split is the calculators'** (`macroTargets`), one model shared with metri-web:
  `docs/calculators.md`.
- **Site ids are wire format.** Add a site in `sites.ts`, never rename or remove one: retire it from the
  check-in. metri-web mirrors `sites.ts` and `weekly.ts` in its `lib/body`.
- **A landmark's words are part of the data.** Rewording where the tape goes (`siteHint.*`) makes that
  site's trend jump.
