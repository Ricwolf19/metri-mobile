# "How metri works" — the in-app user guides (plan, 2026-12-21)

The owner asked for guides that explain how each module works (training, nutrition, the reports),
where to use each thing and what is ideal, with examples drawn by the app's own components, and
for an inventory of the features and screens. This was the plan; phases 1 and 2 and the guides
10–12 are built (2026-12-21: the twelve guides, the nine demos, `HowItWorksCard`, every manual's
`DocLink`, the empty-state links, `GUIDE_TERMS`), and the rules now live in
`src/features/docs/AGENTS.md` and `src/features/AGENTS.md` ("Section manuals"). §1 is the
inventory as it stood before; phase 3's presentational splits and `app-guide` trim are not done.

## 1. Inventory

**61 user-facing screens** (63 route files under `src/app`, less `index` — the account gate that
only redirects — and `dev/seed`).

| Module            | Screens | Routes                                                                                                                                                                                                                                      |
| ----------------- | ------: | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Account           |       5 | sign-in, sign-up, forgot-password, local-setup, onboarding                                                                                                                                                                                  |
| Tabs              |       4 | Home, Train, Metrics, Nutrition                                                                                                                                                                                                             |
| Training          |      22 | workout, start, summary, warmup, warmups, programs, program, program/share, scan, exercises, exercise, history, injuries, injury, injury/new, injury/adapt, edit/new, edit/program, edit/routine, edit/day, edit/slot, edit/exercise-picker |
| Food              |       9 | add, scan, new, [id], ideas, plan, meal, recipe, saved                                                                                                                                                                                      |
| Body              |       3 | checkin, goal, calendar                                                                                                                                                                                                                     |
| Progress photos   |       7 | progress, [id], capture, checkin, compare, share, import                                                                                                                                                                                    |
| Metrics & reports |       2 | timeline, highlights                                                                                                                                                                                                                        |
| Knowledge         |       4 | explore, docs/[id], faq, calculators/[id] (18 calculators)                                                                                                                                                                                  |
| Settings & system |       5 | profile, plan, notifications, legal, beta                                                                                                                                                                                                   |

Sheets that work as screens: the load sheet (plates, stack, dumbbells), effort, rest adjust, swap
and its scope, add exercise, split preview, day detail, muscle detail; the food search, food
detail, quick add, typed meal, copy days, water amount; each module's data sheet
(export / import / fill with AI) and the import review; the spotlight, the topic browser, the
manuals ("?").

**Features by module**

- **Training**: programs (ready-made, at home, your own), enrolment and the training days,
  continuing an ended program, the live session (set rows, load and plates, effort RIR/RPE, rest
  timer, suggested loads, the effort check), the free session, progression, records, swaps and
  variants, warm-ups, injuries and training around them, adherence and the calendar, history,
  sharing a program by QR.
- **Nutrition**: the diary and meals, the food search (catalogue · mine · online), barcode and
  label scan, your own foods, recipes, saved meals, favourites, meal ideas and day plans, water,
  days marked unknown or fasted, copy days, targets from the phase, the weekly reports, the
  CSV/JSON import with its AI prompt.
- **Body**: weigh-ins and the weekly average, the tape check-in (eight sites, right side), Navy
  body fat, the goal and phase, planning a cut.
- **Photos**: capture with the pose guide or the last photo, check-ins by pose, replacing a pose,
  compare, share, gallery import, media export, the privacy lock.
- **Metrics & reports**: the calendar, the timeline, the body map, the week's sets per muscle,
  exercise trends, the effort check, the body section, activity and sleep (Health Connect), the
  monthly and yearly highlights, the full timeline export.
- **Data**: each module's export / import / AI fill, the full backup on /plan, the import review.
- **Everywhere**: the spotlight, the inbox, notifications, the widget and app-icon shortcuts, the
  phone-calendar mirror, Near you, the online features.

**Help that exists today**

- "?" manuals (10): Train — program, calendar; Nutrition — today, phase, reports; Metrics — body
  map, week's sets, trends, body, health. None on Home, the live session, food logging, photos,
  the body check-in, highlights or settings.
- Guides: `app-guide` (one page over every tab), `metri-app`, `body-and-nutrition`, `app-faq`,
  `records-and-suggestions`, `training-at-home`, `how-a-program-works`, `app-conventions`
  (app-only). No guide walks through the session, the logger, scan, recipes, photos, the free
  session, injuries, the highlights or the data sheets step by step.

## 2. Where the guides live and how they are reached

- **A "How metri works" group** in getting-started (web `order` 10–21, after `app-faq`): no new
  `DOC_CATEGORIES` entry, so the web's eight sections stay. In Guides & tools it gets its own card
  under the quick answers (`HowItWorksCard`, built like `QuickAnswersCard`, with read marks).
  `app-guide` stays as the overview and links each tab's paragraph to its guide.
- **From every "?" manual**: each `Manual.docId` points at the matching guide with a `#section`;
  add the missing manuals (session, logger, check-in, photos, Home, highlights), each with a
  `docId`.
- **From the spotlight**: it already searches the guides; the app's own words ("log a set",
  "scan", "recipe", "free session", "injury") ride in `GUIDE_TERMS` (`spotlight/guide-terms.ts`;
  the guides' tags are the web's and never edited here) and an action "How metri works".
