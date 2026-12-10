import { describe, expect, it } from 'vitest';

import {
  askedDay,
  countedFoodDays,
  daysToFill,
  EVENING_HOUR,
  foodDayState,
  followedSince,
  isUnknownDay,
  marksByDate,
  missingOn,
  waterDayState,
  type DiaryActivity,
} from './day-marks';

const TODAY = '2026-12-10';

const activity = (over: Partial<DiaryActivity> = {}): DiaryActivity => ({
  foodDays: [],
  waterDays: [],
  marks: new Map(),
  phaseStart: null,
  ...over,
});

// Owner's call, 2026-12-10: a missing number beats a wrong 0.
describe("a day's food", () => {
  const state = (date: string, entries: number, mark?: 'unknown' | 'fasted') =>
    foodDayState({ date, today: TODAY, entries, mark });

  it('reads as logged with entries, and as unknown on a past day with none', () => {
    expect(state('2026-12-09', 2)).toBe('logged');
    expect(state('2026-12-09', 0)).toBe('unlogged');
    expect(isUnknownDay('unlogged')).toBe(true);
  });

  it('leaves today open until it is over, and a day ahead planned', () => {
    expect(state(TODAY, 0)).toBe('open');
    expect(isUnknownDay('open')).toBe(false);
    expect(state('2026-12-11', 3)).toBe('ahead');
    expect(state('2026-12-11', 0, 'unknown')).toBe('ahead');
  });

  it('keeps a day marked unknown unknown, whatever it holds', () => {
    expect(state('2026-12-09', 4, 'unknown')).toBe('unknown');
    expect(state(TODAY, 0, 'unknown')).toBe('unknown');
  });

  it('counts a fast as a day of 0, and reads one beside food as logged', () => {
    expect(state('2026-12-09', 0, 'fasted')).toBe('fasted');
    expect(state('2026-12-09', 1, 'fasted')).toBe('logged');
  });
});

describe("a day's water", () => {
  it('has the same states without a fast', () => {
    const state = (date: string, drinks: number, mark?: 'unknown') =>
      waterDayState({ date, today: TODAY, drinks, mark });
    expect(state('2026-12-09', 1)).toBe('logged');
    expect(state('2026-12-09', 0)).toBe('unlogged');
    expect(state('2026-12-09', 3, 'unknown')).toBe('unknown');
    expect(state(TODAY, 0)).toBe('open');
  });
});

describe('stored marks', () => {
  it('read by day and kind, and leave out what this build does not know', () => {
    const marks = marksByDate([
      { date: '2026-12-01', kind: 'food', status: 'fasted' },
      { date: '2026-12-01', kind: 'water', status: 'unknown' },
      { date: '2026-12-02', kind: 'water', status: 'fasted' },
      { date: '2026-12-03', kind: 'sleep', status: 'unknown' },
      { date: '2026-12-04', kind: 'food', status: 'maybe' },
    ]);
    expect([...marks]).toEqual([['2026-12-01', { food: 'fasted', water: 'unknown' }]]);
  });

  it('take a day marked unknown out of the counted days and add the fasts', () => {
    const marks = marksByDate([
      { date: '2026-12-02', kind: 'food', status: 'unknown' },
      { date: '2026-12-05', kind: 'food', status: 'fasted' },
      { date: '2026-12-06', kind: 'water', status: 'unknown' },
    ]);
    expect([...countedFoodDays(['2026-12-01', '2026-12-02', '2026-12-06'], marks)].sort()).toEqual([
      '2026-12-01',
      '2026-12-05',
      '2026-12-06',
    ]);
  });
});

describe('what the lifter keeps', () => {
  it('starts each kind at its first entry or mark of the last two weeks', () => {
    const a = activity({
      foodDays: ['2026-12-05', '2026-11-01'],
      marks: marksByDate([{ date: '2026-12-07', kind: 'water', status: 'unknown' }]),
    });
    expect(followedSince(a, TODAY)).toEqual({ food: '2026-12-05', water: '2026-12-07' });
    expect(followedSince(activity(), TODAY)).toEqual({ food: null, water: null });
  });

  it('keeps food through a running phase, from its start within the span', () => {
    expect(followedSince(activity({ phaseStart: '2026-12-08' }), TODAY).food).toBe('2026-12-08');
    expect(followedSince(activity({ phaseStart: '2026-06-01' }), TODAY).food).toBe('2026-11-26');
  });
});

describe('the days to fill in', () => {
  const kept = activity({
    foodDays: ['2026-12-03', '2026-12-05', '2026-12-09'],
    waterDays: ['2026-12-03', '2026-12-09'],
    marks: marksByDate([
      { date: '2026-12-06', kind: 'food', status: 'fasted' },
      { date: '2026-12-07', kind: 'food', status: 'unknown' },
      { date: '2026-12-08', kind: 'water', status: 'unknown' },
    ]),
  });

  it('lists the last seven days that want food or water, newest first', () => {
    expect(daysToFill(kept, TODAY, 12)).toEqual([
      { date: '2026-12-08', food: 'unlogged', water: 'unknown' },
      { date: '2026-12-07', food: 'unknown', water: 'unlogged' },
      { date: '2026-12-06', food: null, water: 'unlogged' },
      { date: '2026-12-05', food: null, water: 'unlogged' },
      { date: '2026-12-04', food: 'unlogged', water: 'unlogged' },
    ]);
  });

  it('asks about today only from the evening', () => {
    expect(daysToFill(kept, TODAY, EVENING_HOUR - 1)[0].date).toBe('2026-12-08');
    expect(daysToFill(kept, TODAY, EVENING_HOUR)[0]).toEqual({
      date: TODAY,
      food: 'open',
      water: 'open',
    });
  });

  it('never asks a lifter about the days before they began, nor a kind they never keep', () => {
    const fresh = activity({ foodDays: ['2026-12-08'] });
    expect(daysToFill(fresh, TODAY, 12)).toEqual([
      { date: '2026-12-09', food: 'unlogged', water: null },
    ]);
    expect(daysToFill(activity(), TODAY, 23)).toEqual([]);
  });
});

describe('what the evening reminder asks about', () => {
  const a = activity({
    foodDays: ['2026-12-09', '2026-12-12'],
    waterDays: ['2026-12-09'],
    marks: marksByDate([{ date: TODAY, kind: 'water', status: 'unknown' }]),
  });

  it('is each kept kind with no entry and no mark, whatever the mark says', () => {
    expect(missingOn(a, TODAY, TODAY)).toEqual({ food: true, water: false });
    expect(missingOn(a, '2026-12-11', TODAY)).toEqual({ food: true, water: true });
  });

  it('reads a day copied ahead as holding its food', () => {
    expect(missingOn(a, '2026-12-12', TODAY)).toEqual({ food: false, water: true });
  });
});

describe('a day asked for by a link', () => {
  it('is a real day no later than today, or nothing', () => {
    expect(askedDay('2026-12-08', TODAY)).toBe('2026-12-08');
    expect(askedDay(TODAY, TODAY)).toBe(TODAY);
    expect(askedDay('2026-12-11', TODAY)).toBeNull();
    expect(askedDay('2026-02-31', TODAY)).toBeNull();
    expect(askedDay('yesterday', TODAY)).toBeNull();
    expect(askedDay(undefined, TODAY)).toBeNull();
    expect(askedDay(['2026-12-08'], TODAY)).toBeNull();
  });
});
