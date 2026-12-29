# The knowledge base and its markdown (`src/features/docs/`, `src/features/explore/`)

**Change a flow, change its guide on the web, then sync**, and its manual and its demo here if they show
it.

## The knowledge base

- **One source: metrifitness.com's guides** (owner; ADR 0009), the app's own manual included (owner).
  `bun scripts/sync-docs.ts` writes `content/{en,es}/` from the web repo beside this one. Fix a guide
  there, never the module, and commit the output: CI has no web repo.
- What a web guide may contain is the web's `docs/guides.md`. The script fails on the rest, so a new web
  component starts in `scripts/sync-docs/convert.ts`.
- **What only the app carries is hand-written in `content/{en,es}/app-only.ts`**, inside a web section
  with an `order` from 100. The app adds no section of its own.
- **`docs.test.ts` holds the guides to saying sync is paused** while it is. Flipping the switch fails it
  until they are rewritten and synced again.

## Links into a guide

- **A link the app writes is a `DocLink`, its section the ENGLISH slug.** It opens the same section in
  Spanish by its place in the outline, so the web writes both languages section for section.
- **"How metri works" is the guides whose id starts with `how-`.** A new one joins `HOW_IT_WORKS`, `GUIDE_TERMS` (the app's own
  words for the screen, since the guides' tags are the web's) and the `docId` of the manual it explains.
- An empty state offers its guide as a secondary `HowItWorksLink`, never as its main action.

## Guides & tools (`/explore`)

- **The route stays `/explore`**: doc tags, redirects, Home's carousel and old deep links name it.
- **It splits and groups as the web does, under the same names** (owner).
- **The knowledge check and the roadmap live on metrifitness.com** and open in the browser (owner). Never
  bring the in-app quiz back.

## Markdown

- **`DocMarkdown` draws every markdown body** and is the only module on `react-native-enriched-markdown`.
  A colour or a spoken label left unset falls back to the library's light theme and its English.
- **Math is compiled out**: a formula is one short line of plain text.
- **A guide shows in ONE piece, never section by section** (owner; `DocBody`). Anything that ends the
  body rides in its `footer`, and a jump waits for `onShownLayout`.

## Live examples

- **`DEMO_IDS` is the ONE list of what `<AppDemo id="…" />` may name.** Never rename an id a guide uses.
- **A demo is the app's REAL component on local state and fixtures.** It reaches no database, account,
  files, network or navigation, and writes nothing (`sandbox.test.ts`). When the component reads one of
  those, split its view out and keep the wrapper feeding it.
