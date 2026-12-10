import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, screen } from '@testing-library/react-native';

import type { Meal } from '@/db/schema';
import { MEALS, type Totals } from '@/features/nutrition/diary';
import { settings } from '@/lib/storage';
import { renderWithProviders } from '@/test/render';

import { FoodTodayCard } from './FoodTodayCard';

const entry = (kcal: number): Totals => ({ kcal, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0 });

/** Every meal empty, then the ones given. */
const diary = (filled: Partial<Record<Meal, Totals[]>> = {}) =>
  Object.fromEntries(MEALS.map((meal) => [meal, filled[meal] ?? []])) as Record<Meal, Totals[]>;

describe("Home's food card", () => {
  beforeEach(() => settings.setLocale('en'));

  // A meal the diary gains (an "Other") gets its button without touching Home.
  it('offers one button per meal of the diary, each opening that meal', async () => {
    const onAdd = jest.fn<(meal: Meal) => void>();
    await renderWithProviders(
      <FoodTodayCard meals={diary()} targetKcal={2000} onAdd={onAdd} onSetTarget={jest.fn()} />,
    );
    const buttons = screen.getAllByRole('button', { name: /^Add to / });
    expect(buttons).toHaveLength(MEALS.length);
    await fireEvent.press(screen.getByRole('button', { name: 'Add to Lunch' }));
    expect(onAdd).toHaveBeenCalledWith('lunch');
  });

  it("weighs the day's calories against the phase's target", async () => {
    await renderWithProviders(
      <FoodTodayCard
        meals={diary({ breakfast: [entry(400), entry(150)], dinner: [entry(700)] })}
        targetKcal={2300}
        onAdd={jest.fn()}
        onSetTarget={jest.fn()}
      />,
    );
    expect(screen.getByText('1,250')).toBeTruthy();
    expect(screen.getByText('/ 2,300 kcal')).toBeTruthy();
    expect(screen.getByText('1,050 kcal left')).toBeTruthy();
    // A meal says what it holds, and so does its button to a screen reader.
    expect(screen.getByText('550 kcal')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Add to Breakfast. 550 kcal logged' })).toBeTruthy();
  });

  it('says how far over without a word of failure', async () => {
    await renderWithProviders(
      <FoodTodayCard
        meals={diary({ snack: [entry(2500)] })}
        targetKcal={2300}
        onAdd={jest.fn()}
        onSetTarget={jest.fn()}
      />,
    );
    expect(screen.getByText('200 kcal over')).toBeTruthy();
  });

  // Owner's call, 2026-12-10: a day marked unknown is never weighed against the target.
  it('weighs a day marked unknown against nothing, and says so', async () => {
    await renderWithProviders(
      <FoodTodayCard
        meals={diary({ snack: [entry(2500)] })}
        targetKcal={2300}
        onAdd={jest.fn()}
        onSetTarget={jest.fn()}
        mark="unknown"
      />,
    );
    expect(screen.getByText('Marked unknown')).toBeTruthy();
    expect(screen.queryByText('200 kcal over')).toBeNull();
    expect(screen.queryByText('/ 2,300 kcal')).toBeNull();
    expect(screen.queryByText('Set a target')).toBeNull();
  });

  // `day-marks.ts`: a fast found beside food (a synced or older write) reads as logged.
  it('says "Fasted" only on a day with nothing logged', async () => {
    const card = (meals: Record<Meal, Totals[]>) => (
      <FoodTodayCard
        meals={meals}
        targetKcal={2300}
        onAdd={jest.fn()}
        onSetTarget={jest.fn()}
        mark="fasted"
      />
    );
    const { rerender } = await renderWithProviders(card(diary()));
    expect(screen.getByText('Fasted')).toBeTruthy();

    await rerender(card(diary({ lunch: [entry(800)] })));
    expect(screen.queryByText('Fasted')).toBeNull();
    expect(screen.getByText('1,500 kcal left')).toBeTruthy();
  });

  it('with no phase, shows the day alone and the way to a target', async () => {
    const onSetTarget = jest.fn();
    await renderWithProviders(
      <FoodTodayCard
        meals={diary({ lunch: [entry(600)] })}
        targetKcal={null}
        onAdd={jest.fn()}
        onSetTarget={onSetTarget}
      />,
    );
    expect(screen.getByText('600')).toBeTruthy();
    expect(screen.getByText('kcal')).toBeTruthy();
    await fireEvent.press(screen.getByRole('link', { name: 'Set a target' }));
    expect(onSetTarget).toHaveBeenCalledTimes(1);
  });
});
