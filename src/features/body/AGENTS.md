# Body and goals (`src/features/body/`)

Read with the root `AGENTS.md`. Progress photos are in `src/features/photos/AGENTS.md`, the
food diary in `src/features/nutrition/AGENTS.md`.

- **Body & goals** (`features/body/`). Weight is judged as a WEEKLY AVERAGE (`weekly.ts`; under 3
  weigh-ins a week is shown but never judged) and never alone — `interpretWeek` reads it with the
  key tape site (waist for men, hips for women). Tape sites are a code catalogue (`sites.ts`) over
  the long-format `body_measurements` table: add a site there, never a column; ids are wire
  format, and a site is never removed from it (see the check-in below). A nutrition phase is a `body_goals` ROW — history, not a setting: the weight calendar is
  derived from its start date/weight/rate, weeks anchor to `startDate` (never ISO weeks), "active"
  is the newest row with `endedAt` NULL (no unique index — `startGoal` ends the previous one in the
  same transaction), and a calorie adjustment moves CARBS ONLY and appends to `adjustments` without
  resetting the start. **A cut is planned from its goal** (`plan.ts`): the lifter names a goal
  weight (opening on `cutGoal`'s recommended end, 10–12 % / 18–20 % body fat — `suggestPhase`'s bulk
  edge — or the healthy-BMI top without a reading, never under the lean floor), the pace stays
  inside its band (`suggestRate`, owner's call 2026-12-03: the coach's course is the main source,
  so the pace is the nutrition guide's — 300–350 g a week under 70 kg, ~400 g to 100 kg, ~500 g
  past it, moved by body fat only where the guide's tables name a pace: a man under 16 % 300–400
  g, at 20 % and up 400–500 g; a woman ~300 / ~400 / up to 500 g at ~20 / ~25 / 30 %+; never past
  1 % of bodyweight a week), and the LENGTH follows
  from both in blocks of `CUT_BLOCK_WEEKS` with `BREAK_WEEKS` at maintenance between them — the
  phase saved is the first block; a length is never picked first for a cut. Calories derive from the
  pace (`energyTarget`), floored near BMR — the floor raises a notice, it never silently changes
  the pace; the editor and a refresh share one computation (`phaseTargets`). **The editor is four
  steps** (`/body/goal`, `phase-steps.ts`; owner's call 2026-12-02: the one long form did not say
  what was being chosen): the phase (`PhasePicker`, the suggestion tagged in sky), how it moves (a
  cut's goal, pace and derived length; a bulk's experience, pace and length; a hold's length
  alone), the targets that follow (with where the number comes from: maintenance, moved by the
  pace), and a review with the check-in day. "Step n of 4" and a segment per step lead the page
  (`StepProgress`: a done step carries a check, any step reached opens with a tap), every later
  step shows the choices before it (`PhaseSummary`, a tap goes back there), and each ends on the
  guides for its usual doubts (`stepGuides`, held to both languages by `app-links.test.ts`). The
  steps are presentation only: what is computed and what `startGoal` writes are the form's.
  **A running phase
  never re-plans itself**: its `*AtStart` inputs are frozen, so a re-run TDEE (or a check-in that
  refreshed it) is OFFERED on the Nutrition tab (`TargetsRefreshCard`, from `refreshedTargets`)
  once the target would move at least one adjustment step — the carb steps already taken are
  kept, since they corrected the same formula's error — and `refreshGoalTargets` replaces the
  frozen inputs, so the offer only returns when they move again. Navy body fat from the tape is SAVED
  automatically with a check-in whose tape holds neck and waist (and hips for a woman; checkin.tsx) and the same sitting refreshes the TDEE snapshot
  when the profile is complete; weekly re-scaling of protein with tape noise is accepted and
  surfaced via the lean-basis notice. Calculator runs the user keeps are stored in the local-only
  `calculation_history` table (deliberately not synced — a synced table ships web-first). All rate/phase/matrix bands
  are data tables; tune them there. **One macro model**: `macroTargets` in `calculators/math`
  (g/kg, carbs = remainder) serves the calculator and the phase, mirrored 1:1 in the web repo.
- **ONE check-in, the same eight sites for everyone** (owner's request, 2026-12-21, replacing
  the "always measured" core set plus opt-in "pro" sites on `/body/sites`, which is gone with its
  MMKV key — `body.proSites` is retired, never reuse it). The sites marked `checkin: true` in
  `sites.ts`): neck, shoulders, chest, right arm (relaxed), waist, hips, right thigh, calf — head
  to toe. Why these: neck + waist (+ hips) are Navy body fat's, so every lifter with a height and
  sex now gets the estimate; waist and hips are the key sites; shoulders, chest, arm, thigh and
  calf are where training shows. Eight sites is about three minutes. **Limbs are measured on ONE
  side, the right, every time** (ISAK's convention; side-to-side difference is not what a
  check-in tracks, and switching sides reads as change that is not there) — the hint, the
  figure and "before you start" all say it; `arm_right`/`leg_right` keep their ids and
  landmarks, so a lifter's trend carries on. **Retired from the check-in, never from the data**:
  `arm_left`, `leg_left`, `arm_flexed`, `forearm` stay in the catalogue, so their readings name
  themselves in history, the charts, the timeline, the body report and every export. A day that
  holds one shows its field too (`checkinSites`), marked "no longer part of the check-in", so
  it can be read, corrected or emptied; a save writes only what changed (`checkinChanges`), so
  nothing unseen is touched, and "delete this day" clears EVERY catalogue site for the day.
  A landmark's words are part of the data: rewording where the tape goes on an existing id
  makes its trend jump, so `siteHint.*` keeps the old landmarks.
  **How the check-in reads**: "Before you start" (a card of five lines: same morning, after the
  bathroom, before food or training; tape level and snug; relaxed; the right side; read twice),
  then the sites grouped by region (`sitesByRegion`: upper body, waist and hips, legs), each
  group headed by its name and a dot of its colour, the colour running down its edge. A region's
  colour is a token (`--region-*`, a series like nutrition's — never lime, sky or red, 3:1 on
  card and page, held by `sites.test.ts`) and never carries anything alone. Each site
  (`SiteField`) has its `SiteMarker` — a faint figure seen from behind, so the right limb is on
  the drawing's right, with one band where the tape goes in the region's colour — its name,
  where the tape goes at `LEAD_TEXT` (no more 11 px grey), the field with its unit inside, and
  "How to measure", which opens `SiteHowSheet`: the figure large, then where, how to stand
  (`sitePose.*`) and the usual mistake (`siteTip.*`).
