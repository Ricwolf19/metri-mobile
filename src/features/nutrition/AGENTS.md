# Nutrition (`src/features/nutrition/`)

Read with the root `AGENTS.md`, whose "What this is" holds the export/import promise the food
data card keeps. A phase and its targets are in `src/features/body/AGENTS.md`.

## The food diary

- **Food diary** (`features/nutrition/`). The catalogue is GENERATED (The catalogue, below —
  never hand-edit a value; food ids are written into `food_logs.foodId`, never rename one). Only
  user-made foods live in the DB (`custom_foods`). A `food_logs` row SNAPSHOTS its totals, so regenerating the catalogue or
  deleting a custom food never rewrites what was eaten; catalogue entries re-resolve their name
  at render so the language follows the app. Meals are `MEALS` in that order — breakfast, lunch,
  dinner, snack, `other` (the catch-all, owner's call 2026-12-01); `meal` is stored text, so a
  reader meets one it does not know as Other (`mealOf`, checked against `MEALS`: indexing an
  object found `constructor`), never drops it. **The tab has four
  sections** (owner's call 2026-12-01, after FatSecret's reports, read on one screen), in this
  order since 2026-12-02 (owner's call: the phase and its targets up, the reports last): while no
  phase runs, START YOUR PHASE (`StartPhaseCard`) leads under the header, since every target on
  the tab comes from one — and is then ALL the tab says about phases (owner's call, 2026-12-02):
  the numbers a phase starts from (the weight it plans on, maintenance, body fat), the phase
  they suggest, where a missing one comes from, and the dietitians near you; then TODAY (its title IS the day, with the stepper beside it,
  held on ONE line: it shrinks, then steps down to a shorter form of the same day — "Thursday,
  November 26, 2026", "Thu, Nov 26, 2026", "Nov 26, 2026" — never wrapping under the arrows nor
  cut to an ambiguous "…", `SectionLabel`'s `fit`, `formatDateKeyForms`, 2026-12-10; water FIRST,
  over the calories (owner's call, 2026-12-10: logged all day long); the calories as a ring and
  the macros and fiber as bars against the phase, `DayTotalsCard`; the meals; meal ideas),
  PHASE & TARGETS (only while a phase runs: the phase, its weekly weight
  check, the energy card; the jump row drops its chip otherwise), REPORTS
  (`NutritionReports`, a calendar week at a time, Monday first, its week named on one line the
  same way — "This week · Nov 30 – Dec 6", else the dates alone: calories per day with the goal
  dashed and the daily average solid, the split by meal with %, macros per day as shares of their
  energy, and a nutrients table of Total / Goal / ±), and YOUR FOOD DATA last, ONE row whose sheet
  holds the imports, exports and both AI prompts (`FoodDataCard` on `plan/DataEntryRow`; owner's
  call, 2026-12-03: the card and two prompts took a screen). The blocks below the fold mount through
  `Deferred` in that order (`src/test/screens/nutrition.test.tsx` holds it). The jump row's sheet
  lists the blocks of each section under it (`nutrition/jumps.ts`, owner's call 2026-12-10: the
  day's totals, water and the meals; the phase's week and energy; the four reports), each a
  `JumpAnchor` around its block (`src/components/AGENTS.md`, "The jump row"). The judged number is the week's average over LOGGED days (an
  unlogged day is unknown, not zero: it draws no bar and joins no average or goal — the table's
  goal is the daily target times the days logged; a day after today is PLANNED, not eaten, and
  reads as unlogged whatever was copied onto it, `weekReport`'s `today`; a day marked unknown is
  left out and a fast counts as 0, "Unknown and fasted days" below), and the reports' percents add up to 100
  (`percentages`, largest remainder). Fiber's goal is 14 g per 1,000 kcal of the target (the
  DRI's adequate intake), the phase setting none.
- **Status colours** (owner's call, 2026-12-10, overriding "no red, no failed states on food": the
  lifter wants to see at a glance whether the day is over, short or in range). A value against its
  target is GOOD within 10 % either way (green), CAUTION 10–20 % off (orange), ALERT past 20 %
  (red), judged on the whole percent the screen writes (`status.ts`, pure and tested: `judge`,
  `judgeDay`, `judgeRows`). TODAY is still being eaten, so a shortfall is not one yet and only an
  excess is flagged; a day AHEAD is planned, never judged; a past day with nothing logged is
  unknown, never short of everything, and so is a day MARKED unknown (it passes no targets, so
  nothing on it is judged or coloured; "Unknown and fasted days" below); a fast has nothing in it
  to judge (its bar sits at 0 and says "fasted"); fiber's goal is a floor (any amount past it is good); a
  week's table that holds today, logged, flags only an excess. Where it shows: the calorie ring's
  arc (`KcalRing`'s `color`) with the words under "N kcal left/over" ("A bit over · 11%"), each
  macro and fiber bar (its own colour up to the target, the excess past it in the status colour,
  a judged shortfall washing the empty track, a ✓ beside the name on target, the words under the
  bar off it), the reports' per-day calorie bars (`BarChart`'s per-bar `color`, the readout and
  the chart's spoken summary carrying the words) and the nutrients table's ± (the number in its
  colour, the words under it). Colour is NEVER the only signal: a glyph (✓, ^ over, v under) and
  words ("On target", "A bit over/under", "Well over/under") ride with it (`StatusTag`,
  `statusText`), and a bar's height stands against the dashed goal. The status tokens
  (`--status-good|caution|alert`, `tokens.ts`, mapped once in `nutrition/colors.ts`'s
  `STATUS_TOKEN`) are a LAYER over the series colours (a meal, a macro, water), which stay as they
  are; `colors.test.ts` holds them to 4.5:1 on the card and the page and apart from every series.
  The streak, the share cards and a day plan's gaps stay uncoloured.
- **Water** is its own table, `water_logs`
  (one synced row per drink: an add is undone by deleting its row and two devices' adds both
  count), deliberately NOT a `food_logs` kind — water has no meal, name or energy, and every
  food reader (totals, the logged-days average, the meals, the import's duplicate key) would have
  to skip it; a water-only day read as a logged day of 0 kcal. `WaterQuickAdd` is
  self-contained (a user and a day) so any screen can host it: +250 ml, any amount up to
  `MAX_WATER_ML`, undo the last. Its target is the hydration calculator's KEPT run, re-read from
  its inputs (that calculator now keeps one, "Use as my water target"), else the same formula on
  the lifter's weight, else 2 L. The day sheet shows the day's food and water under the training
  (`DayFoodSummary`), and what the metrics make of the day: a fast, a day marked unknown (its
  entries still listed), food missing on a past day, water marked unknown. It is fully
  offline; the one online lookup is the OPT-IN online food search (owner's call, 2026-12-10:
  "Online food search", below), off until the lifter turns it on, and the diary works the same
  without it. Attribution: `features/nutrition/ATTRIBUTION.md`.
- **"Share this day"** (owner's call, 2026-12-03: "what I ate today", made to post), under the
  day's copy button once the day holds a food (`nutrition/share/`): the day's card — its
  calories against the phase, protein/carbs/fat and water in their series colours, each meal
  eaten with its kcal and % — and, beside it once anything in its week was eaten, the week's
  (the reports' `weekReport`: the daily average over LOGGED days, a bar a day, the goal dashed).
  A day ahead reads "What I plan to eat". A day whose food is unknown carries no targets (the tab
  passes none) and water marked unknown is left off the card; the week's card says its unknown
  days beside the days logged. Same words as the tab, no red; the cards are
  `src/features/share/AGENTS.md`'s panel cards, and the PNG leaves only through the OS sheet.

## Unknown and fasted days

- **A missing number beats a wrong 0** (owner's call, 2026-12-10: an unlogged day read as a day
  of nothing skewed every average). A day's FOOD and, apart, its WATER read as one state
  (`day-marks.ts`, pure, the one reading every metric shares): **logged** (something logged, not
  marked unknown), **fasted** (food only: marked fasted with nothing logged — a real day of 0
  kcal), **unknown** (marked unknown: eaten or drunk but not, or not fully, logged), **unlogged**
  (a PAST day with nothing and no mark — unknown by itself, derived, no row written), **open**
  (today with nothing yet: the day is not over, never counted, never called unknown) and
  **ahead** (planned, `copy-days.ts`). A metric counts only logged and fasted days, and
  `isUnknownDay` (unknown or unlogged) is what it leaves out AND says it left out.
- **The rules, exactly.** An unknown mark makes a day unknown even with entries: they stay in the
  diary and leave every metric until the mark is cleared; logging more never clears it. A fast
  is offered only while the day holds no food (`setDayMark` refuses one beside food), and
  logging a food on a fasted day clears the fast — every writer of `food_logs` calls
  `clearFasted` in its own transaction: `writeEntry`, the ONE way an entry is added (a row's +,
  `logFood`, the detail, a quick add, a meal or a day plan, a copy's `copyEntry`), whether it
  writes a row or grows the one the meal holds; and the two imports, which write their rows as
  they are (the food import, the full backup's import). A fast still found beside food reads as
  logged. Water has no
  fast. Marks after today are ignored (planned days are never counted). One mark per (user, day,
  kind), the newest winning; clearing deletes the row.
- **`day_marks`** (`id`, `user_id`, `date`, `kind` food | water, `status` unknown | fasted, the
  stamps; unique per user, date and kind) is LOCAL ONLY (never in `SYNC_TABLES`, no tombstone:
  `src/features/sync/AGENTS.md`). The food export and the full backup carry it (`dayMarks`,
  `EXPORT_VERSION` 12, JSON only: the CSV stays the diary and the water). On import the device's
  mark wins (`onConflictDoNothing`), a fast never lands on a day that holds food, and the file's
  entries clear a fast they land on. The review before either import has a line for them ("Days
  marked unknown or fasted", with their span) and counts the ones the device keeps — a day it
  already marked, a fast on a day that holds food — with what is already here.
- **Where it shows.** On Today, each mark sits IN the card it is about (owner's request,
  2026-12-21: a card of their own, "This day's log", sat apart from the food and the water it
  marked): `DayMark kind="water"` under the water card's add buttons (`WaterQuickAdd`'s `mark`),
  `DayMark kind="food"` at the foot of the day's calories, under a hairline (`DayTotalsCard`'s
  `mark`). Each says its kind's state in words and offers Mark unknown / Mark fasted (food with
  nothing logged) / Clear mark, every button named with its kind for a screen reader ("Food: Mark
  fasted", "Water: Mark unknown"), spoken, never toasted: the card shows the change; nothing for a
  day ahead. What a mark is for is the Today manual's (`manual.nutrition.today.read5`). A day whose food is
  unknown passes no targets to `DayTotalsCard` and the share card. The reports' days say "fasted",
  "marked unknown" or "not logged" (`dayStateCaption`), a fast's bars sit at 0, and under the range
  `NutritionReports` says how many of the week's days are unknown and that they may explain a
  result the lifter did not expect (`weekReport`'s `daysUnknown`: unlogged past days and marked
  ones). The habit line counts a fast and drops a day marked unknown (`countedFoodDays`). The
  inbox's food notes, Home's food card, the timeline and the calendar's day sheet read the same
  states (their own `AGENTS.md`).
- **Asking for the gaps.** A lifter KEEPS a kind once they logged or marked it in the last
  `DIARY_RECENT_DAYS` (14), and food also while a phase runs (`followedSince`, from the first such
  day, so a lifter who just began is never asked about the days before). Only a kept kind is
  asked about: Home's "Days to fill in" (`daysToFill`, `src/features/home/AGENTS.md`) and the
  evening reminder (`missingOn`, `src/features/notifications/AGENTS.md`). A link may open the tab
  on a day (`?date=`, read by `askedDay`: a real day no later than today, else the tab stays put;
  `at` makes the same day asked twice land twice).

## The catalogue

- **Two generated modules, one catalogue** (2026-12-02, to compete with FatSecret's generic
  foods): `foods.data.ts` holds the 146 curated STAPLES (SR Legacy, `scripts/foods/curated.ts`;
  `FOODS` is these only — the meal ideas, the day plans and the knowledge base's food pages use
  them) and `fndds.data.ts` every FNDDS 2021–2023 food that ships (~5,200 "as eaten" foods:
  Mexican and US dishes, drinks), one array per food inside a FUNCTION. Read the whole catalogue
  only through `catalog.ts`: `catalogFoods()`, `catalogFood(id)` (a staple's id never loads the
  rest), `isCatalogId`, `catalogFoodsFor(locale)` (the search's `Food`s, the same objects every
  call, so their folded names are worked out once) and `useCatalogLookup()` for a screen that only
  NAMES logged entries: it answers from the staples until something else loads the catalogue (the
  food search opening), then re-renders, so the app's first render never builds five thousand
  foods (all four tabs mount at launch) and an FNDDS entry reads as logged until then. Never
  import `fndds.data.ts` anywhere else. An FNDDS id is `fndds-<USDA food code>` (the code survives
  FNDDS releases, the `fdcId` does not); the slugs shipped before it are frozen in
  `catalog.test.ts` and must keep resolving. An FNDDS food with a staple's name in either language
  is folded into the staple, its portions kept: one name, one food.
- **Per food**: `Per100`, the label's sugars, saturated fat and sodium (`LabelExtras`, null where
  USDA lists none — never 0), the default serving (FNDDS's "Quantity not specified") and up to 8
  household portions (`Portion`: USDA's English and its grams, lightest first, one per weight).
  **The Spanish names are metri's translations** (`scripts/foods/es-names.json`, by food code),
  written to `scripts/foods/glossary.ts`: Mexican usage ("jitomate", "frijoles", "elote", "papa",
  "cacahuate"), USDA's comma structure (the food, then its variants), "NFS" dropped, no brand
  added; its `AVOID` words (another country's Spanish) fail the build and `transform.test.ts`.
  **Portions read in Spanish by rule** (`portions.ts`, `portionEs`: the measure first, its size
  words after it and agreeing — "1 large single serving bag" → "1 bolsa individual grande"; a food
  that is its own unit counts in "piezas"). The build ships only portions those rules can write,
  never a weight in disguise ("1 oz") or USDA's bookkeeping ("1 oz yields", "1 cubic inch").
- **Rebuilding**: `bun scripts/build-foods.ts` downloads FNDDS and SR Legacy from FoodData Central
  into a cache (or reads `--fndds <json> --sr <json>`), writes both modules and formats the
  staples (`fndds.data.ts` is in `.prettierignore`: one food per line). A new FNDDS release fails
  the build listing the food codes with no Spanish name yet (in a TSV): translate those into
  `es-names.json` with the glossary. The pure half is `scripts/foods/transform.ts`. Size: ~1 MB of
  source, ~1.15 MB of Hermes bytecode (~0.3 MB compressed, in the APK and in every OTA update).

## Logging a food

- **A meal's + opens the food search OVER the diary** (`AddFoodSheet`, a `fill` sheet; owner's
  call 2026-12-02, after FatSecret), rising at the FULL stop, the whole screen with every option
  in it (`openFull`; owner's call, 2026-12-10), its chevron down to 80 %. Home's meal buttons and
  the "Log food" shortcut open the same
  `FoodLogger` as the `/food/add` screen. Top to bottom: the meal it goes to (▾ switches it), the
  search (`useDebounced`, 150 ms; `searchFoods` puts the name that IS the query first, then names
  starting with it as whole words ("Agua tónica" for "agua"), then names starting with it inside
  a longer word ("Aguacate"), then a later word starting with it, the lifter's own foods first in
  a tier; a
  plural reads as its singular — "huevos" finds "Huevo", "tamales" "Tamal" — and a catalogue food
  also answers by its name in the OTHER language, after every match in the app's and by whole
  words only, so "egg" finds the eggs in Spanish and "pan" never brings "Spanish rice"),
  the quick-action tiles (Scan barcode, Describe your meal, Quick add, New food, Meal ideas — ONE
  `actions` list, built in `FoodLogger`, three to a row; a search with no result offers New food
  and Quick add), then History (the favorites first, each with a star, then `recentFoods` at
  the amount last logged, a food once — a LIVE read, `recentEntriesQuery`, so what a row's + just
  logged shows at once) | Search (A to Z until a word is typed; typing on History
  moves to Search) | My foods, with a chip row under the tabs for the lifter's Foods, saved Meals
  and Recipes (2026-12-02: the three tabs stay three, uncluttered — a fourth and fifth segment
  would not fit "Mis alimentos" — and favorites lead the tab the sheet opens on, so they need no
  tab of their own), one `FlashList`, which a new word, tab, chip or source scrolls back to its
  top (owner's call, 2026-12-10: the first results of a new search sat out of sight above where
  the last one was scrolled to). **The reset holds only with the list's anchoring OFF**
  (`FRESH_LIST`, `lib/fresh-list.ts`, on this list and `FoodSearchSheet`'s; owner's report,
  2026-12-21): FlashList v2's `maintainVisibleContentPosition` is ON by default and keeps the row
  that topped the viewport in place across a data change — a narrower search keeps that food (the
  same key), so the list scrolled back to it behind the reset. Never turn it back on for a list
  whose data a query replaces.
  **The Search tab filters by source** (owner's request, 2026-12-21; `food-sources.ts`): a
  `ChipRow` under the tabs — All, Catalogue (the built-in catalogue: the USDA rows and the bundled
  packaged extract), Mine (the lifter's own foods — made, copied, imported, saved from the online
  search or a label — their recipes and their saved meals; a favourite is no source, a starred
  catalogue food stays the catalogue's) and Online (the opt-in search, ALONE: its answers are not
  rows, they fill the list's empty slot). All lists a saved meal the words name first, then every
  food in the search's order, then the online section. Every row on History and Search carries its
  source as a glyph AND a word (`SourceTag`: catalogue, mine, online, or "Saved meal" with its
  bookmark), and the row's spoken name ends with it; My foods, one source, tags nothing. Each
  filter's empty state says what it is: Catalogue, nothing in it matches (New food, Quick add);
  Mine, none of your foods match "x" with "Create it" (New food); Online, its own states
  (`OnlineFoodResults alone`, "Online food search" below). Nothing on it needs the network but
  Online's results.
  A row reads in three weights (2026-12-21): the name (medium, ink-50) with its variant in
  parentheses (`foodTitle`: the text after the first comma, regular ink-400); the amount in lime
  with a ▾ cycling `servingsFor` (the last amount, the food's serving, its first four household
  portions, 100 g — an amount a portion weighs reads as that portion, "1 cup (158 g)") and its
  kcal with their share of the phase's target (`targetShare`; no phase, no share) in ink-200;
  then, as meta, its protein, carbs and fat for that amount (`diary.macroLine`) and its source.
  A + logs and stays. Leaving for a screen closes the sheet first.
- **The search is fast on every keystroke** (owner's report, 2026-12-10: "not optimised";
  measured on a desktop with the JIT off, as Hermes runs, a keystroke over the ~5,300 foods went
  from ~35 ms to ~8 ms).
  Every food's names are folded AND split into words once (`keysOf`; `fold` skips the
  normalisation for plain ASCII), a list is put in each tier's order once and kept per list object
  (`indexOf`: own foods first, then shorter, then A to Z, by either language's name), so a search
  only drops each hit into its tier's bucket and sorts nothing, and a query that types on from the
  last one looks only through that one's hits (`narrows`: never when a longer word's plural reads
  as another, "nuec" → "nueces" finding "nuez"). `searchableFoods` hands every search (the add
  sheet, the editors' `FoodSearchSheet`, the described meal) the SAME list while the lifter's own
  foods read the same, so the index and the A to Z order (`sortFoods`, kept too) outlive a sheet;
  the add sheet builds it once it has risen (`prepareSearch`), not on the first keystroke. Every
  ranking rule above is unchanged: `catalog.test.ts` holds the search to the full-scan reference
  it replaced, keystroke for keystroke, in both languages.
- **The same food twice in a meal is ONE entry** (owner's call, 2026-12-10: two slices of pizza
  logged one at a time read as two rows; "2 slices" is what was eaten). An entry stores the unit
  its amount was counted in as the grams ONE of it weighs (`food_logs.unit_g`, also on
  `saved_meal_items` and `recipe_items`: 1 for grams, a serving's or a household portion's
  weight, NULL where nobody said — a quick add, a meal idea's grams, a row from before). Every
  add goes through `writeEntry` (`food-log.repo.ts`): when that day's meal already holds the
  same food (the same id) in the same unit (`joins`, `food-merge.ts`), that entry GROWS — the
  grams and the two snapshots summed (`joined`: what was eaten first keeps its numbers), the unit
  kept, `updatedAt` stamped — else a new row. Variants stay apart: another food, or the same one
  in another unit ("1 slice" and "100 g" are two rows); a quick add never joins. An amount
  stored with no unit reads as the other's unit when it is a whole number of it, else as grams.
  Every path writes this way: a row's + (the unit its amount is, `namedUnit`: a portion or the
  serving it weighs, else grams — History offers ONE of the unit last logged, so its + joins),
  the detail's Add and a scanned package (the unit picked), a saved meal or a meal idea (each
  food), "Describe your meal" (the unit said, `unitSaid`) and a copy (`copyEntry`). The spoken
  confirmation says which it was ("Added to the Pizza already in Lunch", `loggedText`). Rows
  that were never joined — logged before 2026-12-10, another device's, an import's — are joined
  ON DISPLAY (`groupEntries` in `useDiary`: summed at the first one's place, `merged` the ids
  read in), never by a repair at launch: one would delete rows another device may still be
  changing, and run again for every pair sync brings. Saving or removing a displayed entry writes
  it back as one (`saveEntry`, `removeEntry`: the rows read in deleted and tombstoned). A row
  reads its amount in its unit (`readAmount`, `amountText`: "2 × 1 slice (214 g)", "2 servings
  (300 g)", "150 g"); an FNDDS food reads grams until the catalogue loads, and a unit the food
  no longer lists still counts, as a serving of that weight.
- **The food detail** (`FoodDetailSheet`, full height, over the search or over the diary) is one
  food or one logged entry: the amount in servings, household portions (a `Select` listing them
  when the food has any, the serving left out when a portion weighs as much) or grams
  (`gramsFor`; switching the unit keeps the grams EXACTLY: the rounded amount a switch writes,
  "3.33" servings, stands for the grams it came from until it is edited, so 100 g switched there
  and back is 100 g and the entry stays unchanged), Add or Save (the header's ✓), `MacroStats` with each share of
  its target, and the `NutritionLabel` (also on the knowledge base's `/food/[id]`, its amount
  chips the same servings): kcal with kJ (× 4.184), protein, carbohydrates with fiber and sugars
  under them, fat with its saturated fat, and sodium (mg), for the amount and per 100 g — the
  extras only where the catalogue knows them (`extras`, scaled by `scaleExtras`: the lifter's own
  foods carry none, so those rows are left out, never a made-up 0; a logged entry stores no
  extras, they are read from the catalogue food behind it), and a quick add's unasked fiber reads
  "—" (`knownFiber`). An entry opens in the unit it was counted in (`unit_g`; one from before
  in the unit it weighs one of, else grams), so "2 slices" reads 2, and Add hands the unit back
  with the grams. An entry changes its amount or its unit (rescaled from its food while known,
  else from its own snapshot, `entryBasis`) or its meal (`saveEntry`, `updatedAt` stamped), or
  goes by a hold (`removeEntry`); a quick add keeps its typed numbers, corrected in the
  quick-add sheet. A label is edited where it lives:
  the lifter's own food on `/food/new?id=`, a catalogue food only as a copy (`?from=<slug>`) —
  the USDA rows stay as published — and an entry already logged keeps its snapshot either way.
- **Describing a meal** (`MealTextSheet`, the "Describe your meal" tile; owner's call 2026-12-02:
  every free, offline nutrition feature is approved). The lifter types or DICTATES the meal —
  the keyboard's own microphone (Gboard's), never metri's: `RECORD_AUDIO` stays blocked and
  "metri never asks for the microphone" stays true. `meal-text.ts` (pure, vitest on a fixture
  catalogue) reads the words into drafts: cut at commas, full stops, new lines and a new amount
  mid-phrase (dictation drops the commas), and at "y"/"and"/"con"/"with" UNLESS the catalogue
  names the phrase whole in that order ("café con leche", "arroz con leche" stay one food);
  amounts in digits (decimal comma or point, "1,500" as thousands, fractions, "½") or words
  ("media docena", "half a", "taza y media"), before the food or after it ("pollo 200 g",
  "huevos x2"); units are metric (ml as grams), the food's serving, or a household measure
  matched against the food's own portions — a bare count is its pieces, else its servings, and a
  measure it has no size for falls back to its serving with a note. Foods come through the
  search and the portions through `MealTextCatalog` (`useMealTextCatalog`: `searchFoods` over
  the lifter's foods and the catalogue, answers kept per query), NEVER the data file, so a
  better catalogue reads better unchanged — the catalogue's household portions plug in there
  (`measureOf` reads a portion's words). Ranking over the search's own: the phrase named in
  order, then the name that IS the words ("Egg, whole" for "eggs"), a dish last unless a join
  was said, then as eaten (a cooked twin over its raw one unless "crudo"/"raw"/"dry" was said);
  plurals are stemmed, and a word matches a name's WHOLE word or its plural, never the start of a
  longer one ("agua" is not "Aguacate", "té" not "Tempeh"). Nothing is guessed silently: words
  that find no food are `unmatched` ("Not found", "Search for it"), a match on part of the words
  (the food's end of the phrase: first in Spanish, last in English), a top match whose name (in
  either language) holds no word said whole ("sal" finding "Salsa", `holdsWords`) or a guessed
  amount carries a note in words. A draft's row
  picks another food (`FoodMatchSheet`: its match and alternatives first, a search on its words)
  or changes its amount in `FoodDetailSheet` ("Use this amount", `confirmLabel`). "Add N foods"
  (the header's ✓, named so) is a `create` form (one write per press) and writes the matched
  drafts in ONE transaction (`addMealEntries`), snapshots like any entry; what was not found is
  left out, and the sheet says so under the drafts.

## Online food search

- **Opt-in, recommended, never needed** (owner's call, 2026-12-10; the gate is
  `src/features/AGENTS.md`, "Online features"). Off and undecided, a search on the Search tab ends
  in an invite to the consent sheet; off by choice, nothing; on, an ONLINE section AFTER the
  offline results (`FoodPicker`'s `online` slot, filled by `FoodLogger` with
  `OnlineFoodResults`; the offline list, its order and its tiles are untouched). On the Online
  source filter the results stand ALONE (`alone`, 2026-12-21), so every state speaks: undecided,
  the same invite; off by choice, that it is off and "Turn it on" (the consent sheet, which holds
  the switch); under three letters, how many it needs; offline, that nothing can be searched online
  and that All still searches the phone. Three letters at
  least, and the online search waits 500 ms of stillness on top of the list's 150 ms
  (`useOnlineFoodSearch`); a newer query aborts the older one's requests, each source answers on
  its own (a spinner, its results, "Nothing found", or a quiet "Can't search … right now"), and
  the answers are kept per query for the app's run (`search-cache.ts`: ten minutes, a failure 30
  s). Offline, the section says so and asks nothing. Every EXPECTED failure there is an answer —
  `OnlineUnavailable` (any Open Food Facts refusal, the proxy's contracted 400, 404, 429, 502,
  503, a timeout, a spent budget, a 429's cooldown), a network failure, an abort — never a
  `captureError` (`isQuietFailure`). Any OTHER status from metri's own proxy (a plain 500, a
  401…) is a surprise on our side: `UnexpectedStatus`, not quiet, so it is reported (root,
  "Telemetry is for surprises only"; `client.test.ts`).
- **Two sources, each credited under its results.** Open Food Facts' search
  (`search.openfoodfacts.org`, `online/off.ts`), asked STRAIGHT FROM THE PHONE with no key and no
  account: the search words (lower case, Lucene's operators stripped, so they stay words) and a
  User-Agent naming the app and the site, no person (`OFF_USER_AGENT`); their API allows 10
  searches a minute per IP, so the phone keeps under it itself (`rate-gate.ts`). A product is
  kept only with a barcode, a name (the app's language first) and a label metri can log —
  energy (kcal, else kJ ÷ 4.184) and all three macros stated, in range, and the macros not
  claiming far more energy than the label (`per100Of`); a serving over 1 kg is the package, not a
  serving. Credited by `OffCredit`. **USDA FoodData Central** — generic foods (Foundation, SR
  Legacy, FNDDS) and US brands — only through metrifitness.com (owner's decision, 2026-12-21:
  it REPLACED FatSecret, whose IP allowlist needs a fixed IP): `GET /api/foods/search?q=` (first
  page) and `GET /api/foods/<fdcId>`, the web repo's `lib/foods/AGENTS.md`. The shapes are the
  web's `lib/foods/normalize.ts` (`FoodSummary`, `FoodDetail`) plus `source: "usda"` and
  `dataType`; `online/usda.ts` reads them and keeps only what says `source: "usda"` with an
  `fdcId` of digits, so a proxy still answering with FatSecret's hits is never saved as USDA's.
  The fixtures here (`online/fixtures/app-*.json`) are BYTE-FOR-BYTE copies of the web's
  `lib/foods/fixtures/app-*.json`, same names (owner's decision, 2026-12-21), which the web's
  `app-fixtures.test.ts` holds equal to its normaliser's output: Branded hits (`app-search`),
  Foundation / SR Legacy / FNDDS hits (`app-search-generic`), a food with its portion
  (`app-food`, SR Legacy, "1 container (7 oz)" at 200 g), `app-food-branded`,
  `app-food-foundation` (fiber null) and the 404 body (`app-not-found`). Refresh them by a plain
  copy, never by hand. A hit's `kcal` is always a number, but its `proteinG`, `carbsG` or `fatG`
  may be NULL where USDA leaves one out: `OnlineFood.macros` keeps it null and `OnlineFoodRow`
  writes it "—" ("P 13 · C — · F 0"), spoken "unknown" — never a 0. A food's `per100` macros are
  always numbers: the proxy answers 404 for a food missing its energy or a macro, which is
  `fetchUsdaFood`'s null and the "no weight" refusal. No 401: the routes are public
  (CDN-cached), the phone sends the words or the food id and an `Accept`, NO session, no cookie
  (`credentials: 'omit'`) and no account data. The proxy allows 100 requests an hour per IP; its 429 shuts it on the phone for
  its `Retry-After` (`createCooldown`, `retryAfterMs` in `rate-gate.ts`: seconds or a date, a
  minute when unreadable, ten minutes at most). For EVERY lifter, with or without an account
  (owner's decision, 2026-12-21: the root's one exception to "local users never reach metri's
  server", "What this is"): the search reads no account, gates on none and offers none. Only a
  USDA hit is read through the proxy on a pick (`pickedDetail`): another source's id never goes
  to metrifitness.com. Credited "Food
  data: USDA FoodData Central" / "Datos de alimentos: USDA FoodData Central" linking to
  fdc.nal.usda.gov (`UsdaCredit`, through `openExternal`). The privacy policy's online features
  (`legal/content.ts`) carry metrifitness.com's "Online features in the app (optional)"
  paragraphs 2 and 3 WORD FOR WORD, then that credit as the section's link (the first paragraph
  stays the app's own, naming Settings); the consent sheet (`online/features.ts`) claims nothing
  the policy does not. PROVISIONAL: the owner has not reviewed
  this legal copy yet.
- **FatSecret is no longer searched, but its foods stay** (`food_sources.source` is stored text:
  add, never rename). A food saved from it before 2026-12-21 keeps its `fatsecret` link, so the
  same food is still found by it, and its detail still credits "Powered by fatsecret Platform
  API" (`FatSecretCredit`, untranslated: FatSecret's terms; `OnlineSourceCredit.test.tsx`). A
  source is part of the link, so a USDA `fdcId` equal to an old FatSecret `food_id` never finds
  the FatSecret food.
- **A picked online food becomes one of the lifter's OWN foods** (`saveOnlineFood`,
  `online-foods.repo.ts`), so it is found, logged, exported and starred offline from then on and
  every own-food reader knows it unchanged: per 100 g (an Open Food Facts hit carries it; a
  USDA hit's is read on the pick, `pickedDetail` → `fetchUsdaFood`, and a food the proxy answers 404 for — none,
  or one missing its energy or a macro — is refused in words, never guessed), its serving (else 100 g), the brand after the name
  unless the name says it ("Big Mac (McDonald's)"). The pick then opens its detail at that
  serving, with a toast that it is saved and works offline (the list behind the detail cannot
  show it). No duplicates, found in order: its link (`food_sources`), then for a package the own
  food carrying its barcode (`food_barcodes`, a scan's), then an own food of the same name and
  label (a link lost to an import); whichever is found is linked, and a package's barcode is
  linked too, so the scanner finds the saved food. One transaction.
- **`food_sources`** is LOCAL ONLY (never in `SYNC_TABLES`, in no export: it only says where a
  food came from): one row per (user, source, the source's id), pointing at the own food; the
  detail credits that source (`foodSourceQuery`), and the rows go with their food
  (`deleteCustomFood`, no tombstone). A link left at a food that is gone is read as no link and
  repointed by the next pick.

## Reading a label

- **"Scan the label" fills the New food form from a photo of the nutrition table** (`LabelScan`
  on `/food/new` while creating; owner's call 2026-12-02: free and offline). The camera opens
  inline (the program QR scan's pattern, `CapturePermission` for access) or a gallery photo is
  picked (`pickFromLibrary`); `label-ocr.ts` reads it with `expo-mlkit-ocr` — ML Kit's Latin
  model BUNDLED in the APK (~18 MB over the two ABIs, measured on a release build), so it reads
  offline from the first scan and on a phone without Play services; iOS runs Apple's Vision
  (`iosEngine: "vision"`) — and DELETES the photo right after, read or not, and only ever a file
  in metri's cache (a picked photo's original stays in the gallery). The legal page and the
  permission strings say so. `label-parse.ts` is pure: it joins the recognizer's lines into rows
  by height (de-tilted), reads NOM-051 ("Contenido energético", "por 100 g", "por porción") and
  US Nutrition Facts, prefers the per-100 column and otherwise scales the per-serving one by the
  serving's grams, and NEVER fills what the photo does not show or cannot place (one number
  under two headings, "<1 g", a value no label prints). It returns saturated fat, sugars and
  sodium too, which the form has no field for yet. Read values fill the form with a "From the
  label" `SourceTag` (`@/components/ui`) per field until it is edited, and the card says what was
  read, what was not, and a per-serving or per-ml basis — and, when no column heading was read and
  nothing else told the basis (a lone column, its heading cut off), that the numbers were TAKEN as
  per 100 g, to check (`basisAssumed`). One heading read over two columns takes the number under
  it by position, never the first in the row; nothing saves until Save. R8 breakage would only show
  in a release build: smoke-test a scan (camera and gallery) on an EAS preview APK after a bump.

## Scanning a barcode

- **A package's barcode is looked up OFFLINE** (owner's call, 2026-12-02: free and offline
  approved; nothing is fetched, so no opt-in and no amendment to the network rule). "Scan barcode"
  leaves the add sheet for `/food/scan` with the sheet's meal and day: a camera reading
  `ean13`/`ean8`/`upc_a`/`upc_e` only (ML Kit, already in the APK: a JS-only change). The first
  code read decides (a haptic, then the camera stops); a QR or a code whose check digit fails is
  ignored. Codes are CANONICAL everywhere (`barcode.ts`: EAN-13, a UPC-A with its leading 0, a
  UPC-E as the UPC-A it stands for, an EAN-8 as itself), and eight digits are tried both as an
  EAN-8 and as a UPC-E (`lookupCodes`). The lookup ORDER (`scanResult`): the lifter's own food
  carrying the code (`food_barcodes`), then the bundled extract's product, then its partial label,
  then nothing. Found opens `FoodDetailSheet` at the package's serving (else 100 g) and logs to that
  meal and day; a partial label or a miss offers "Create it from the package", which opens
  `/food/new` with `from=off:<code>` (what is known filled in) or `code=`, and the food saved
  there carries the code, so on the way back the scanner finds it (its own-food read is live).
- **The extract** (`packaged.data.ts`, GENERATED by `scripts/build-off-mx.ts` from Open Food
  Facts' CSV export — never hand-edit; the rules are `scripts/off/normalise.ts`, tested) is one
  text row per product sorted by code, read by a binary search (`packaged.ts`); the data module
  exports a FUNCTION so the ~1.2 MB array is built on the first scan, not at launch (Metro loads
  every import eagerly). Values are per 100 g (100 ml for a drink, `perMl`, said in the detail:
  metri counts a millilitre as a gram); an unknown stays unknown (a fiber the package does not
  state reads "—"). A product logs as `foodId` `off:<code>`, a snapshot like every entry; the
  detail, History and the importers resolve that id through the extract, and a code it no longer
  lists reads as the entry's own snapshot. A packaged food shows its brand above its name, is
  edited only as a copy (`/food/new?from=off:<code>`, which keeps the code), and is credited
  (`OffCredit`: "Product data: Open Food Facts contributors (ODbL)"). Licence: ODbL, the extract
  public in this repository (`ATTRIBUTION.md`). Sugars, saturated fat and sodium are in the rows
  but on no label yet.
- **`food_barcodes`** is LOCAL ONLY (never in `SYNC_TABLES`: a code on the synced `custom_foods`
  waits for the web side while sync is paused): one row per (user, code), the newest food made from
  a package winning (`linkBarcode`), several codes per food allowed, the rows deleted with their
  food (`deleteCustomFood`, no tombstone). The food export and the full backup carry it
  (`EXPORT_VERSION` 10); an import keeps a code only on one of the file's own foods, and a code the
  lifter already finds a food by keeps that food.

## The food import

- **The food history comes in as a file other tools write** (`food-csv.ts` and `food-import.ts`,
  pure — the one reading any future assistant reuses; `food-data.repo.ts` writes; `useFoodImport`
  shows the review every import shows, as `useJsonImport` does for the JSON cards
  (`src/features/plan/AGENTS.md`, "The review before an import"), its plan built by the pure
  `foodReviewPlan` in `food-import-copy.ts`; `FoodDataCard` only lays out the actions, in its
  row's sheet, and hosts the review and the overlay beside the row: an action runs once the sheet
  is gone). Four
  shapes: the CSV, a plain JSON list with the CSV's keys (what an assistant writes), the foods
  and recipes file (below, "The diary's shortcuts"), and any metri export, of which only the food
  scope is read (`FOOD_TABLES`: `customFoods`, `foodBarcodes`, `foodLogs`, `waterLogs`, since
  v11 `foodFavorites`, `savedMeals` + `savedMealItems`, `recipes` + `recipeItems`, and since v12
  `dayMarks`). The CSV is one row per entry — `date` (YYYY-MM-DD), `meal`, `food`, `grams`
  (optional), `kcal`, `protein_g`, `carbs_g`, `fat_g`, `fiber_g` (optional; any missing macro is
  0, like a quick add), `water_ml` (2026-12-01: a drink is a row with the date and `water_ml`
  alone — a `food` of water and no energy read the same — written after its day's food; a row
  that fills both a food's energy and `water_ml` is unreadable, never guessed; a file of the
  date and `water_ml` alone imports) — READ forgivingly (English or Spanish headers and meal words, `,` or `;`, decimal commas, RFC
  4180 quotes, a BOM; lookups are Maps, so a cell reading `constructor` finds nothing) and WRITTEN
  strictly (comma, CRLF, the English header, dot decimals, a BOM so spreadsheets read accents).
  Every row is untrusted: a real day no later than a copy may land (`copyBounds`, a month ahead:
  one's own planned days come back from their export), a known meal, a name of at most 120
  characters, finite numbers under `LIMIT`; a bad row is named by its spreadsheet row number
  (blank lines count, a quoted line break does not) and never sinks the rest. The review — the
  new entries with their days and span, the water with its total, the lifter's own foods,
  recipes, saved meals and stars by name, the day marks with their span, what is already logged
  or already theirs, the
  unreadable rows as spans — comes before any write (owner's call, 2026-12-10: it replaced the
  confirm dialog, and the success toast went: the write is spoken), and a new own food is news by
  itself: a file whose entries are all logged already, or that holds only foods, still imports
  them (it used to answer "Nothing new" over "Your own foods added: 1", or refuse the file as
  having no entries). The write is ONE transaction, planned again inside it, behind the overlay,
  on the review's Import. An entry is a
  snapshot like a quick add (`food_id` NULL; an export's link to a catalogue food or to one of the
  file's own foods survives), with a fresh id, the importer as owner, `updatedAt` now and
  `createdAt` on its own day in file order. Duplicates (same user, date, meal, folded name, grams,
  kcal) are COUNTED, never collapsed: an entry is skipped while the diary holds as many copies as
  the file does, so a re-import adds nothing and two eggs logged one by one survive an export
  round trip (collapsing lost one). Since the diary joins the same food in a meal (2026-12-10), an
  entry with no exact copy left is also skipped while that day's meal still holds as much of the
  food by name — grams and kcal, what the exact copies left (`countedEntries`) — so an export
  taken while two eggs were two rows meets one "2 eggs" row and adds nothing, and a meal holding
  less takes the rest. An import writes its rows as they are, never joined: the diary reads them
  as one (`groupEntries`). The file's own foods reuse an identical one. Water is counted
  the same way by (date, ml). Every AI prompt (`plan/import-prompt.ts`,
  `nutrition/food-prompt.ts`, `nutrition/foods-prompt.ts`) ends on an example a test imports, so
  a prompt can never drift from its importer. Training imports JSON only.

## The diary's shortcuts

FatSecret's everyday shortcuts, several of them Premium there, free and offline here (owner's
brief, 2026-12-02). Their tables are NEW and LOCAL ONLY for now (`food_favorites`,
`saved_meals` + `saved_meal_items`, `recipes` + `recipe_items`, none in `SYNC_TABLES`, so no
delete of theirs records a tombstone — `src/features/sync/AGENTS.md`); every row carries its
`user_id`, children too, so the export, the backup and a later sync read them by owner.

- **Copy** an entry (its detail), a meal (its ⋯, or a long press on its name) or a whole day
  ("Copy this day to other days", under the meals) to any days picked on a month grid
  (`CopyDaysSheet`, `copy-days.ts`: a year back to a month ahead, the day after the source picked
  to start with when it is in that span, the source day never a target; a pick is a filled disc,
  the source a ring). Copying AHEAD is planning (owner's call, 2026-12-02), and the rest of the tab
  agrees: the day stepper walks as far ahead as a copy lands (a day ahead titled by its date,
  Today the reset), the reports and the streak read a day after today as planned, not eaten, and
  the food import reads those days back.
  Each lands in its own meal as a NEW entry (`copyEntries`: fresh id, stamped now, its snapshot
  as it was, the source's order kept) — or grows the entry that meal holds of the same food in
  the same unit (2026-12-10) — in one transaction; the copies land out of sight, so a
  toast says where (`useCopyToDays`). An empty meal whose day before had that meal offers it in
  one tap ("Same as yesterday", or "Same as <date>" on a past day), spoken, since it lands right
  there.
- **Favorites**: the star in a food's detail (a catalogue slug or an own food's id, one per user
  and food); the starred foods lead History. Deleting an own food takes its star with it
  (`deleteCustomFood`); a star on a food that is gone anyway shows nothing.
- **Saved meals**: a logged meal's ⋯ → Save as a meal (its name to start with, every food at
  its logged amount, snapshotted like a `food_logs` row so a quick add and a deleted own food
  survive). My foods → Meals lists them; the + logs every food as its own entry (as a meal idea
  does, a food the meal already holds in the same unit growing it) and the row opens
  `/food/saved/[id]` — name, amounts, foods dropped or added (`FoodLinesCard`, `FoodSearchSheet`,
  `food-lines.ts`, pure), all buffered until Save, and "Add to <meal>" logging what it shows,
  once per press (`useOnePress`). Each food's amount is counted in its own unit (owner's call,
  2026-12-10: editable meals and recipes, with proportions): grams, its serving or one of its
  household portions, picked per line (`unit_g`, `useFoodUnits`); the grams come from the food's
  own weights (`gramsFor`), never a guess, a switch keeps them EXACTLY (`withUnit`, as the
  detail does), and an amount rescales from the line's own snapshot, so the totals follow every
  keystroke. "Portions to add" (opened to log) scales EVERY food in proportion (`scaleLines`:
  1.5 is half again of each, each in its unit; a quick add's numbers by the same factor) and the
  totals show what lands. Every write to a saved meal or a recipe checks its owner (`updateSavedMeal`,
  `deleteSavedMeal`, `writeRecipe`): another lifter's id, or a food of theirs, is never touched.
- **Recipes** (`/food/recipe/[id]`, `new` for one): a name, the servings the pot makes, its
  cooked weight when weighed, and its ingredients at raw weights from the catalogue and the
  lifter's own foods. A recipe is LOGGED THROUGH ONE OF THE LIFTER'S OWN FOODS (`recipes.foodId`),
  which every save rewrites from the ingredients in the same transaction (`recipe.ts`, pure:
  per 100 g of the dish to 0.01, a serving's grams the dish's weight over the servings — cooked
  when weighed, else the raw sum, which moves the grams and never the calories). The choice
  (2026-12-02): search, History, favorites, the food detail's servings/grams and the import's
  food links then work on a recipe unchanged, and "log N servings" is the detail's Servings
  unit. Its ingredients take the saved meal's lines (each in its unit), and "Make more or less"
  (`scaleDrafts`) rewrites every ingredient, the servings and the cooked weight by the factor
  from the servings it makes to the servings asked for — into the draft, kept by Save. The food
  shows under Recipes, not Foods; its detail says "My recipe" and edits the
  recipe, never the plain food form; deleting the recipe deletes its food (a synced row:
  tombstoned) and that food's star, and every entry keeps its snapshot.
- **The habit line** (`FoodStreak`, under the day's totals): this week Monday first, a filled dot
  on each day food was logged or fasted (a day marked unknown is no dot, `countedFoodDays`), a ring on the rest, today's letter underlined, the days to come
  dashed, and "Logged food N days in a row" (`streak.ts`: a streak runs on through today until
  the day is over; a day copied ahead never counts). Never red, never "missed".
- **The foods and recipes file** (`FOODS_FILE_VERSION` 1, read by the same import):
  `{ "metri": "foods", "version": 1, "foods": [...], "recipes": [...] }` — a food per 100 g as a
  label prints it (`kcal_100g`, `protein_100g`, `carbs_100g`, `fat_100g`, `fiber_100g`,
  `serving_g`), a recipe its `name`, whole `servings`, optional `cooked_g` and `ingredients`, each
  a `food`, its `grams` and the totals of that amount (the CSV's keys). Foods are numbered first,
  then recipes; one unweighed or unreadable ingredient refuses its recipe; a newer `version` is
  "update metri". The second "with AI" card (`foods-prompt.ts`) has an assistant write it from a
  recipe or a list of products. On import (and from a v11 export) a recipe or saved meal the
  lifter already holds with the same name and foods is reused (`recipeKey`, `mealKey`), a
  recipe's food is written by the recipe under the id the plan gave it (entries and stars linking
  to it land on it), and a star already given is kept.

## Meal ideas and day plans

- **Meal ideas and day plans** (`meals.ts`, `plans.ts`) are CONTENT, not tables: read-only presets
  in code, bilingual copy beside the data (never the i18n dictionaries), ids a contract. Logging a
  meal expands it into its INGREDIENT rows so the lifter can drop or change one part. They are
  examples and the copy must keep saying so — the amounts come from the source recipes. **A day
  plan is FITTED to a running phase** (owner's call, 2026-12-02: calories differ from one lifter
  to the next): `fitPlan` multiplies every amount by the ONE factor that takes the plan's day to
  the phase's `targetKcal` and rounds it to kitchen steps (`kitchenGrams`: 1 g under 10 g, 5 g
  under 50 g, 10 g past it, never to nothing), so the plan keeps its proportions and its macros
  are READ against the phase's (`targetGaps`, signed, never coloured), not forced to them. The
  rounding moves the day a little, so the day's own total is the key number (in the accent) and
  the copy names the target it was fitted to ("Adjusted to your 2,350 kcal"), never claims to be
  it; what is shown is what gets logged — the day's meals in ONE transaction (`addMealsEntries`),
  and "Log this day" and a meal's "Log meal" once per press (`useOnePress`: a double tap wrote
  twice) — and a meal opened from a fitted plan (`plan` param) takes the same factor. Without a phase a plan is the example as written and says so, with the
  way into a phase. A meal idea on its own is never fitted: it has no day to fit. The knowledge
  base's food pages are GENERATED from the catalogue
  (`food-docs.ts`, one per `FoodCategory`, in the nutrition section after the web's guides) and
  their rows link to `/food/<id>`, which
  `openContentLink` routes into the app; adding a category needs an i18n key, a title/lead entry
  there, and nothing else.
