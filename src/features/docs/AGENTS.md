# The knowledge base and its markdown (`src/features/docs/`)

Read with the root `AGENTS.md`. This file also covers `/explore` ("Guides & tools",
`src/features/explore/`) and the knowledge check on metrifitness.com.

## Markdown

- **Docs markdown** (docs, legal, release notes) is `DocMarkdown` (`features/docs/`), the only
  module importing `react-native-enriched-markdown` (owner's call, 2026-12-01: it replaced the
  unmaintained `react-native-markdown-display`; native text, New Architecture only). Its styles
  (`markdownStyles.ts`, ONE module constant from the tokens) set every key that carries a colour,
  the unreachable ones too (tables, task lists, math, spoilers) — the library's defaults are
  light-theme hex (a white table, a #F9FAFB quote) that leak through a key left out. It draws the
  commonmark flavour with `latexMath` off (a `$` opened a formula) and strikethrough off (the
  docs' "~10%"), so a soft break reads as a space; quotes are curled before it draws
  (`smartQuotes`, `markdown-blocks.ts`: md4c has no typographer). **Tables never reach it**:
  `markdownBlocks` pulls every top-level pipe table out for `MarkdownTable`'s cards (a grid up to
  four columns, a card per row past that, cells that wrap) — its native GFM table sizes each column
  to its text (60–300 dp) and scrolls sideways, so nearly every table here ran off a phone card.
  A link, in prose or a cell, goes to the screen's `onLinkPress`, else to `openContentLink`; the
  renderer opens nothing itself. Text is not selectable (the native menu adds English-only items),
  body copy follows the OS font size, and what a screen reader says around lists, quotes and
  tables, and the iOS rotor's names, comes from the dictionaries (`markdown.*`; `{n}` and
  `{content}` are the renderer's): a label left out is spoken in the library's English. Formula blocks are one short line
  per formula, no column alignment.
- Markdown renders through `DocMarkdown` (native text, tables as cards, its styles and flags module constants so nothing
  re-sends — "Docs markdown"), and a long body mounts a `##` section a frame (`docSections`). `searchDocs` folds each
  locale's docs once (`WeakMap` on the array), so pass the module array, never a copy.
- **A guide's body shows in ONE piece** (owner's call, 2026-12-03: "there's a moment where we
  watch all the text being rendered", and the pager and icons moved as it grew). Measured: the
  JS side is nothing (sections, outline and tables of the longest guide, 17 KB, in under 2 ms;
  no guide has an image); the wait is the push (`Deferred`, 350 ms or the 450 ms fallback), a
  frame per section (up to 18), and the renderer itself — each block lays out from a measure,
  then DRAWS a beat later (Android parses and builds its spans on a background thread per view
  and posts them; iOS keeps the text view hidden until its string is in) and lays out again
  where the drawn height differs. So `DocBody` mounts the sections, a frame apart after the
  push, into a layer that lays out out of the flow at opacity 0 (hidden from touch and screen
  readers) while a skeleton of the page holds the place (paragraph lines on the body's 23 dp
  rhythm, a `##`, a card); once every section has laid out and none has moved for `SETTLE_MS`
  (150, `reveal.ts`, vitest), or `REVEAL_CAP_MS` (1.5 s) after mount whatever is left — never a
  skeleton that stays — the layer takes the flow in the commit the skeleton leaves, and a cover
  in the fill under it (`useFill`) fades 1 → 0 over 200 ms (a `Keyframe` entering: at rest it is
  clear, so a fade that never runs still shows the body; none under reduced motion). What ends
  the body (`footer`: the pager) rides in the layer. The title, description, tags and "On this
  page" paint with the push. A piece's frame is reported from the body's top and the body's own
  layout only once shown (`onShownLayout`), so a `#section` jump and the read mark wait for it.
  The legal page shows its sections through the same `DocBody`, in one piece; the
  quick answers (`/faq`, plain text) and Guides & tools (a FlashList) draw in one commit and
  need none.
- **Live examples in a guide** (`demos/`, docs/user-guides-plan.md §3; owner's request,
  2026-12-21). A web guide names one on a line of its own, `<AppDemo id="set-row" />`; the
  converter writes it as a fenced code block whose info string is `metri-demo` (the id, then each other attribute as a
  `key=value` line — none is read yet) and FAILS the run on an id outside `DEMO_IDS`
  (`demos/ids.ts`, the ONE list: the generator imports it, `markdownBlocks` lifts the fence as a
  `demo` block like a table, `registry.ts` is typed by it and `sandbox.test.ts` holds the registry
  to it). `DocMarkdown` draws the block as `DocDemo`: the demo inside `DemoFrame` (a card headed
  "Try it — nothing is saved", a header to a screen reader, and a named Reset that remounts the
  demo on its fixtures; a min height, so the guide's measured reveal settles), or NOTHING for an
  id this build lacks — a guide synced after an older app shipped never shows the fence. A demo
  stays in its `##` piece (`docSections`). The nine (`set-row`, `effort`, `suggestion`, `plates`,
  `effort-check`, `rest`, `kcal-macros`, `body-map`, `trend`) are the app's REAL components —
  `ActiveSetRow`/`LoggedRow`, `EffortChip` + `EffortSheet`, `SetSuggestionLine` over
  `suggestSet`, `BarbellLoadForm`, `liveEffortNote`'s copy, `RestTimer` (its own clock: no rest
  state, no notification), `DayTotalsCard`, `BodyMap` + `MapLegend`, `ExerciseTrendCard` over
  `buildExerciseSeries` — on local state and `demos/fixtures.ts` (kg AND lb samples, so a lb gym
  reads 225, dated from the mount; `fixtures.test.ts` holds each sample to what its words say:
  up, hold within a step, down, underestimated, a new record). **The sandbox rule, enforced**:
  `sandbox.test.ts` walks every registered demo's whole import graph and fails on a `*.repo.ts`,
  `db/` (type imports excepted), a live query, the auth context, sync, the online search, files
  in or out, sharing, `fetch`, the router's navigating names (`useRouter`, `Link`, params…; the
  shared primitives' `DarkTheme`, `useFocusEffect` and `useNavigation` only read), and on any
  write from the demo folder (`settings.set`, MMKV hooks). When a demo needs a component that
  reads the database or the router, split its view out (props in) and keep the wrapper feeding it. A
  demo is the app's behaviour on display, so **change a flow, change its guide on the web, then
  sync** (and its demo here if the flow's component changed).

## The knowledge base

- **The header's book** (root, "Screens"). The book opens the knowledge base, `/explore` ("Guides & tools", `explore.title`): a NESTED screen (`src/app/explore.tsx`,
  the URL every link, redirect and deep link already named), its search and its Guides / Tools
  split fixed under the bar and the list scrolling beneath, the quick answers (`/faq`, which the
  header's question mark used to open) its first card.
- **Knowledge base: ONE source, metrifitness.com's guides** (owner's call, 2026-12-01: the same
  guides, sections, titles, descriptions, tags and headings on both, so neither drifts). The web's
  MDX (`content/docs/{en,es}`) is GENERATED into `features/docs/content/{en,es}/<section>.ts`, one
  module per web section, by `bun scripts/sync-docs.ts` (`--source` or `METRI_DOCS_SOURCE`,
  default `../metri-web/content/docs`); commit its output, CI has no web repo, and never edit a
  generated module (its header says so) — fix the guide on the web and run it again. It also reads
  the web's glossary (`lib/glossary/data.ts`), citations (`lib/docs/sources.ts`, appended as the
  guide's last section), calculator routes and component labels. `scripts/sync-docs/convert.ts`
  (tested) turns every MDX component into plain markdown — `DocMarkdown` reads no JSX: `<Callout>`
  a labelled blockquote, `<AppCallout>` "In the app:" plus the web's feature sentence,
  `<NearbyLinks>` a `/nearby/<place>` link, `<Term>` a glossary link, `<MuscleBadge>` bold, web
  guide links `/docs/<id>`, web calculator links `/calculators/<id>` when the app has that
  calculator (`CALC_IDS`: all eighteen since the unit converter, 2026-12-21, so none is left a
  web link), "Metri" the app's "metri" — and
  fails the run on anything else (a lowercase tag too: JSX in MDX, and the app draws no HTML),
  and on a web guide whose id `app-only.ts` also writes (drop the hand-written copy first). The sections are the web's eight (`DOC_CATEGORIES`:
  getting-started, calculators, nutrition, training, recovery, supplements, progress, glossary);
  the app adds none. **The app's manual is the web's too** (owner's call, 2026-12-01: "the same
  info as web"): `metri-web`, `metri-app`, `app-guide`, `body-and-nutrition` and `app-faq` in
  getting-started, `records-and-suggestions` and `training-at-home` in training, so a change to
  what the app does is a change to those MDX guides on metrifitness.com, then a run; the screens'
  links to them (`faq.tsx`, the program screen, the summary) are held by `app-links.test.ts`.
  What only the app carries lives in `content/{en,es}/app-only.ts`, written by hand, each guide
  in a web section with an `order` after the web's (100+): today only `app-conventions` (the
  icons and signals, last in getting-started), its sync-line row following `SYNC_PAUSED` as the legal
  page's does. `docs.test.ts` pins getting-started's order, holds the manual to the app's four
  tabs and to saying sync is paused while `SYNC_PAUSED` is on (the web's guides say "paused for
  now", so flipping the switch fails it until they are rewritten and generated again). The
  converter lowercases every "Metri" but "Metri Home", so the guides' copy leaves the other
  preset names' brand out ("the Progression program", not "metri Progression"). The food pages
  sit in nutrition (200+); the old `app` and `cardio` sections are gone (the web files
  `cardio-and-neat` under training). The glossary is the web's terms plus `appGlossaryTerms` (the app's own: per hand,
  rep test…; a term the web defines takes the web's words), one alphabetical table
  (`glossaryDoc`). Every guide has a one-line `description`. `content/{en,es}.ts` order it all
  (`orderDocs`); `docs.test.ts` enforces identical id sequences, the web's section order,
  resolvable `/docs/<id>` and `/calculators/<id>` links and no leftover component. Voice: metri's
  own, agnostic, no coach/course/brand names; numbers in tables (rendered as cards);
  `/nearby/<place>` opens that Maps search — `openContentLink(href, router, t)` takes the
  translator (the module stays free of the i18n provider's imports); an unknown place or
  calculator opens nothing, never the site, and `docs.test.ts` keeps one from shipping and the
  places the same in both languages; `/docs/<id>#<section>` opens the guide at that section.
  Citations stay untranslated.
  A new web section means `DOC_CATEGORIES` and `CATEGORY_LABEL` (`features/explore/topics.ts`).
  **Guides & tools splits as the web does**: Guides — the quick answers, the knowledge check and
  the roadmap, then every guide under its section, a row with its title, its description on up to
  two lines and a READ mark (a check and the word, once the end of its body has been on screen:
  `features/docs/read-marks.ts`, MMKV `docs.read`, device-only, never synced or exported) — and
  Tools, laid out as the web's tools index (owner's call, 2026-12-01: two-to-a-row tiles held a
  name only and clipped in Spanish): the web's three menu groups (`TOOL_GROUPS`), each a
  `SectionLabel` whose hint says in a line what it holds, every tool a full-width `ToolCard`
  (`features/explore/`: its glyph from `CALC_META`, the web's name — the calculator's `h1` — and
  the tagline of what it works out, both wrapping), the exercise library opening Training; the
  search finds a tool by its name or its tagline, accents folded. The bar's list
  glyph opens `TopicBrowser` (a screen of its own once the tree runs past half, `openFull`,
  owner's call 2026-12-10), every guide as a tree like the web's docs sidebar: a section folds
  open, a guide opens, its arrow lists the guide's `##` sections (`docOutline`) and a tap jumps
  there (the guide on screen scrolls instead). A guide's page has "On this page" under its
  title and, at its end, the guides before and after it IN ITS SECTION (`docNeighbours`; the
  web's run through the whole list).
  The screen is `/explore` ("Guides & tools"), a NESTED screen since 2026-12-01 (owner's call:
  four tabs for the daily work, and the library one tap away in every tab's header — the book in
  `TabHeader`). It opens on the quick answers (`QuickAnswersCard` → `/faq`) and the knowledge
  check, then the guides; its search finds the quick answers and the exercise library by name.
  Keep the route at `/explore`: doc tags, the missing-doc and missing-calculator redirects, the
  Home carousel's "Learn before you lift" card and any deep link name it. Home suggests guides
  by the running phase (`PHASE_GUIDES`, `features/home/guides.ts`, held to both languages by
  `app-links.test.ts`).
- **"How metri works" and its entry points** (docs/user-guides-plan.md §2; owner's request,
  2026-12-21: record where they are reached). Twelve getting-started guides from the web, orders
  10–21 (`how-training-programs` … `how-your-data`, `app-guide` their index; `docs.test.ts` pins
  the order). They are reached from: Guides & tools' `HowItWorksCard` (`features/explore/`, under
  the quick answers: the twelve grouped Training / Nutrition / Body & metrics / Your data by
  `HOW_IT_WORKS`, each row with its read mark; `topics.test.ts` holds the list to the guides);
  every section manual's "Read the guide" (`features/AGENTS.md`, "Section manuals"); the
  spotlight, through `GUIDE_TERMS` (`spotlight/guide-terms.ts`: the app's own words for a
  screen, both languages — "log a set", "plates", "RIR", "unknown day"… — a guide they name
  leading the guides group, since the guides' tags are the web's and never edited here) and its
  "How metri works" action (opens `/explore`); and a secondary "How it works" `HowItWorksLink`
  (`features/docs/`) under the empty states — no program running (Train), an empty diary day,
  no progress photos, no weigh-in or check-in (Metrics' body section), an empty highlights
  period, an exercise with no history and no sessions yet (history). A link the app writes is a
  `DocLink`, `'<id>'` or `'<id>#<section>'` with the ENGLISH slug (`doc-link.ts`): `docRoute`
  opens the same section in the reader's language by its place in the outline (the web writes
  both languages section for section), and `app-links.test.ts` holds every one to a guide and
  a heading in both. Change a flow, change its guide on the web, then sync — and its manual.
- **The knowledge check lives on metrifitness.com** (`/quiz`, `/es/test`): the knowledge base's card and the
  last onboarding step open it in the browser (`quizUrl`, `features/beta/links.ts`); the in-app
  quiz was removed on 2026-10-20 and `quiz.scores` is a retired MMKV key. The same card links the
  web's roadmap (`roadmapUrl`: `/roadmap`, `/es/ruta`; owner's call 2026-12-01: the plan to start
  from sits one tap from the guides it links), through `openExternal` like every link out.
