import { describe, expect, it } from 'vitest';

import type { TFunction } from '@/i18n';

import { macroColor, mealColor, waterColor } from '../colors';
import { weekReport, type Targets } from '../reports';
import { dayShareModel, foodWeekShareModel, weekShareable, type DayShareData } from './models';

// The card copy is the key plus its params: what the model asked for is what is asserted.
const t = ((key: string, params?: Record<string, unknown>) =>
  params ? `${key}:${JSON.stringify(params)}` : key) as unknown as TFunction;

const targets: Targets = { kcal: 2200, proteinG: 160, carbsG: 250, fatG: 70 };

const day = (over: Partial<DayShareData> = {}): DayShareData => ({
  totals: { kcal: 1840.4, proteinG: 142.3, carbsG: 190, fatG: 61.6, fiberG: 20 },
  mealKcal: { breakfast: 420, lunch: 820, dinner: 600.4, snack: 0, other: 0 },
  targets,
  water: { ml: 2250, targetMl: 3000 },
  dayTitle: 'Thursday · 3 Dec',
  when: 'today',
  ...over,
});

const make = (data: DayShareData, format: 'story' | 'square' = 'story') =>
  dayShareModel({ ...data, format, t, style: 'comma-point' });

describe('the day card', () => {
  it('reads the calories against the target, in words, never in red', () => {
    const model = make(day());
    expect(model.eyebrow).toBe('nutritionShare.eyebrowToday');
    expect(model.title).toBe('Thursday · 3 Dec');
    expect(model.hero).toEqual({
      label: 'nutritionShare.calories',
      value: '1,840',
      unit: 'diary.kcal',
      note: 'diary.ofKcal:{"n":2200} · diary.left:{"n":360}',
    });
    expect(model.energy).toBeCloseTo(1840.4 / 2200);
    const over = make(day({ totals: { ...day().totals, kcal: 2500 } }));
    expect(over.hero.note).toBe('diary.ofKcal:{"n":2200} · diary.over:{"n":300}');
  });

  it('draws protein, carbs, fat and water in their series colours, each against its target', () => {
    const [protein, carbs, fat, water] = make(day()).gauges;
    expect(protein).toEqual({
      label: 'goal.protein',
      value: '142 g',
      target: 'nutritionShare.gramsOf:{"n":160}',
      share: 142.3 / 160,
      color: macroColor('protein'),
    });
    expect(carbs.color).toBe(macroColor('carbs'));
    expect(fat.color).toBe(macroColor('fat'));
    expect(water).toEqual({
      label: 'water.title',
      value: '2.25 L',
      target: 'water.ofTarget:{"n":3}',
      share: 0.75,
      color: waterColor(),
    });
  });

  it('lists only the meals eaten, in the day’s order, their shares adding up to 100', () => {
    const { meals, mealsLabel } = make(day());
    expect(mealsLabel).toBe('nutritionShare.meals');
    expect(meals.map((m) => m.label)).toEqual([
      'diary.meal.breakfast',
      'diary.meal.lunch',
      'diary.meal.dinner',
    ]);
    expect(meals[1]).toMatchObject({ value: '820 kcal', color: mealColor('lunch') });
    const percents = meals.map((m) => Number(/"n":(\d+)/.exec(m.target ?? '')?.[1]));
    expect(percents.reduce((a, b) => a + b, 0)).toBe(100);
  });

  it('without a phase, shows the totals and each macro as its share of the energy', () => {
    const model = make(day({ targets: null }));
    expect(model.hero.note).toBeUndefined();
    expect(model.energy).toBeUndefined();
    expect(model.gauges[0].target).toMatch(/^nutritionShare\.energyShare/);
  });

  it('says a day ahead is planned, not eaten', () => {
    expect(make(day({ when: 'planned' })).eyebrow).toBe('nutritionShare.eyebrowPlanned');
    expect(make(day({ when: 'past' })).eyebrow).toBe('nutritionShare.eyebrowDay');
  });

  it('writes numbers in the lifter’s style', () => {
    const model = dayShareModel({ ...day(), format: 'story', t, style: 'point-comma' });
    expect(model.hero.value).toBe('1.840');
    expect(model.gauges[3].value).toBe('2,25 L');
  });
});

const entry = (date: string, kcal: number, meal: 'breakfast' | 'lunch' = 'lunch') => ({
  date,
  meal,
  kcal,
  proteinG: kcal / 20,
  carbsG: kcal / 8,
  fatG: kcal / 40,
  fiberG: 5,
});

describe('the week card', () => {
  // Monday 30 Nov 2026 to Sunday 6 Dec; today is Thursday 3 Dec.
  const report = weekReport(
    [entry('2026-11-30', 2000), entry('2026-12-01', 2600), entry('2026-12-03', 1800)],
    '2026-11-30',
    '2026-12-03',
  );
  const labels = ['M 30', 'T 1', 'W 2', 'T 3', 'F 4', 'S 5', 'S 6'];
  const make = (tg: Targets | null) =>
    foodWeekShareModel({
      report,
      targets: tg,
      dayLabels: labels,
      weekTitle: 'share.weekOf',
      format: 'story',
      t,
      style: 'comma-point',
    });

  it('leads with the daily average over the days logged, the goal under it', () => {
    const model = make(targets);
    // Wednesday holds nothing: unknown, and said (owner's call, 2026-12-10).
    expect(model.subtitle).toBe('nutritionShare.daysUnknown:{"n":3,"unknown":1}');
    expect(model.hero.value).toBe('2,133');
    expect(model.hero.note).toBe('nutritionShare.goal:{"n":2200}');
  });

  it('stands each day on one scale with the goal; an unlogged day is unknown, never zero', () => {
    const model = make(targets);
    expect(model.days.map((d) => d.label)).toEqual(labels);
    expect(model.days[1].share).toBe(1);
    expect(model.days[0].share).toBeCloseTo(2000 / 2600);
    expect(model.days[2].share).toBeNull();
    expect(model.goal).toBeCloseTo(2200 / 2600);
    expect(model.gauges).toHaveLength(3);
  });

  it('is offered only once something in the week was eaten', () => {
    expect(weekShareable(report)).toBe(true);
    expect(weekShareable(weekReport([], '2026-12-07', '2026-12-03'))).toBe(false);
  });
});
