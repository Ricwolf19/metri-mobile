# metri

metri's own words: training, the body, food and the lifter's data. One word per concept, in code,
copy, tests, issues and docs.

## People and accounts

**Lifter**:
The person using the app.
_Avoid_: User, athlete, client

**Owner**:
Whoever decides what metri is. An `(owner)` mark in the docs is their decision. The person a row
belongs to is the lifter.

**Local lifter**:
A lifter with no account, whose data lives only on the phone.
_Avoid_: Guest, anonymous user, offline user

**Adoption**:
Turning a local lifter into an account holder in place, keeping the same identity and everything
logged.
_Avoid_: Migration, account merge

**Premium**:
The paid tier. Its one capability is sync between devices.
_Avoid_: Pro, subscription

**Online feature**:
Something that reaches the internet for the lifter. Each is off until the lifter turns it on.

## Programs

**Program**:
A training plan made of program phases, whether metri ships it or a lifter writes it.
_Avoid_: Plan (the account's tier, or a day plan of food), routine

**Preset**:
A program metri ships. Copy calls it a "ready-made plan".
_Avoid_: Template (any program not yet started), built-in plan

**Focus**:
The half of the body a preset gives more sets to: Balanced, Lower body or Upper body. Each focus is a preset of its
own, shown as one card.
_Avoid_: Variant (the same movement on other kit), goal

**Enrollment**:
One lifter's run of a program, on a copy of it that is theirs to edit.
_Avoid_: Subscription, active program (an enrollment can have ended)

**Program phase**:
A block of weeks inside a program that repeats the same splits. Plain "phase" is fine inside
training.
_Avoid_: Routine, block, mesocycle

**Split**:
One day's list of exercises inside a program phase, such as "Push" or "Legs".
_Avoid_: Workout day, day, routine

**Twin split**:
A split holding exactly the same exercises as another in its program phase.

**Slot**:
An exercise's place in a split, with its prescription, rest and cue.
_Avoid_: Row, item

**Prescription**:
The sets, reps and effort a slot asks for in a given week.
_Avoid_: Target (food's word), goal

**Cue**:
A short instruction on a slot about how this program wants the exercise done.
_Avoid_: Badge, note (the lifter's own words on an exercise)

**Catalogue exercise**:
An exercise metri ships, with its muscles and instructions. A **custom exercise** is one the lifter
made.

**Variant**:
The same movement on other kit or with another grip. Each variant is its own exercise.
_Avoid_: Alternative (any exercise a slot may be swapped to)

**Muscle head**:
The unit metri counts training in, finer than a muscle group: the side delts, not the shoulders.
_Avoid_: Muscle group, body part

## Sessions

**Session**:
One visit of training, from its start to its finish. Copy may say "workout".
_Avoid_: Log, training (as a noun for one visit)

**Free session**:
A session tied to no program. It is logged and counted, and no program continues from it.
_Avoid_: Empty workout, quick workout

**Reopened session**:
A finished session taken up again from its own summary. It can be finished again, never abandoned.

**Planned snapshot**:
The prescriptions a session was started with, unaffected by later edits to the program.

**Weight**:
The number the lifter names for a set: the bar with its plates, the pin on a stack, or ONE dumbbell.

**Load**:
How a weight is built: which plates, which pin, one dumbbell or a pair.
_Avoid_: Load as a synonym of weight

**Volume**:
The total weight moved, counting both dumbbells of a pair.
_Avoid_: Tonnage

**Effort**:
How close to failure a set was, as reps in reserve (RIR) or in plain words.
_Avoid_: Intensity

**Effort mode**:
How an enrollment asks for effort: by RIR, in plain words, or not at all.

**Prefill**:
The numbers a set row opens with, taken from sets the lifter logged.
_Avoid_: Suggestion

**Estimate**:
The strength metri infers from a set's weight, reps and effort. There is one, behind every record
and trend.
_Avoid_: Max (a tested 1RM)

**Record**:
A set with something new on the bar: a heavier weight, or more reps at a weight.
_Avoid_: PR, personal best

**Effort check**:
A gentle note that the efforts reported do not add up. It is never a verdict.

**Swap**:
Replacing an exercise with another, for one session, a few, or the rest of the program.
_Avoid_: Substitution, change

**Skip**:
Leaving sets or an exercise of a session undone. They count as missed, never as trained.

## Adherence

**Training weekday**:
A day of the week the lifter chose to train on.

**Planned day**:
A date that falls on a training weekday. Only a planned day can be missed.

**Missed day**:
A planned day that passed with no session. Its split stays next.
_Avoid_: Skipped day, failed day

**Swapped day**:
Training a split other than the one up next. It is never a skip.

**Streak**:
Days in a row that kept to the plan. Rest and other activity are neutral.

## Injuries

**Problem**:
Pain or an injury the lifter recorded in one region, active until they resolve it.
_Avoid_: Diagnosis, condition

**Lock**:
The mark on an exercise that loads an active problem's region. It asks first and never blocks.
_Avoid_: Block, ban

**Adaptation**:
A swap made across a running program because of a problem. It can be undone.

## Body

**Nutrition phase**:
A stretch of cutting, maintaining, recomposing or bulking, with its pace and targets. Plain "phase"
is fine inside body and nutrition.
_Avoid_: Diet, goal (the weight a cut is planned from)

**Target**:
The calories and macros a day aims for during a nutrition phase.
_Avoid_: Limit, budget

**Weigh-in**:
One reading of body weight. Weight is judged by the week's average, never by one weigh-in.

**Tape check-in**:
A sitting that measures the body's sites with a tape.
_Avoid_: Check-in alone, wherever photos are also in play

**Site**:
A place on the body the tape goes.
_Avoid_: Measurement (the reading taken there)

**Photo check-in**:
A sitting of progress photos and clips, with at most one photo per pose.
_Avoid_: Check-in alone, wherever the tape is also in play; album

## Food

**Food**:
One item with its nutrients per 100 g.
_Avoid_: Product, ingredient (a food's part in a recipe)

**Own food**:
A food the lifter created, or saved from the online search. A **built-in food** is one metri
ships.
_Avoid_: Custom food

**Entry**:
One thing eaten on a day, with its totals as they were when it was logged.
_Avoid_: Food log, item

**Meal**:
A part of the day an entry belongs to: breakfast, lunch, dinner, snack or other.

**Recipe**:
Ingredients cooked into one dish and logged as one food.
_Avoid_: Saved meal

**Saved meal**:
Foods the lifter logs together, each as its own entry.
_Avoid_: Recipe, combo

**Meal idea**:
An example meal metri ships. A **day plan** is a full day of them.

**Unknown day**:
A day whose food or water was not fully recorded. It stays out of every average.
_Avoid_: Empty day, zero day

**Fasted day**:
A day the lifter says they ate nothing. It counts as a real zero.

## Reading it back

**Timeline**:
Everything recorded, newest first, on one list.
_Avoid_: History (one exercise's or one program's past), feed

**Highlights**:
A month or a year on one page.
_Avoid_: Wrapped, recap

**Inbox note**:
A short observation worked out from the lifter's own data.
_Avoid_: Notification (what the phone's system shows)

**Guide**:
An article that teaches, shared with metrifitness.com.
_Avoid_: Doc, article

**Manual**:
The help behind a section's "?", about that section alone.
_Avoid_: Guide, tooltip

## The lifter's data

**Module export**:
A file holding one area's data, and only that area's.

**Full backup**:
A file holding everything the lifter has logged. Photos travel only as metadata.
_Avoid_: Export alone

**Import review**:
What an import would add, keep and leave out, shown before anything is written.
_Avoid_: Preview, confirmation
