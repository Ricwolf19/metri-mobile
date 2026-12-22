# The set suggestion

Read before changing `src/features/training/set-suggestion.ts`, `strength.ts`'s fatigue model or
`load-rounding.ts`, or to explain why a suggested number is what it is.

The live set row can carry one line under its header: a weight and reps worked out from the
lifter's own history, with a **Use** button that copies them into the row ("≈ 75 kg × 10 @ RIR 1-2 ·
from your recent sessions"). It is a hint, never a fill: it never feeds the prefill, a draft or the
notification, and Use never touches the effort.

Where it shows (owner):

- **Never on a built-in program** and never in a session with no program. Why: "How the built-in
  programs' sheets choose weight", below.
- **On a custom program it is a switch, off by default**, on the program's screen. It is a device
  setting per template program (`useSuggestionSetting`), read live by an open session.
- Off means no line on any row (so the row keeps one height from set to set), no history read, and
  the week objective line without its direction words.

Every number below was computed by running the real code, on a barbell (20 kg bar, 1.25 kg plates,
so loads go by 2.5 kg) unless said otherwise.

## Why it can suggest less than last time

The suggestion does not ask "how do I beat last time". It asks "what load gives the same estimated
strength at what this row asks for". Several parts of that read lower than the set the lifter
remembers.

### It aims at the middle of the rep range and of the reserve range

A row of 8–12 reps at RIR 1–2 aims at 10 reps with 1.5 in reserve: 11.5 reps to failure.

- Last time: 80 kg × 8 at RIR 1, so 9 reps to failure. Its estimate is S = 80 × (1 + 9/30) = 104.
- The load for 11.5 reps to failure: 104 / (1 + 11.5/30) = 75.2, which the bar makes as 75.
- Suggestion: **75 × 10**. The same strength, at a different point of the range.
- The same history on a row of 8 at RIR 1 gives 80 × 8.

Even a set that hit the plan can come back lighter: 82.5 × 8 at RIR 1 on a row of 8 at RIR 1–2
aims at 9.5 to failure, which is 81.5 kg, and rounds to **80 × 8** (see rounding below).

### Earlier sets on the same muscles today shave it

Every working set of another exercise logged before this one on the same muscle group costs 1.5 %
(half that through a secondary muscle), at most 8 %. History is first scaled back up by the work
that came before it in its own session, so only a DIFFERENCE in position moves the number.

- Same history (80 × 8 at RIR 1, done first last time), same 8–12 at RIR 1–2 row, but four chest
  sets already done today: 104 × 0.94 = 97.8 → 70.7 → **70 × 10**.
- Two such sets: −3 % → **72.5 × 10**.
- If last time also came after four such sets: back to **75 × 10**.

### It rounds down

The target is rounded down to the heaviest load the gym holds that is at most 1 % over it (a whole
plate given up for 0.2 % is a rounding artefact, not caution). 81.5 kg on a bar becomes 80, since
82.5 is 1.3 % over.

When the next step down is more than 5 % under the target, the reps rise instead (up to 5 past the
top of the range). Dumbbells on a 2.5 kg rack, a row of 12–15 at RIR 1–2 (aims at 14.5 to failure),
last time 12.5 kg × 12 at RIR 1: S = 12.5 × (1 + 13/30) = 17.9, the target is 12.1 kg, the rack
holds 10 or 12.5 (3.5 % over), so it says **10 × 20**: 20 % lighter and well past the range.

### An unrated set reads as failure

A set logged with no effort is read as if it had nothing left (the fewest reps it allows, so it
can only read low), and it counts 0.6 as much as a rated one.

- Row of 8 at RIR 2. Newest session 80 × 8 with no effort, the one before 80 × 8 at RIR 2.
- The unrated set reads S = 80 × (1 + 8/30) = 101.3 instead of 106.7, weighted 0.4 against the
  older set's 0.5. The mean, 104.3, is 78.2 kg: **77.5 × 8**.
- Had the newest set been rated RIR 2 too: **80 × 8**.
- If no set in the history says how hard it was, set 1 is not worked out at all: it repeats the
  newest session (80 × 8).

### "5+" is a lower bound

A set logged "5+" (the professional scale's open end, or the simple scale's "easy") says only that
there were at least five left.

- For set 1 it is no reading at all. Last week 85 × 10 marked "easy", the week before 80 × 10 at
  RIR 2, row 8–12 at RIR 1–2: the 85 is skipped and the suggestion is **80 × 10**.
