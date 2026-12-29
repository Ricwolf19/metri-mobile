# Domain docs

How the engineering skills read this repo's domain documentation. The layout is single-context.

## Before exploring, read these

- **`GLOSSARY.md`**, for the words.
- **`docs/adr/`**, the records that touch the area you're about to work in. Their marks, `(ADR 0012)`, sit
  beside the rules they explain.
- **The area's doc**, from the table in the root `AGENTS.md`. Most of metri's decisions are recorded there,
  or in the code's comments, and marked `(owner)`. Only those that are hard to reverse, surprising and a real trade-off have an
  ADR.

## Use the glossary's vocabulary

When your output names a domain concept (an issue title, a refactor proposal, a hypothesis, a test name),
use the term as `GLOSSARY.md` defines it, and none it lists under _Avoid_. A concept it lacks is a signal:
either the project doesn't use that word, or there is a gap to note for `/domain-modeling`.

**Stored names differ, and stay.** They are wire format or export keys, so a rename breaks old files and
other installs. Write the glossary's word everywhere else.

| Glossary           | Stored as                           |
| ------------------ | ----------------------------------- |
| Program phase      | `routines`                          |
| Split              | `workout_days`                      |
| Slot               | `workout_day_exercises`             |
| Prescription       | `week_configs`                      |
| Enrollment         | `user_programs`                     |
| Session            | `workout_logs`                      |
| Missed day         | `training_days`, status `skipped`   |
| Other activity     | `training_days`, status `active`    |
| Problem (injuries) | `injuries`                          |
| Nutrition phase    | `body_goals`                        |
| Weigh-in           | `body_metrics`                      |
| Tape check-in      | `body_measurements`, a row per site |
| Photo check-in     | `progress_checkins`                 |
| Own food           | `custom_foods`                      |
| Entry              | `food_logs`                         |

The guides' glossary inside the app (`src/features/docs/`) is another thing: it teaches lifters training
words, and it comes from metrifitness.com.

## Flag conflicts

If your output contradicts an ADR or an `(owner)` rule, say so instead of overriding it:

> _Contradicts ADR 0012 (a free session is a sentinel), but worth reopening because…_
