# Exercise illustration attribution

The PNG frames in this directory are a subset of the Workout Guide asset
library by [Bryl Lim](https://bryllim.com), redistributed under
[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

Some first-pose frames are rasterized adaptations of artwork from
[Everkinetic](https://github.com/everkinetic/data), also CC BY-SA 4.0.

Changes made for metri: 70 of the 302 exercises were selected and the files
renamed from the source slugs to metri's catalog exercise ids. The images
themselves are unmodified. The last 19 rows below (from `pull-up` on) were taken
from commit `aac599224bb9780305239607ef98540b7e0ce389` of
[bryllim/workout-guide](https://github.com/bryllim/workout-guide)
(`packages/workout-guide/assets/<slug>/frame-{1,2,3}.png`). Source slug per file:

| metri id                        | Workout Guide slug                 |
| ------------------------------- | ---------------------------------- |
| barbell-back-squat              | squat                              |
| barbell-bench-press             | bench-press                        |
| incline-bench-press             | incline-bench-press                |
| close-grip-bench-press          | close-grip-bench-press             |
| deadlift                        | deadlift                           |
| sumo-deadlift                   | sumo-deadlift                      |
| romanian-deadlift               | romanian-deadlift                  |
| overhead-press                  | overhead-press                     |
| seated-dumbbell-press           | seated-dumbbell-press              |
| lat-pulldown                    | lat-pulldown                       |
| leg-press                       | leg-press                          |
| leg-extension                   | leg-extension                      |
| lying-leg-curl                  | lying-leg-curl                     |
| barbell-curl                    | ez-bar-curl                        |
| hammer-curl                     | hammer-curl                        |
| barbell-skullcrusher            | skull-crusher                      |
| back-extension                  | back-extension                     |
| crunch                          | crunch                             |
| standing-calf-raise             | standing-calf-raise                |
| machine-chest-press             | machine-chest-press                |
| dumbbell-fly                    | dumbbell-fly                       |
| cable-fly                       | cable-fly                          |
| lateral-raise                   | lateral-raise                      |
| cable-lateral-raise             | cable-lateral-raise                |
| rear-delt-fly                   | rear-delt-fly                      |
| machine-shoulder-press          | machine-shoulder-press             |
| machine-row                     | machine-row                        |
| dumbbell-row                    | one-arm-dumbbell-row               |
| seated-cable-row                | seated-row                         |
| t-bar-row                       | t-bar-row                          |
| hack-squat                      | hack-squat                         |
| bulgarian-split-squat           | bulgarian-split-squat              |
| preacher-curl                   | preacher-curl                      |
| barbell-spider-curl             | spider-curl                        |
| incline-dumbbell-curl           | incline-dumbbell-curl              |
| tricep-pushdown                 | tricep-pushdown                    |
| overhead-tricep-extension       | dumbbell-overhead-tricep-extension |
| cable-overhead-extension        | overhead-tricep-extension          |
| dumbbell-kickback               | tricep-kickback                    |
| cable-crunch                    | cable-crunch                       |
| pull-up                         | pull-up                            |
| goblet-squat                    | goblet-squat                       |
| dumbbell-romanian-deadlift      | dumbbell-romanian-deadlift         |
| skullcrusher                    | dumbbell-skull-crusher             |
| push-up                         | push-up                            |
| decline-push-up                 | decline-push-up                    |
| chin-up                         | chin-up                            |
| negative-pull-up                | negative-pull-up                   |
| band-lat-pulldown               | banded-lat-pulldown                |
| band-row                        | banded-row                         |
| band-face-pull                  | banded-face-pull                   |
| split-squat                     | split-squat                        |
| front-foot-elevated-split-squat | front-foot-elevated-split-squat    |
| step-up                         | step-up                            |
| single-leg-romanian-deadlift    | single-leg-romanian-deadlift       |
| nordic-hamstring-curl           | nordic-hamstring-curl              |
| sissy-squat                     | sissy-squat                        |
| kettlebell-swing                | kettlebell-swing                   |
| hanging-knee-raise              | hanging-knee-raise                 |

Warm-up step demos (resolved by step name in `src/features/training/warmup-visuals.ts`)
keep their source slug as the file name:

`cycling`, `band-pull-apart`, `glute-bridge`, `dead-bug`, `scapular-push-up`,
`bodyweight-squat`, `cat-cow-stretch`, `kneeling-hip-flexor-stretch`,
`hamstring-stretch`, `doorway-chest-stretch`, `wall-calf-stretch`. The catalog's
`band-pull-apart` exercise (seed v19) shows the same `band-pull-apart` files, and
its `glute-bridge` exercise (seed v22) the same `glute-bridge` files.

These assets remain under CC BY-SA 4.0. The app's source code is licensed
separately and is not a derivative of the images.

## Other third-party data in the app

This file covers the exercise illustrations only. The food diary's nutrient
data (USDA FoodData Central, public domain) is attributed next to it, in
[`src/features/nutrition/ATTRIBUTION.md`](../../src/features/nutrition/ATTRIBUTION.md)
— kept separate so the CC BY-SA statement above is not read as covering it.

## Where the frames render

On the exercise detail screen (`/training/exercise/[id]`), beside the visible
credit line, and as a still at the top of the session card, whose name opens
that screen. The catalog list stopped rendering them: a catalog variant without
its own frames must show none rather than a sibling's, and `exercise-visuals.ts`
enforces that catalog ids never fall back to name matching (only custom
exercises do).