- Within the session it reads as exactly 5 left: 70 × 10 at "5+" suggests 75 × 10 for set 2, even
  if the lifter had 8 left.

### Set 2 on subtracts the fatigue of the set before

From set 2 on, the suggestion starts from the set just logged here. While that set met its row (reps
in range, effort inside the target) and the next row asks the same, it keeps the weight. Otherwise it
removes what that set costs the next one: 6 / 4 / 3 / 1.5 % at 60 / 120 / 180 / 300 s of planned
rest, scaled by how near failure it went (nothing from 4 in reserve).

Row of 8–12 at RIR 1–2, 120 s of rest:

- Set 1 80 × 10 at RIR 1 (on target): set 2 **80 × 10**.
- Set 1 80 × 10 to failure (0 left where 1–2 was asked): S = 80 × (1 + 10/30) = 106.7, minus 4 % =
  102.4, at 11.5 to failure = 74.0 → **72.5 × 10**.
- Set 1 80 × 12 to failure: **77.5 × 10**.

### A lighter week in the plan reads lighter

Last week (a test week) 100 × 6 to failure; this week 6 reps at RIR 3–4, which aims at 9.5 to
failure. That is 3.5 away from last week's 6, past the ±3 that compare, so the estimate is shaded
0.5 % and flagged rough: 120 × 0.995 = 119.4 → 90.7 → **90 × 6**.

### It averages the last three sessions

Set 1 reads up to three recent sessions, weighted 1, ½ and ¼. A lifter climbing 75 → 77.5 → 80 × 8
at RIR 2 on a row of 8 at RIR 2 has estimates 100, 103.3 and 106.7; their weighted mean is 104.8,
which is 78.6 kg: **77.5 × 8**, under last week's 80.

### It never adds progression on its own

Nothing in it adds an increment for next time. It solves the same strength for this row's target, so
a lifter who repeats exactly what the row asks gets the same weight back, and only a set that beat
its target reads stronger: on a row of 8 to failure, last time's 80 × 8 gives 80 × 8; 80 × 9 gives
82.5 × 8; 80 × 7 gives 77.5 × 8.

## The algorithm

### The estimate

One estimate for everything (records, progress, the suggestion), in `strength.ts`:

    S = w × (1 + n / 30)        n = reps + reps in reserve (reps to failure)

A single to failure is the weight itself. `w` is `weight_kg`, the number the lifter names (one
dumbbell, a bar's total, a stack), so S is an index per exercise, only ever compared
with itself. The inverse gives the load for a target: `w = S / (1 + n / 30)`, and the reps to
failure at a load: `n = 30 × (S / w − 1)`.

How a logged set is read (`rateSet`): failure is 0 in reserve; a RIR is taken as stored; "5+" is
an open lower bound; a legacy RPE is 10 − RPE; no effort reads as 0 in reserve and is marked
unrated.

### What a row asks for

`rowPlanOf` reads a planned set group:

- reps: the target, or for a range its low and high ends, and its middle (rounded down: 8–12 → 10);
- effort: failure (0), a RIR range (aims at its middle: 1–2 → 1.5), an RPE (10 − RPE), a %1RM, or
  nothing.

The target for an estimate is the middle reps plus the middle reserve (8–12 at RIR 1–2 → 11.5).

### The history read

`suggestionHistory` (in `strength.repo.ts`) reads, once per card (never per keystroke):

- the lifter's own COMPLETED sessions of the exercise (never a free session) within the last
  **16 weeks** (112 days) before this session started, newest first, working sets only (warm-ups
  never);
- for each, `prior`: the working sets of other exercises logged before this exercise began in that
  session, counted 1 on a shared muscle group and ½ through a secondary muscle (`priorSharedSets`);
- the newest session ever, for "Last time …" when the lookback holds nothing.

A machine re-chosen between plates and a pin stack drops the history built the other way: it is
another machine's numbers.

### Set 1

1. A row naming no effort goes to double progression (below).
2. If no set in the lookback says how hard it was, double progression too: unrated history can only
   read low.
3. Otherwise each session offers the set nearest the row's target in reps to failure (a tie keeps
   the earlier set), among the sets an estimate may read: a weight, at most 20 reps to failure, at
   most 4 in reserve, never a "5+".
