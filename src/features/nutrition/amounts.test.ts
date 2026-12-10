import { describe, expect, it } from 'vitest';

import { countIn, GRAM_UNIT, namedUnit, readAmount, unitChoices, unitOf } from './amounts';

/** A pizza as the catalogue knows it: a 214 g serving (two slices) and a 107 g slice. */
const PIZZA = { servingG: 214, portions: [{ text: '1 slice', grams: 107 }] };
/** Milk: its serving IS its cup. */
const MILK = { servingG: 244, portions: [{ text: '1 cup', grams: 244 }] };

describe('unitChoices', () => {
  it("lists the food's serving, its household portions, then grams", () => {
    expect(unitChoices(PIZZA)).toEqual([
      { kind: 'serving', unitG: 214 },
      { kind: 'portion', unitG: 107, text: '1 slice' },
      { kind: 'grams', unitG: GRAM_UNIT },
    ]);
  });

  it('leaves the serving out when a portion weighs as much: the portion names it', () => {
    expect(unitChoices(MILK).map((c) => c.kind)).toEqual(['portion', 'grams']);
  });

  it('counts a food nobody knows any more in grams alone', () => {
    expect(unitChoices(null)).toEqual([{ kind: 'grams', unitG: GRAM_UNIT }]);
  });

  // A unit is its weight: "1 cracker" at 1 g listed beside Grams was a second "1" in the picker,
  // both chips lit and no pick telling them apart. A unit lighter than a gram still counts.
  it('never lists a unit weighing a gram beside Grams', () => {
    const crackers = {
      servingG: 1,
      portions: [
        { text: '1 cracker', grams: 1 },
        { text: '1 cup', grams: 30 },
      ],
    };
    expect(unitChoices(crackers)).toEqual([
      { kind: 'portion', unitG: 30, text: '1 cup' },
      { kind: 'grams', unitG: GRAM_UNIT },
    ]);
    const nuts = { servingG: 28, portions: [{ text: '1 nut', grams: 0.5 }] };
    expect(unitChoices(nuts).map((c) => c.unitG)).toEqual([28, 0.5, GRAM_UNIT]);
    for (const food of [crackers, nuts, PIZZA, MILK]) {
      const values = unitChoices(food).map((c) => String(c.unitG));
      expect(new Set(values).size).toBe(values.length);
    }
  });
});

describe('unitOf', () => {
  const choices = unitChoices(PIZZA);

  it('reads a stored unit as itself', () => {
    expect(unitOf(321, 107, choices)).toMatchObject({ kind: 'portion', unitG: 107 });
    expect(unitOf(428, 214, choices)).toMatchObject({ kind: 'serving', unitG: 214 });
    expect(unitOf(107, GRAM_UNIT, choices)).toMatchObject({ kind: 'grams' });
  });

  // The weight is the record: a unit the catalogue dropped still counts, as a serving of it.
  it('keeps a stored unit the food no longer lists', () => {
    expect(unitOf(300, 150, choices)).toEqual({ kind: 'serving', unitG: 150 });
  });

  it('reads an amount stored without a unit as the unit it weighs exactly one of', () => {
    expect(unitOf(107, null, choices)).toMatchObject({ kind: 'portion', unitG: 107 });
    expect(unitOf(214, null, choices)).toMatchObject({ kind: 'serving', unitG: 214 });
    expect(unitOf(150, null, choices)).toMatchObject({ kind: 'grams' });
  });
});

describe('countIn', () => {
  it('counts an amount in its unit to two decimals; grams stay as they are', () => {
    expect(countIn(214, 107)).toBe(2);
    expect(countIn(100, 30)).toBe(3.33);
    expect(countIn(57.5, GRAM_UNIT)).toBe(57.5);
  });
});

describe('namedUnit', () => {
  it('reads a row amount as the portion or serving it weighs, else grams', () => {
    expect(namedUnit(107, PIZZA)).toBe(107);
    expect(namedUnit(214, PIZZA)).toBe(214);
    expect(namedUnit(100, PIZZA)).toBe(GRAM_UNIT);
    // The lifter's own food, its 100 g serving: the detail opens that amount in servings too.
    expect(namedUnit(100, { servingG: 100 })).toBe(100);
  });
});

describe('readAmount', () => {
  it('reads a count of a portion or a serving, and grams otherwise', () => {
    expect(readAmount({ grams: 214, unitG: 107 }, PIZZA)).toEqual({
      kind: 'portion',
      grams: 214,
      count: 2,
      text: '1 slice',
    });
    expect(readAmount({ grams: 428, unitG: 214 }, PIZZA)).toEqual({
      kind: 'serving',
      grams: 428,
      count: 2,
    });
    expect(readAmount({ grams: 150, unitG: GRAM_UNIT }, PIZZA)).toEqual({
      kind: 'grams',
      grams: 150,
    });
  });

  // An own food, a recipe, a package: no household portions, so a unit is its serving.
  it('reads a food without portions in its servings', () => {
    expect(readAmount({ grams: 600, unitG: 300 }, null)).toEqual({
      kind: 'serving',
      grams: 600,
      count: 2,
    });
  });

  it('reads grams while a catalogue food is not loaded', () => {
    expect(readAmount({ grams: 214, unitG: 107 }, undefined)).toEqual({
      kind: 'grams',
      grams: 214,
    });
  });

  // Logged before units were kept: as the detail opens it, the unit it weighs exactly one of.
  it('reads an amount nobody counted as the unit it weighs one of, else grams', () => {
    expect(readAmount({ grams: 107, unitG: null }, PIZZA)).toMatchObject({
      kind: 'portion',
      count: 1,
    });
    expect(readAmount({ grams: 150, unitG: null }, PIZZA)).toEqual({ kind: 'grams', grams: 150 });
    expect(readAmount({ grams: 150, unitG: null }, null)).toEqual({ kind: 'grams', grams: 150 });
  });

  it('reads nothing for a quick add', () => {
    expect(readAmount({ grams: null, unitG: null }, PIZZA)).toBeNull();
  });
});
