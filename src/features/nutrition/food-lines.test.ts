import { describe, expect, it } from 'vitest';

import {
  draftFromLine,
  draftGrams,
  lineFromDraft,
  lineGrams,
  linesFromDrafts,
  scaleDrafts,
  scaleLines,
  settledDraft,
  withAmount,
  withUnit,
} from './food-lines';

const OATS = {
  foodId: 'oats-raw',
  name: 'Oats',
  grams: 60,
  unitG: 1,
  kcal: 228,
  proteinG: 10.2,
  carbsG: 39.6,
  fatG: 4,
  fiberG: 6,
};
const COFFEE = {
  foodId: null,
  name: 'Coffee',
  grams: null,
  unitG: null,
  kcal: 5,
  proteinG: 0,
  carbsG: 0,
  fatG: 0,
  fiberG: 0,
};
/** Oats counted in their household cup (80 g) and their 40 g serving. */
const OAT_UNITS = { servingG: 40, portions: [{ text: '1 cup', grams: 80 }] };

describe('food lines', () => {
  it('reads typed grams as a real amount, a tenth at most', () => {
    expect(lineGrams('80')).toBe(80);
    expect(lineGrams('80,25')).toBe(80.3);
    expect(lineGrams('0')).toBeNull();
    expect(lineGrams('')).toBeNull();
    expect(lineGrams('20000')).toBeNull();
  });

  it('gives back the line it was made from, untouched', () => {
    expect(lineFromDraft(draftFromLine(OATS, 'a'))).toEqual(OATS);
    expect(lineFromDraft(draftFromLine(COFFEE, 'b'))).toEqual(COFFEE);
    const cups = {
      ...OATS,
      grams: 160,
      unitG: 80,
      kcal: 608,
      proteinG: 27.2,
      carbsG: 105.6,
      fatG: 10.7,
      fiberG: 16,
    };
    expect(lineFromDraft(draftFromLine(cups, 'c', OAT_UNITS))).toEqual(cups);
  });

  it('rescales a weighed line to a new amount from its own snapshot', () => {
    const draft = withAmount(draftFromLine(OATS, 'a'), '90');
    expect(lineFromDraft(draft)).toEqual({
      ...OATS,
      grams: 90,
      kcal: 342,
      proteinG: 15.3,
      carbsG: 59.4,
      fatG: 6,
      fiberG: 9,
    });
  });

  it('keeps a quick add as typed: it has no weight to rescale', () => {
    const draft = draftFromLine(COFFEE, 'b');
    expect(draft.amount).toBe('');
    expect(draft.per100).toBeNull();
  });

  it('holds back the whole list while one amount is not one, or when it is empty', () => {
    const good = draftFromLine(OATS, 'a');
    expect(linesFromDrafts([good, draftFromLine(COFFEE, 'b')])).toHaveLength(2);
    expect(linesFromDrafts([good, { ...withAmount(good, 'abc'), key: 'c' }])).toBeNull();
    expect(linesFromDrafts([])).toBeNull();
  });

  describe('in its unit', () => {
    it('opens a line in the unit it was stored in, counted in it', () => {
      const draft = draftFromLine({ ...OATS, grams: 160, unitG: 80 }, 'a', OAT_UNITS);
      expect(draft).toMatchObject({ amount: '2', unitG: 80 });
      expect(draftGrams(draft)).toBe(160);
    });

    // A line saved before units were kept reads as the unit it weighs exactly one of.
    it('opens an older line in the unit its weight is one of, else in grams', () => {
      expect(draftFromLine({ ...OATS, grams: 80, unitG: null }, 'a', OAT_UNITS)).toMatchObject({
        amount: '1',
        unitG: 80,
      });
      expect(draftFromLine({ ...OATS, grams: 75, unitG: null }, 'a', OAT_UNITS)).toMatchObject({
        amount: '75',
        unitG: 1,
      });
      // Its food no longer known: grams.
      expect(draftFromLine({ ...OATS, grams: 80, unitG: null }, 'a', null)).toMatchObject({
        amount: '80',
        unitG: 1,
      });
    });

    it("counts a typed amount in the unit's grams, from the food's own weights", () => {
      const cups = withUnit(draftFromLine(OATS, 'a', OAT_UNITS), 80);
      expect(cups.amount).toBe('0.75');
      expect(lineFromDraft(withAmount(cups, '1.5'))).toMatchObject({
        grams: 120,
        unitG: 80,
        kcal: 456,
      });
    });

    // A switch rounds (100 g in 30 g servings is "3.33"): until it is typed over the amount is
    // still the 100 g it came from, so switching back reads 100, not 99.9.
    it('keeps the grams exactly through a switch of units and back', () => {
      const grams = draftFromLine({ ...OATS, grams: 100, kcal: 380 }, 'a');
      const servings = withUnit(grams, 30);
      expect(servings.amount).toBe('3.33');
      expect(draftGrams(servings)).toBe(100);
      expect(withUnit(servings, 1)).toMatchObject({ amount: '100', unitG: 1 });
      // Typed over, the number is the lifter's.
      expect(draftGrams(withAmount(servings, '2'))).toBe(60);
    });

    // The form saves the settled draft: a cup line typed "3" was saved as "243" cups (19,683 g,
    // past the limit), and the meal never saved.
    it('settles a draft for its form without changing what it means', () => {
      const cups = withAmount(
        draftFromLine({ ...OATS, grams: 160, unitG: 80 }, 'a', OAT_UNITS),
        '3',
      );
      const settled = settledDraft(cups);
      expect(settled).toMatchObject({ key: '', amount: '3', unitG: 80 });
      expect(lineFromDraft(settled)).toEqual(lineFromDraft(cups));
      // A count a switch wrote and the same count typed are one line.
      const switched = withUnit(draftFromLine({ ...OATS, grams: 80 }, 'b'), 80);
      expect(settledDraft(switched)).toEqual(settledDraft(withAmount(switched, '1')));
      // A quick add, and an amount not one yet, stay as they are.
      expect(settledDraft(draftFromLine(COFFEE, 'c')).amount).toBe('');
      expect(settledDraft(withAmount(cups, ' abc ')).amount).toBe('abc');
    });
  });

  describe('scaling', () => {
    it('scales every line in its own unit, a quick add by its numbers', () => {
      const eggs = draftFromLine(
        { ...OATS, foodId: 'egg', name: 'Egg', grams: 100, unitG: 50, kcal: 143 },
        'e',
      );
      const scaled = scaleDrafts([eggs, draftFromLine(COFFEE, 'c')], 1.5);
      expect(scaled?.[0]).toMatchObject({ amount: '3', unitG: 50 });
      expect(draftGrams(scaled![0])).toBe(150);
      expect(lineFromDraft(scaled![0])).toMatchObject({ grams: 150, kcal: 215 });
      expect(scaled?.[1].fixed?.kcal).toBe(8);
    });

    it('scales nothing while one amount is not one, or by a factor that is none', () => {
      const good = draftFromLine(OATS, 'a');
      expect(scaleDrafts([good, withAmount(good, '')], 2)).toBeNull();
      expect(scaleDrafts([good], 0)).toBeNull();
      expect(scaleDrafts([good], Number.NaN)).toBeNull();
    });

    // A saved meal logged at 1.5 of itself: every food in proportion, its unit kept.
    it('scales stored lines from their own snapshots', () => {
      expect(scaleLines([OATS, COFFEE], 0.5)).toEqual([
        { ...OATS, grams: 30, kcal: 114, proteinG: 5.1, carbsG: 19.8, fatG: 2, fiberG: 3 },
        { ...COFFEE, kcal: 3 },
      ]);
    });
  });
});
