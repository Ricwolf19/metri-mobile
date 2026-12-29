# Nutrition (`src/features/nutrition/`, `src/app/food/`)

The food diary, its catalogue, water, recipes, reports and imports. Targets and nutrition phases are
`docs/body.md`'s.

## The diary

- **An unlogged day is unknown, not zero** (owner; ADR 0011). Ask `day-marks.ts` what a day is, never
  whether its total is 0. A metric counts only logged and fasted days, and says how many it left out.
- **A day after today is planned, never eaten** (owner): no average, streak or verdict reads it.
- **Every added entry goes through `writeEntry`**, which grows the same food in the same unit instead of
  adding a row (owner). The two imports insert their own rows. Whatever inserts into `food_logs` calls
  `clearFasted` in its transaction, since a fast lives only on a day with no food.
- **A value is judged against its target only by `status.ts`** (owner), and a word or a glyph rides with
  the colour. The streak, the share cards and a day plan's gaps stay uncoloured.
- **metri never asks for the microphone.** Dictating a meal is the keyboard's own, and `RECORD_AUDIO` is
  blocked in `app.json`.

## The catalogue

- **The base is clean** (owner; `built-in.ts`). metri's foods stay unlisted until the lifter turns them
  on, but their ids still resolve through `phoneFood`. An empty list names every way to fill it.
- **Food ids are stored**, here and in metri-web's URLs: never rename one, or a meal idea's or day plan's.
- **The data is generated**: fix a value or a name in `scripts/build-foods.ts` and `scripts/foods/`.
- **metri-web copies the data files, `portions.ts` and `ATTRIBUTION.md`**, and ports the rules
  metri-web's `docs/foods.md` lists. After changing one, run metri-web's `scripts/sync-foods.ts`. It refuses a copied
  file that imports anything but types.
- **Hand every search the same `searchableFoods` list**: the index is kept per list object, and a new
  list rebuilds it on a keystroke.

## Online food search

- **Opt-in, recommended, never needed** (owner). The gate and the places its copy lives are
  `docs/small-features.md`, "Online features".
- **One service is asked, metrifitness.com** (owner; ADR 0013). The search words, the app's language and
  a picked food's id go out, with no session and no cookie.
- **The contract is metri-web's `docs/foods.md`**: the answers' shapes, the error codes and the ids it
  shares with the phone. `online/fixtures/app-*.json` are copies of its fixtures: refresh them by copying.

## Labels and barcodes

- **Both work offline.** A label's photo is read on the phone and deleted, read or not. The legal page
  and the permission strings promise it.
- **The packaged extract is ODbL**: it stays public, and its credit shows wherever a product does
  (`src/features/nutrition/ATTRIBUTION.md`).

## The food import

- **One reader for every file** (`food-import.ts`, whose head lists the four shapes). Importing a file
  twice adds nothing.
- **Only the foods and recipes file updates what the lifter has** (owner); every other import only adds.
  It has its own `FOODS_FILE_VERSION`, apart from `EXPORT_VERSION`.
