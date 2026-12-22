/**
 * Every live example a guide may embed, by id: the ONE list both the docs
 * generator (`scripts/sync-docs/convert.ts`, which fails a run on any other id)
 * and the app (`markdown-blocks.ts`, `registry.ts`) read. A guide on
 * metrifitness.com names one with `<AppDemo id="set-row" />`. Add an id here
 * with its demo in `registry.ts`; never rename one a guide already uses.
 * Pure data: the generator imports it under bun, outside the app.
 */
export const DEMO_IDS = [
  'set-row',
  'effort',
  'suggestion',
  'plates',
  'effort-check',
  'rest',
  'kcal-macros',
  'body-map',
  'trend',
] as const;

export type DemoId = (typeof DEMO_IDS)[number];

const IDS: readonly string[] = DEMO_IDS;

export const isDemoId = (value: string): value is DemoId => IDS.includes(value);

/** The fenced block's info string: what the generator writes and the app lifts. */
export const DEMO_FENCE = 'metri-demo';