4. That set is brought back to "fresh, first exercise": divided by what the sets before it in its
   session took (each costs the next by the fatigue model above, at the rest the next one actually
   had, 120 s when none was recorded), and by its session's `prior` (1.5 % a set, at most 8 %).
5. The **3 most recent** sessions whose set is within ±3 reps to failure of the target are averaged,
   weighted by:
   - recency: 1, ½, ¼ (by order among those sessions, not by date);
   - nearness: 1 at the target, ½ at ±3;
   - rating: 0.6 for an unrated set, 0.6 for one at exactly 4 in reserve (a rough call).
6. If none is that close, the nearest within ±12 are used instead, each shaded 1 % per rep past ±3
   (at most 5 %), and the result is flagged rough. Nothing within ±12: double progression.
7. Today's position is applied: × (1 − 1.5 % per earlier set on the same muscles today, at most 8 %).
8. The target load is solved and rounded (below). The hint is also flagged rough when the newest
   session it read is over 4 weeks old.

With nothing in the lookback: "Last time {date}: {set}. Start lighter." when an older session
exists, else "start with a weight you could lift about N times", N being the target plus one (8–12
at RIR 1–2 → about 13).

### Set 2 and after

From the set just logged here (the anchor):

1. Under a same-weight cue ("Mismo peso", the descending pyramids): set 1's weight, at the row's reps.
   On a row of 6–8 to failure after set 1 at 80 × 8: 80 × 7.
2. A row naming no effort, or an unrated anchor: double progression from the anchor.
3. **On target** (`onTarget`): the anchor's reps are in its row's range and its effort inside the
   target (failure: 0 left; a RIR range: inside it; an RPE: within half a point), and this row asks
   exactly what the anchor's row asked. The weight is kept, at the anchor's reps (clamped to the
   range), so straight sets do not nudge a step every set.
4. Otherwise: the anchor's S, minus what it costs the next set at the PLANNED rest, solved for this
   row's target. A "5+" anchor is read as 5 left: the result errs light on purpose.

### Solving and rounding

`w* = S* / (1 + target / 30)`, then `loadLadder` (`load-rounding.ts`) rounds it DOWN to the heaviest
load at most 1 % over it, in the equipment unit:

- a bar or a plate-loaded machine: its base plus the smallest plate on each side (1.25 kg / 2.5 lb);
- rack dumbbells: the gym's rack as the lifter described it, odd dumbbells included;
- a described pin stack: its pins;
- a kettlebell: 2 kg / 5 lb;
- anything else (a cable, an undescribed stack, a typed total): 2.5 kg / 5 lb.

The reps shown are the reps the estimate allows at the rounded load, minus the middle reserve,
rounded down:

