import { describe, expect, it } from 'vitest';

import type { SetGroup } from '@/db/schema';
import type { TFunction } from '@/i18n';
import { en } from '@/i18n/en';

import { objectiveText, weekObjective, type PreviousWeek } from './week-objective';

/** The EN copy, interpolated: the line reads as the lifter reads it. */
const t = ((key: keyof typeof en, vars?: Record<string, string | number>) =>
  en[key].replace(/\{(\w+)\}/g, (m, name: string) =>
    vars && name in vars ? String(vars[name]) : m,
  )) as TFunction;

const g = (sets: number, reps: number, effort: Partial<SetGroup> = {}): SetGroup => ({
  sets,
  reps,
  ...effort,
});
const rir = (min: number, max: number) => ({ rirMin: min, rirMax: max });
const week = (groups: SetGroup[], otherPhase: PreviousWeek['otherPhase'] = null) => ({
  groups,
  otherPhase,
});

const line = (input: Parameters<typeof weekObjective>[0]) => {
  const o = weekObjective(input);
  return o ? objectiveText(o, t) : null;
};

describe('weekObjective', () => {
  const w1 = [g(4, 6, rir(3, 4))];
  const w2 = [g(4, 6, rir(2, 3))];

  it("names both weeks' effort (Progression's week 2)", () => {
    expect(line({ now: w2, last: week(w1) })).toBe('This week RIR 2-3 (last week RIR 3-4)');
  });

  it('writes the whole plans when the groups differ (a top set and back-offs)', () => {
    const w3 = [g(4, 6, rir(1, 2))];
    const w4 = [g(1, 6, rir(0, 0)), g(3, 6, rir(3, 4))];
    expect(line({ now: w4, last: week(w3) })).toBe(
      'This week 1 × 6 @ RIR 0 + 3 × 6 @ RIR 3-4 (last week 4 × 6 @ RIR 1-2)',
    );
  });

  it("names the phase it reads in a phase's first week", () => {
    const p1w4 = week([g(1, 6, rir(0, 0)), g(3, 6, rir(3, 4))], {
      name: 'Phase 1',
      orderIndex: 0,
    });
    expect(line({ now: [g(4, 4, rir(3, 4))], last: p1w4 })).toBe(
      'This week 4 × 4 @ RIR 3-4 (end of Phase 1: 1 × 6 @ RIR 0 + 3 × 6 @ RIR 3-4)',
    );
    // An unnamed phase reads as its slug, as every phase name does.
    const unnamed = week(w1, { name: '', orderIndex: 1 });
    expect(line({ now: w2, last: unnamed })).toContain('end of phase-2:');
  });

  it('words a set less at the same effort', () => {
    expect(line({ now: [g(3, 6, rir(2, 3))], last: week(w2) })).toBe(
      'This week 3 sets (last week 4 sets)',
    );
  });

  it('words a reps change, and reps with effort together', () => {
    expect(line({ now: [g(4, 4, rir(2, 3))], last: week(w2) })).toBe(
      'This week 4 reps (last week 6 reps)',
    );
    expect(
      line({
        now: [g(4, 4, rir(3, 4))],
        last: week([g(4, 6, rir(0, 0))]),
      }),
    ).toBe('This week 4 reps @ RIR 3-4 (last week 6 reps @ RIR 0)');
  });

  it('is nothing when nothing changed, rest aside, or with no last week', () => {
    expect(weekObjective({ now: w2, last: week(w2) })).toBeNull();
    expect(weekObjective({ now: w2, last: null })).toBeNull();
  });

  it('reads a %1RM week by its percentages', () => {
    expect(
      line({
        now: [g(3, 5, { percent1Rm: 80 })],
        last: week([g(3, 5, { percent1Rm: 75 })]),
      }),
    ).toBe('This week 80 % 1RM (last week 75 % 1RM)');
  });

  it('words the reps of weeks that name no effort', () => {
    expect(line({ now: [g(3, 8)], last: week([g(3, 10)]) })).toBe(
      'This week 8 reps (last week 10 reps)',
    );
  });
});
