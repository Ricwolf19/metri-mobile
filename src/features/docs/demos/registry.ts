import type { ComponentType } from 'react';

import type { DemoId } from './ids';

/** What every demo is handed: the fence's `key=value` lines (none used yet). */
export type DemoProps = { params: Readonly<Record<string, string>> };

/**
 * Each demo, required on first use: a guide without one never loads its
 * components, and the knowledge base's other screens never do. Every entry is
 * a module of this folder, under the sandbox rule (`sandbox.test.ts`).
 */
// A lazy require is the point: a demo's module loads the first time a guide shows it.
/* eslint-disable @typescript-eslint/no-require-imports */
export const DEMOS: Record<DemoId, () => ComponentType<DemoProps>> = {
  'set-row': () => {
    const { SetRowDemo } = require('./SetRowDemo') as typeof import('./SetRowDemo');
    return SetRowDemo;
  },
  effort: () => {
    const { EffortDemo } = require('./EffortDemo') as typeof import('./EffortDemo');
    return EffortDemo;
  },
  suggestion: () => {
    const { SuggestionDemo } = require('./SuggestionDemo') as typeof import('./SuggestionDemo');
    return SuggestionDemo;
  },
  plates: () => {
    const { PlatesDemo } = require('./PlatesDemo') as typeof import('./PlatesDemo');
    return PlatesDemo;
  },
  'effort-check': () => {
    const { EffortCheckDemo } = require('./EffortCheckDemo') as typeof import('./EffortCheckDemo');
    return EffortCheckDemo;
  },
  rest: () => {
    const { RestDemo } = require('./RestDemo') as typeof import('./RestDemo');
    return RestDemo;
  },
  'kcal-macros': () => {
    const { KcalMacrosDemo } = require('./KcalMacrosDemo') as typeof import('./KcalMacrosDemo');
    return KcalMacrosDemo;
  },
  'body-map': () => {
    const { BodyMapDemo } = require('./BodyMapDemo') as typeof import('./BodyMapDemo');
    return BodyMapDemo;
  },
  trend: () => {
    const { TrendDemo } = require('./TrendDemo') as typeof import('./TrendDemo');
    return TrendDemo;
  },
};
/* eslint-enable @typescript-eslint/no-require-imports */
