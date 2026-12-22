import { describe, expect, it } from 'vitest';

import {
  FIT_ORDER,
  FIT_QUESTIONS,
  fitAdvice,
  programFit,
  readFitAnswers,
  type FitAnswers,
} from './program-fit';
import { isBeginnerPreset, PROGRAM_SEEDS } from './index';

const TRAINED: FitAnswers = {
  place: 'gym',
  days: '4',
  trained: 'year',
  pause: 'none',
  lifts: 'some',
  reserve: 'roughly',
};
const fit = (over: Partial<FitAnswers> = {}) => programFit({ ...TRAINED, ...over });

/** Every way to answer: 2 × 3 × 4 × 3 × 3 × 3. */
const everyAnswer = (): FitAnswers[] =>
  FIT_ORDER.reduce<Partial<FitAnswers>[]>(
    (all, q) => all.flatMap((a) => FIT_QUESTIONS[q].map((v) => ({ ...a, [q]: v }))),
    [{}],
  ) as FitAnswers[];

describe('programFit', () => {
  it('starts someone new on the beginner plan of their place and days', () => {
    const never = { trained: 'never', lifts: 'new', reserve: 'no' } as const;
    expect(fit(never)).toMatchObject({
      level: 'beginner',
      levelReason: 'never',
      programId: 'metri-foundations',
      planReason: 'failure',
      tips: ['lifts', 'reserve'],
    });
    expect(fit({ ...never, place: 'home', days: '3' }).programId).toBe('metri-home-3');
    expect(fit({ ...never, place: 'home', days: '5' }).programId).toBe('metri-home-4');
  });

  it('moves on a lifter who trains and can judge their reserve', () => {
    expect(fit()).toMatchObject({
      level: 'intermediate',
      programId: 'metri-progression',
      planReason: 'reserve',
      needsDays: null,
    });
    expect(fit({ place: 'home', days: '5' }).programId).toBe('metri-home-5');
  });

  it('puts the reserve first: a trained lifter who cannot judge it starts where nobody has to', () => {
    expect(fit({ reserve: 'no' })).toMatchObject({
      level: 'intermediate',
      programId: 'metri-foundations',
      planReason: 'reserveFirst',
    });
  });

  it('reads a long pause as time to build back, and years of training as still there', () => {
    expect(fit({ pause: 'months' })).toMatchObject({ level: 'beginner', levelReason: 'pause' });
    expect(fit({ pause: 'weeks' }).level).toBe('intermediate');
    expect(fit({ trained: 'years', pause: 'months' })).toMatchObject({
      level: 'intermediate',
      tips: ['pause', 'lifts', 'reserve'],
    });
  });

  it('says no ready-made plan is written for an advanced lifter', () => {
    expect(fit({ trained: 'years', lifts: 'solid', reserve: 'yes' })).toMatchObject({
      level: 'advanced',
      programId: 'metri-progression',
      planReason: 'noAdvanced',
      tips: [],
    });
  });

  it('says when the plan takes more days than they have', () => {
    expect(fit({ days: '3' }).needsDays).toBe(4);
    expect(fit({ days: '5' }).needsDays).toBeNull();
  });

  it('answers every combination with a real plan, and never sends a beginner to a reserve one', () => {
    const ids = new Set(PROGRAM_SEEDS.map((p) => p.id));
    const all = everyAnswer();
    expect(all).toHaveLength(648);
    for (const a of all) {
      const f = programFit(a);
      expect(ids.has(f.programId)).toBe(true);
      expect(f.programId.startsWith('metri-home')).toBe(a.place === 'home');
      if (f.level === 'beginner' || a.reserve === 'no') {
        expect(isBeginnerPreset(f.programId)).toBe(true);
      }
    }
  });
});

describe('the presets it knows', () => {
  // Its own small table, so the web can run it without the presets' weeks: a preset added or
  // changed without it would be suggested wrong, or never.
  it.each(PROGRAM_SEEDS.map((p) => [p.id, p] as const))('reads %s as it is', (id, seed) => {
    const weeks = seed.routines.map((r) => r.days.length);
    const place = id.startsWith('metri-home') ? 'home' : 'gym';
    const days = String(Math.max(...weeks)) as FitAnswers['days'];
    const reserve = isBeginnerPreset(id) ? 'no' : 'yes';
    // The answers that lead to it, with exactly the days it takes: it fits, and asks for no more.
    expect(fit({ place, days, reserve })).toMatchObject({ programId: id, needsDays: null });
  });
});

describe('the stored answers and the advice before a start', () => {
  it('keeps what it knows of a stored value and drops the rest', () => {
    expect(readFitAnswers({ ...TRAINED, days: '9', extra: 1 })).toEqual({
      ...TRAINED,
      days: undefined,
    });
    for (const junk of [null, 'x', 3, []]) expect(readFitAnswers(junk)).toEqual({});
  });

  it('asks once unanswered, points at another plan, and leaves a match or an own program alone', () => {
    expect(fitAdvice('metri-foundations', {})).toEqual({ kind: 'ask' });
    expect(fitAdvice('metri-progression', TRAINED)).toBeNull();
    expect(fitAdvice('metri-foundations', TRAINED)).toMatchObject({
      kind: 'other',
      fit: { programId: 'metri-progression' },
    });
    expect(fitAdvice('my-own', {})).toBeNull();
  });
});
