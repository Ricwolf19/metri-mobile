import { beforeEach, describe, expect, it } from '@jest/globals';
import { screen } from '@testing-library/react-native';

import type { FoodLog, Meal, WaterLog } from '@/db/schema';
import { settings } from '@/lib/storage';
import { renderWithProviders } from '@/test/render';

import { DayFoodSummary } from './DayFoodSummary';

const at = new Date(2026, 11, 1, 12);

const entry = (id: string, meal: Meal, name: string, kcal: number, grams: number | null) =>
  ({
    id,
    userId: 'u-1',
    date: '2026-12-01',
    meal,
    foodId: null,
    name,
    grams,
    unitG: null,
    kcal,
    proteinG: 20,
    carbsG: 30,
    fatG: 10,
    fiberG: 2,
    createdAt: at,
    updatedAt: at,
  }) satisfies FoodLog;

const drink = (id: string, ml: number) =>
  ({ id, userId: 'u-1', date: '2026-12-01', ml, createdAt: at, updatedAt: at }) satisfies WaterLog;

/** Today, with no mark: the summary as it read before the marks. */
const DAY = { marks: {}, date: '2026-12-01', today: '2026-12-01' };

describe('DayFoodSummary', () => {
  beforeEach(() => settings.setLocale('en'));

  it('shows every meal that holds food, Other included, its totals, then the water', async () => {
    await renderWithProviders(
      <DayFoodSummary
        entries={[
          entry('1', 'breakfast', 'Oats', 230, 60),
          entry('2', 'other', 'Whey shake', 120, null),
          entry('3', 'breakfast', 'Milk', 150, 250),
        ]}
        drinks={[drink('w1', 500), drink('w2', 750)]}
        {...DAY}
      />,
    );
    expect(screen.getByText('500 kcal · 3 entries')).toBeTruthy();
    expect(screen.getByText('Breakfast')).toBeTruthy();
    expect(screen.getByText('380 kcal')).toBeTruthy();
    expect(screen.getByText('Other')).toBeTruthy();
    expect(screen.getByText('Whey shake')).toBeTruthy();
    expect(screen.getByText('Oats · 60 g')).toBeTruthy();
    // A meal with nothing in it takes no room.
    expect(screen.queryByText('Lunch')).toBeNull();
    expect(screen.getByText('Water')).toBeTruthy();
    expect(screen.getByText('1.25 L')).toBeTruthy();
    // The macros, whole grams: 3 × 20 g protein.
    expect(screen.getByText('60')).toBeTruthy();
  });

  it('counts a single entry in the singular', async () => {
    await renderWithProviders(
      <DayFoodSummary entries={[entry('1', 'lunch', 'Rice', 195, 150)]} drinks={[]} {...DAY} />,
    );
    expect(screen.getByText('195 kcal · 1 entry')).toBeTruthy();
  });

  it('says a day of water alone has no food', async () => {
    await renderWithProviders(<DayFoodSummary entries={[]} drinks={[drink('w1', 250)]} {...DAY} />);
    expect(screen.getByText('No food logged, only water')).toBeTruthy();
    expect(screen.getByText('0.25 L')).toBeTruthy();
  });

  it('draws nothing for a day with nothing logged', async () => {
    await renderWithProviders(<DayFoodSummary entries={[]} drinks={[]} {...DAY} />);
    expect(screen.queryByText('Food')).toBeNull();
  });

  // Owner's call, 2026-12-10: the day sheet says what the metrics make of the day.
  it('says a past day of water alone leaves its food unknown', async () => {
    await renderWithProviders(
      <DayFoodSummary entries={[]} drinks={[drink('w1', 250)]} {...DAY} today="2026-12-02" />,
    );
    expect(
      screen.getByText(
        'Nothing logged: the day reads as unknown and is left out of your averages.',
      ),
    ).toBeTruthy();
  });

  it('lists the entries of a day marked unknown and says it is left out', async () => {
    await renderWithProviders(
      <DayFoodSummary
        entries={[entry('1', 'lunch', 'Rice', 195, 150)]}
        drinks={[]}
        {...DAY}
        marks={{ food: 'unknown', water: 'unknown' }}
      />,
    );
    expect(screen.getByText('195 kcal · 1 entry')).toBeTruthy();
    expect(screen.getByText(/^Marked unknown: its entries stay/)).toBeTruthy();
    expect(screen.getByText('Marked unknown: left out until you clear it.')).toBeTruthy();
  });

  it('shows a fasted day, which has nothing else to show', async () => {
    await renderWithProviders(
      <DayFoodSummary entries={[]} drinks={[]} {...DAY} marks={{ food: 'fasted' }} />,
    );
    expect(screen.getByText('Fasted')).toBeTruthy();
    expect(screen.getByText('Fasted: it counts as a day of 0 kcal.')).toBeTruthy();
  });
});