- **From empty states**: no program, an empty diary, no photos, no check-ins — each gets a
  secondary "How it works" link (`HowItWorksLink`, a `DocLink` `'<id>#<section>'`), held by
  `app-links.test.ts`.

**The guides (12)**

| id                        | Title                                                                                      | Covers                                                      |
| ------------------------- | ------------------------------------------------------------------------------------------ | ----------------------------------------------------------- |
| `how-training-programs`   | Programs and your week                                                                     | Train tab, programs, program page, start, editors, QR, scan |
| `how-the-session`         | The session — start or resume, log a set, rest, notes, finish, the summary, fix a past one | workout, session bar, rest timer, summary                   |
| `how-sets-load-effort`    | Sets, load and effort — plates, stacks and dumbbells, RIR vs RPE, the effort check         | set row, load sheet, effort                                 |
| `how-progression`         | Suggestions, records and trends                                                            | set suggestion, exercise page, records                      |
| `how-free-session`        | Training off-plan — the free session, injuries, continuing a program                       | free session, injuries, continue                            |
| `how-swaps-warmups`       | Swaps, variants and warm-ups                                                               | swap sheet, warm-ups                                        |
| `how-food-diary`          | The food diary — meals, the ring, targets, unknown and fasted days, copying days           | Nutrition tab                                               |
| `how-logging-food`        | Finding and logging food — search by source, barcode, label, quick add, typed meals        | food/add, scan, new                                         |
| `how-recipes-meals-water` | Recipes, saved meals, ideas and water                                                      | recipe, saved, ideas, plan, water                           |
| `how-body-photos`         | Body log and photos — the check-in, tape sites, the goal, the pose guide, compare          | body/_, progress/_                                          |
| `how-metrics-reports`     | Metrics, reports and highlights — reading a week, a month and a year                       | Metrics tab, timeline, highlights, nutrition reports        |
| `how-your-data`           | Your data and settings — export, import, the review, the backup, AI fill, moving phones    | data sheets, /plan, profile, notifications, lock            |

## 3. Live examples drawn by the real components

- **Authoring**: the guides are written on metrifitness.com (`metri-web`) like every other manual,
  with a line-level `<AppDemo id="set-row" />`. On the web it draws a static figure or nothing.
  `scripts/sync-docs/convert.ts` turns it into a fenced `metri-demo` block (the id, then optional
  `key=value` lines) and fails the run on an id missing from `DEMO_IDS`.
- **Rendering**: `markdown-blocks.ts` gains a `{ kind: 'demo'; id; params }` block, lifted like
  tables; `DocMarkdown` maps it to `<DocDemo>`. An unknown id renders nothing, so an older app
  never shows a broken fence.
- **The registry** (`src/features/docs/demos/`): `registry.ts` maps an id to a lazy component;
  `DemoFrame` is a card labelled "Try it — nothing is saved" with a reset; each demo keeps local
  state over static fixtures in the lifter's units and locale.
- **Sandbox rule, enforced by a test**: a demo imports only props-driven components and pure
  functions (the suggestion, plate maths, progression, the reports, the effort check) — never a
  `*.repo.ts`, `useLiveQuery`, the auth context, the router, files or the network.
  `demos/sandbox.test.ts` walks each demo's imports and fails on any of those.
- **First demos**: `set-row` (log weight × reps), `effort` (RIR vs RPE), `suggestion` (why the next
  load goes up, holds or drops), `plates` (plate maths per side), `effort-check` (the underestimated
  case), `rest` (extend and skip on a fake clock), `kcal-macros` (the day against targets),
  `body-map` (a sample week's sets per muscle), `trend` (records and the estimated max).
- **Tests**: the fence parsing and `DEMO_IDS` parity in both languages (vitest), each demo renders,
  answers a press and resets (Jest), the sandbox test.

## 4. Phases

1. **The mechanism and one guide** (≈ 3–4 days): the demo block, `DocDemo`, the registry,
   `DemoFrame`, `set-row` / `effort` / `suggestion`, the sandbox test, `convert.ts`; on the web
   `AppDemo` and `how-the-session` (en + es); a session "?" manual pointing at it.
2. **Training and nutrition** (≈ 5–7 days): guides 1–9, demos `plates`, `effort-check`, `rest`,
   `kcal-macros`, `body-map`, `trend`; `HowItWorksCard`; manuals for the logger, Home, the
   check-in and highlights; empty-state links; spotlight tags.
3. **The rest** (≈ 4–5 days): guides 10–12; presentational splits so the week strip, water quick
   add and meal block can be demoed; a "Show me" chip on manuals jumping to `#section`; `app-guide`
   trimmed to an index.

**Risks**: prose going stale as the UI changes (demos render the real components, so they follow;
`DEMO_IDS` and typed fixtures break the build when props change; add a rule to
`src/features/docs/AGENTS.md`: change a flow, change its guide on the web, then sync); Spanish
parity (the web keeps en + es, `docs.test.ts` already holds the id sequences); bundle size (the
demos reuse components already bundled — a few KB of wrappers and fixtures).

**The owner's call before phase 1** (settled: on metrifitness.com, generated like every other
guide): author the guides on metrifitness.com (one source, the web shows them too — the current
rule) or in `content/app-only.ts` (app-only control, hand-written in both languages, `order` 100+).
