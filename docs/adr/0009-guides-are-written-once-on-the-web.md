---
status: accepted
date: 2026-12-01
---

# Guides are written once, on metrifitness.com

The app's guides are generated from the website's by `scripts/sync-docs.ts` and committed, since CI has no
checkout of the web repo. One source keeps the two from drifting apart.

## Considered options

- **Writing the app's guides in the app**: full control here, at the price of every guide in two places
  and two languages. It remains only for what the app alone carries (`app-only.ts`).

## Consequences

- A change to a flow in the app is finished only when its guide has changed on the web and been synced.
- The generated modules are never edited by hand.
