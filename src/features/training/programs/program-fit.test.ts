import { describe, expect, it } from 'vitest';

import {
  FIT_ORDER,
  FIT_QUESTIONS,
  fitAdvice,
  focusOf,
  focusVersions,
  isAnswered,
  planOf,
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
    // A focus version is reached through its plan, whose days and effort it keeps.
    expect(fit({ place, days, reserve })).toMatchObject({ programId: planOf(id), needsDays: null });
  });
});

// Owner, 2026-12-28: one plan, three versions; the focus is a preference asked by name.
describe('the versions of a plan', () => {
  it('lists Foundations balanced first, then by focus, from any of the three', () => {
    const versions = [
      { focus: 'balanced', programId: 'metri-foundations' },
      { focus: 'lower', programId: 'metri-foundations-lower' },
      { focus: 'upper', programId: 'metri-foundations-upper' },
    ];
    for (const { programId } of versions) expect(focusVersions(programId)).toEqual(versions);
    for (const id of ['metri-progression', 'metri-home-3', 'my-own'])
      expect(focusVersions(id)).toEqual([]);
  });

  it('knows every version the app ships', () => {
    const ids = PROGRAM_SEEDS.map((p) => p.id);
    const versions = focusVersions('metri-foundations').map((v) => v.programId);
    expect(ids.filter((id) => id.startsWith('metri-foundations'))).toEqual(versions);
  });

  it('reads a version back to its plan, and any other program as itself', () => {
    expect(planOf('metri-foundations-upper')).toBe('metri-foundations');
    expect(planOf('metri-foundations')).toBe('metri-foundations');
    expect(planOf('my-own')).toBe('my-own');
  });

  // The plan's own id says nothing of a choice: opened without one, it asks.
  it('takes a focus as chosen from a version, or from what the lifter picked', () => {
    expect(focusOf('metri-foundations-lower', undefined)).toBe('lower');
    expect(focusOf('metri-foundations', undefined)).toBeUndefined();
    expect(focusOf('metri-foundations', 'balanced')).toBe('balanced');
    expect(focusOf('metri-foundations', 'junk')).toBeUndefined();
    expect(focusOf('metri-progression', 'balanced')).toBeUndefined();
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

  it('reads a focus version as the plan it belongs to', () => {
    const foundations = { ...TRAINED, reserve: 'no' } as const;
    expect(fitAdvice('metri-foundations-lower', foundations)).toBeNull();
    expect(fitAdvice('metri-foundations-lower', {})).toEqual({ kind: 'ask' });
    expect(fitAdvice('metri-foundations-upper', TRAINED)).toMatchObject({
      kind: 'other',
      fit: { programId: 'metri-progression' },
    });
  });

  // A new question would have made every stored result incomplete.
  it('still reads answers stored before there was a focus as a whole result', () => {
    expect(isAnswered(readFitAnswers({ ...TRAINED }))).toBe(true);
  });
});