- a fixed rep target shows the target;
- a range shows that number kept inside the range;
- when the rounded load is more than 5 % under the target (the gym's next step is too big), the
  reps may run up to 5 past the top of the range instead of an impossible jump (the 10 × 20 above);
- when even the lightest load is over the target, at least 1 rep and at most the top of the range.

### Double progression (no effort named)

A row that names no effort, or history that never said how hard it was, repeats the newest
session's first set whose reps sit within 2 of the range:

- over the range: one load step up, at the bottom of the range (8–12, last time 80 × 13 → 82.5 × 8);
- under it: one step down, at the middle (80 × 7 → 77.5 × 10);
- inside it: the same weight and reps (80 × 12 → 80 × 12).

From set 2 on, the same rule runs from the set just logged.

### Body weight works in reps

On body-weight or band exercises (`isLoadless`), or when every set is at 0 kg, the load is held and
the reps are the progression. At a held load S grows with 30 + n, so the fresh reps to failure are
`(30 + n) / carried fatigue / (1 − prior) − 30`, averaged over the 3 most recent rated sessions at
that load (weights 1, ½, ¼), today's position applied, and the hint is those reps to failure minus
the middle reserve, rounded down. It aims at the reserve, not at the middle of the rep range:

- last time 0 × 8 at RIR 1, row 6–10 at RIR 2 → **7 reps**;
- last time 0 × 8 to failure, row 6–10 to failure → **8 reps**.

Unrated history, or a row naming no effort, repeats last time's reps.

### %1RM rows

A %1RM row reads the estimated max: in each session, the best fresh estimate from a set that may
claim one (at most 12 reps to failure, at most 3 in reserve, never "5+"), averaged over the 3 most
recent sessions with one (1, ½, ¼). The load is that share of it, rounded down, at the row's reps.
80 % after 100 × 5 at RIR 1 (S = 120): 96 → **95 × 5**. With no such set yet: "No estimated max
yet".

### The week objective's direction words

Under "Last training" a line says what the plan changed since last week ("This week RIR 2 (last
week RIR 3)"), comparing the plan only. It may end with a direction ("add a little weight"):

- The plan's direction compares the first row of each week: the ratio of (1 + target/30) for last
  week over this week. Under 1 % it is "keep the weight", under 4 % "a little", past it the full
  words. Between %1RM rows it is the ratio of the percentages.
- The words show only when the set-1 suggestion, worked out from history alone (so the line holds
  all session), moves the same way against last time's first set (beyond 1 %), or when there is no
  such hint to compare.
- Example: 3 × 8 at RIR 2 after 3 × 8 at RIR 3 is 2.5 % heavier by the plan. After 100 × 8 at RIR 3
  the hint is 102.5: "add a little weight". After 100 × 8 at RIR 2 the hint stays 100 and the line
  shows the change alone.
- With the suggestion off (every built-in program, and a custom one until its switch is on) the
  line always shows the change alone, never a direction.

## How the built-in programs' sheets choose weight

The presets follow their source sheets, which put the load in the lifter's hands.

**Beginner program (Foundations).** Every working set goes to failure; no RIR is asked. The lifter
logs weight × reps and next time tries to beat it, with more weight or with more reps at the same
weight; the reps on the sheet are approximate. On straight sets the weight is trimmed about 5 % from
set to set to land on similar reps. Descending pyramids (8-6-4) keep one weight. Ramp-up sets are
there to find the working weight.

How the suggestion reads the same situations, on a row of 8 to failure with 180 s of rest:

| Situation                    | The sheet                    | The suggestion |
| ---------------------------- | ---------------------------- | -------------- |
| Last time 80 × 8             | beat it: 80 × 9, or 82.5 × 8 | 80 × 8         |
| Last time 80 × 7             | stay on 80 and beat 7        | 77.5 × 8       |
| Set 1 today 80 × 8, next set | trim about 5 % (about 76)    | 80 × 8 (kept)  |
| Set 1 today 80 × 7, next set | trim about 5 %               | 75 × 8         |

**Intermediate program (Progression).** RIR is prescribed per week and shrinks week by week, down to
failure in week 4. A set's weight is adjusted the next week by what happened: fell short, lower it a
bit; did more, or stayed further from failure, raise it a bit. Within a session the lifter drops
about 5 % between sets to hold the RIR.

How the suggestion reads it, on the main lift's 4 × 6 with 180 s of rest:

| Situation                                  | The sheet                   | The suggestion |
| ------------------------------------------ | --------------------------- | -------------- |
| Week 2 (RIR 2–3) after 100 × 6 at RIR 3    | the lifter's call           | 100 × 6        |
| Week 2 (RIR 2–3) after 100 × 6 at RIR 4    | further from failure: raise | 102.5 × 6      |
| Week 3 (RIR 1–2) after 100 × 6 at RIR 2    | the lifter's call           | 100 × 6        |
| Week 3, set 1 100 × 6 at RIR 1, next set   | drop about 5 % (95)         | 100 × 6 (kept) |
| Week 3, set 1 100 × 6 to failure, next set | drop about 5 % (95)         | 92.5 × 6       |

### Why it stays off there

On the built-in programs progression is the lifter's own call, guided by reps and effort: the sheets
say what to beat and how far from failure to stop. The suggestion holds an estimated strength and
solves it for the row's target, which is another plan's logic. A lifter who writes their own program
can switch it on.

## Known limitations

What the sections above do not already say:

- **It never plans progress.** A lifter repeating the plan gets the same weight, or less, and one
  working up a range (8, then 9, then 10 at one weight) is pulled to its middle each time.
- **Effort calls drive it**, and lifters tend to under-call their reserve by about a rep.
- **The fatigue numbers are models,** not measurements, and set 2 on uses the PLANNED rest, not the
  rest taken.
- **The formula is ±3 % or so,** and less sure past ±3 reps to failure of the sets it reads.
- **Per exercise only.** A variant swap or a machine re-chosen between plates and a stack starts
  with no history.
- **On target means the same row.** A pyramid step or any change of prescription between rows is
  re-solved, never kept.
- **Body weight is invisible.** On body-weight work a change in the lifter's own weight does not
  move it.
