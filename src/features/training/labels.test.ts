import { describe, expect, it } from 'vitest';

import type { TFunction } from '@/i18n';

import {
  dayDisplayName,
  effortMark,
  effortWords,
  groupIntensity,
  phaseMeta,
  routineDisplayName,
  scheduleLabel,
  setGroupLine,
  targetLine,
  weekPlanText,
} from './labels';

// Captures the key + vars instead of translating — the mapping is the contract.
const t: TFunction = (key, vars) => `${key}:${vars?.n}`;

describe('display-name fallbacks', () => {
  it('a real name wins, trimmed', () => {
    expect(routineDisplayName({ name: '  Hipertrofia ', orderIndex: 0 }, t)).toBe('Hipertrofia');
    expect(dayDisplayName({ name: 'Push', orderIndex: 3 }, t)).toBe('Push');
  });

  // orderIndex is 0-based in the DB; the slug the user sees is 1-based.
  it.each([
    ['first phase', routineDisplayName, 0, 'editor.phaseFallback:1'],
    ['third phase', routineDisplayName, 2, 'editor.phaseFallback:3'],
    ['first split', dayDisplayName, 0, 'editor.splitFallback:1'],
  ] as const)('%s → %s', (_label, fn, orderIndex, expected) => {
    expect(fn({ name: '', orderIndex }, t)).toBe(expected);
    expect(fn({ name: '   ', orderIndex }, t)).toBe(expected);
  });
});

describe('targetLine', () => {
  // Renders key + vars, so the assertion reads what the lifter is told.
  const tt: TFunction = (key, vars) =>
    `${key}(${Object.entries(vars ?? {})
      .map(([k, v]) => `${k}=${v}`)
      .join(',')})`;

  it.each([
    [
      'fixed reps, no effort',
      { reps: 8, intensity: '', groupName: null },
      'training.target(reps=8)',
    ],
    [
      'a rep range',
      { reps: 8, repsMax: 10, intensity: '', groupName: null },
      'training.target(reps=8–10)',
    ],
    [
      'reps with a RIR target',
      { reps: 6, repsMax: 8, intensity: 'RIR 1-2', groupName: null },
      'training.targetEffort(reps=6–8,effort=RIR 1-2)',
    ],
    [
      'a top set leads with its group',
      { reps: 5, intensity: 'Failure', groupName: 'Top set' },
      'Top set · training.targetEffort(reps=5,effort=Failure)',
    ],
  ] as const)('%s', (_label, row, expected) => {
    expect(targetLine(row, tt)).toBe(expected);
  });
});

describe('plan read-outs', () => {
  // Renders key + vars, so the assertion reads what the lifter is told.
  const tt: TFunction = (key, vars) =>
    vars
      ? `${key}(${Object.entries(vars)
          .map(([k, v]) => `${k}=${v}`)
          .join(',')})`
      : key;

  it.each([
    ['one group, fixed reps', { sets: 3, reps: 8 }, null, '3 × 8'],
    [
      'a rep range with RIR',
      { sets: 3, reps: 8, repsMax: 10, rirMin: 2 },
      null,
      '3 × 8–10 · RIR 2',
    ],
    [
      'a named top set to failure',
      { sets: 1, reps: 6, toFailure: true },
      'Top set',
      'Top set · 1 × 6 · training.failure',
    ],
  ] as const)('setGroupLine: %s', (_label, group, name, expected) => {
    expect(setGroupLine(group, name, tt)).toBe(expected);
  });

  it('names an RPE or a %1RM week, which a session used to show as bare reps', () => {
    expect(groupIntensity({ sets: 3, reps: 5, rpe: 8 }, tt)).toBe('training.rpeTarget(value=8)');
    expect(groupIntensity({ sets: 3, reps: 5, rpe: 7.5 }, tt)).toBe(
      'training.rpeTarget(value=7.5)',
    );
    expect(groupIntensity({ sets: 3, reps: 5, percent1Rm: 75 }, tt)).toBe(
      'training.percentTarget(value=75)',
    );
    expect(groupIntensity({ sets: 3, reps: 5 }, tt)).toBe('');
  });

  it('weekPlanText reads a whole week, the effort left out where it names none', () => {
    expect(
      weekPlanText(
        [
          { sets: 1, reps: 6, rirMin: 0, rirMax: 0 },
          { sets: 3, reps: 6, rirMin: 3, rirMax: 4 },
        ],
        tt,
      ),
    ).toBe('1 × 6 @ RIR 0 + 3 × 6 @ RIR 3-4');
    expect(weekPlanText([{ sets: 3, reps: 8, repsMax: 10 }], tt)).toBe('3 × 8–10');
  });

  it('phaseMeta names the RM test week only when the phase has one', () => {
    expect(phaseMeta({ durationWeeks: 4, rmTestWeek: null }, tt)).toBe('training.weeks(count=4)');
    expect(phaseMeta({ durationWeeks: 4, rmTestWeek: 4 }, tt)).toBe(
      'training.weeks(count=4) · program.rmTestWeek(n=4)',
    );
  });

  // Foundations' phase 3 is four one-week routines: the program sheet printed "1 semanas".
  it('phaseMeta says one week in the singular', () => {
    expect(phaseMeta({ durationWeeks: 1, rmTestWeek: 1 }, tt)).toBe(
      'training.weekOne · program.rmTestWeek(n=1)',
    );
  });

  it('scheduleLabel names the day only, null while there is none', () => {
    expect(scheduleLabel({ weekday: 2 }, tt)).toBe('weekday.mon');
    expect(scheduleLabel({ weekday: null }, tt)).toBeNull();
  });
});

