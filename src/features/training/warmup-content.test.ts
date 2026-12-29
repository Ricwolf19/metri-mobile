import { describe, expect, it } from 'vitest';

import { WARMUP_COPY, warmupSeeds } from './warmup-content';

const LOCALES = ['en', 'es'] as const;

describe('the shipped warm-ups', () => {
  // One ramp-up rule everywhere (owner, 2026-12-28): the guides give the same two sets.
  it('end on the same two ramp-up sets, loads and reps, in both languages', () => {
    for (const { id } of warmupSeeds().filter((w) => w.kind === 'warmup'))
      for (const locale of LOCALES) {
        const last = WARMUP_COPY[locale][id].steps.at(-1);
        expect(last?.name, id).toMatch(/^(Ramp-up sets|Series de aproximación) /);
        expect(last?.detail, id).toMatch(/~40% × 6\b.*~80% × 3–5/);
      }
  });

  it('carry the same steps in both languages', () => {
    for (const { id } of warmupSeeds())
      expect(WARMUP_COPY.es[id].steps, id).toHaveLength(WARMUP_COPY.en[id].steps.length);
  });
});