describe("a logged set's effort", () => {
  const tt: TFunction = (key) => key;

  it.each([
    ['a reserve', { rir: 2, isFailure: false }, { failure: false, text: '@2' }, 'RIR 2'],
    [
      'nothing in reserve, not failure',
      { rir: 0, isFailure: false },
      { failure: false, text: '@0' },
      'RIR 0',
    ],
    // The effort sheet's open end: anything easier than four is stored as 5.
    ['the open end', { rir: 5, isFailure: false }, { failure: false, text: '@5+' }, 'RIR 5+'],
    ['past the open end', { rir: 7, isFailure: false }, { failure: false, text: '@5+' }, 'RIR 5+'],
    // The sheet writes failure as rir 0 + the flag: the flag wins.
    ['to failure', { rir: 0, isFailure: true }, { failure: true }, 'training.failure'],
  ] as const)('%s', (_label, set, mark, words) => {
    expect(effortMark(set, tt, 'rir')).toEqual(mark);
    expect(effortWords(set, tt, 'rir')).toBe(words);
    // Free mode lifts the requirement only: the notation stays professional.
    expect(effortMark(set, tt, 'free')).toEqual(mark);
    expect(effortWords(set, tt, 'free')).toBe(words);
  });

  it('says nothing when the set carries no effort', () => {
    for (const mode of ['rir', 'simple', 'free'] as const) {
      expect(effortMark({ rir: null, isFailure: false }, tt, mode)).toBeNull();
      expect(effortWords({ rir: null, isFailure: false }, tt, mode)).toBeNull();
      // A preview built from a bare weight × reps has neither field.
      expect(effortMark({}, tt, mode)).toBeNull();
      expect(effortWords({}, tt, mode)).toBeNull();
    }
  });

  // Simple mode reads EVERY set as its band — one picked as "Hard" (stored rir 1)
  // and one logged as RIR 2 on the professional scale alike.
  it.each([
    ['nothing in reserve, not failure', { rir: 0, isFailure: false }, 'training.effortHard'],
    ['a band picked as hard', { rir: 1, isFailure: false }, 'training.effortHard'],
    ['RIR 2', { rir: 2, isFailure: false }, 'training.effortHard'],
    ['a band picked as moderate', { rir: 3, isFailure: false }, 'training.effortModerate'],
    ['RIR 4', { rir: 4, isFailure: false }, 'training.effortModerate'],
    ['the open end', { rir: 5, isFailure: false }, 'training.effortEasy'],
    ['to failure', { rir: 0, isFailure: true }, 'training.failure'],
  ] as const)('simple mode: %s', (_label, set, word) => {
    expect(effortWords(set, tt, 'simple')).toBe(word);
    expect(effortMark(set, tt, 'simple')).toEqual(
      set.isFailure ? { failure: true } : { failure: false, text: `@ ${word}` },
    );
  });
});
