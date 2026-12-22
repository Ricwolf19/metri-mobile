import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { settings } from '@/lib/storage';
import { renderWithProviders } from '@/test/render';

import { MealTextSheet } from './MealTextSheet';

jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default,
);
// Sheets over sheets: the gesture handler's native module is not registered under Jest.
jest.mock('react-native-gesture-handler/lib/commonjs/RNGestureHandlerModule', () =>
  jest.requireActual('react-native-gesture-handler/lib/commonjs/mocks/mocks'),
);
// A catalogue of its own: the drafts are tested on what the sheet does, not on the shipped data.
// The FNDDS set stays out (a FlashList renders every row under Jest); the staples below stand in.
jest.mock('../fndds.data', () => ({ fnddsRows: () => [] }));
jest.mock('../foods.data', () => {
  const food = (id: string, en: string, servingG: number, kcal: number) => ({
    id,
    fdcId: 0,
    en,
    es: en,
    category: 'other',
    kcal,
    proteinG: 10,
    carbsG: 10,
    fatG: 2,
    fiberG: 1,
    servingG,
  });
  return {
    FOODS: [
      food('egg', 'Egg, whole', 50, 143),
      food('egg-white', 'Egg white', 33, 52),
      food('banana', 'Banana', 118, 89),
      food('milk', 'Whole milk', 244, 61),
    ],
  };
});
let mockGoal: { targetKcal: number; proteinG: number; carbsG: number; fatG: number }[] = [];
jest.mock('@/db/useLiveQuery', () => ({
  useLiveQuery: (query: string) => ({ data: query === 'goal' ? mockGoal : [] }),
}));
jest.mock('@/db/client', () => ({ db: {}, sqlite: {} }));
// The detail's star and its recipe link read tables this test does not hold.
jest.mock('@/features/nutrition/favorites.repo', () => ({
  favoriteQuery: () => 'star',
  setFavorite: () => {},
}));
jest.mock('@/features/nutrition/recipes.repo', () => ({ recipeForFoodQuery: () => 'recipeFor' }));
jest.mock('@/features/body/body-goals.repo', () => ({ activeGoalQuery: () => 'goal' }));
const mockAddMeal = jest.fn();
jest.mock('../food-log.repo', () => ({
  customFoodsQuery: () => 'custom',
  customFoodQuery: () => 'own',
  addMealEntries: (...args: unknown[]) => mockAddMeal(...args),
}));
const mockAnnounce = jest.fn();
jest.mock('@/lib/announce', () => ({ announce: (m: string) => mockAnnounce(m) }));

const onLogged = jest.fn();

const render = () =>
  renderWithProviders(
    <MealTextSheet
      visible
      onClose={jest.fn()}
      userId="u-1"
      date="2026-12-02"
      meal="lunch"
      onLogged={onLogged}
      onLeave={jest.fn()}
    />,
  );

const describeMeal = (text: string) =>
  fireEvent.changeText(screen.getByLabelText('What did you eat?'), text);

describe('MealTextSheet', () => {
  beforeEach(() => {
    settings.setLocale('en');
    jest.clearAllMocks();
    mockGoal = [];
  });

  it('reads the words into drafts, and says what it could not find', async () => {
    await render();
    expect(screen.getByText(/tap the keyboard's mic to say it/)).toBeTruthy();
    await describeMeal('2 eggs, pizza');
    expect(screen.getByText('Egg (whole)')).toBeTruthy();
    expect(screen.getByText('2 servings (100 g)')).toBeTruthy();
    expect(screen.getByText('143 kcal')).toBeTruthy();
    expect(screen.getByText('“pizza”')).toBeTruthy();
    expect(screen.getByText('Not found')).toBeTruthy();
    expect(screen.getByText(/What was not found is left out/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Add 1 food to Lunch' })).toBeEnabled();
  });

  it('adds every matched draft in one write, once, however often it is tapped', async () => {
    await render();
    await describeMeal('2 eggs and a banana, pizza');
    const add = screen.getByRole('button', { name: 'Add 2 foods to Lunch' });
    await fireEvent.press(add);
    await fireEvent.press(add);
    await waitFor(() => expect(onLogged).toHaveBeenCalledTimes(1));
    expect(mockAddMeal).toHaveBeenCalledTimes(1);
    expect(mockAddMeal).toHaveBeenCalledWith('u-1', {
      date: '2026-12-02',
      meal: 'lunch',
      items: [
        expect.objectContaining({ foodId: 'egg', name: 'Egg, whole', grams: 100, kcal: 143 }),
        expect.objectContaining({ foodId: 'banana', name: 'Banana', grams: 118, kcal: 105 }),
      ],
    });
    expect(mockAnnounce).toHaveBeenCalledWith('2 foods added to Lunch.');
  });

  it('adds nothing while nothing was found', async () => {
    await render();
    await describeMeal('pizza');
    expect(screen.getByRole('button', { name: 'Add to Lunch' })).toBeDisabled();
  });

  it('searches for what it could not find, with those words', async () => {
    await render();
    await describeMeal('2 eggs, pizza');
    await fireEvent.press(screen.getByRole('button', { name: 'Search for it: “pizza”' }));
    const search = screen.getByLabelText('Search for food');
    expect(search.props.value).toBe('pizza');
    expect(screen.getByText(/Nothing matches/)).toBeTruthy();
    await fireEvent.changeText(search, 'bananas');
    await fireEvent.press(await screen.findByRole('button', { name: /^Banana/ }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Add 2 foods to Lunch' })).toBeTruthy(),
    );
  });

  it('swaps a match for another food', async () => {
    await render();
    await describeMeal('egg');
    await fireEvent.press(
      screen.getByRole('button', {
        name: 'Egg, whole, 1 serving (50 g), 72 kcal. Pick another food',
      }),
    );
    // The match is checked, its alternatives under it.
    expect(screen.getByRole('button', { name: /^Egg \(whole\)/, selected: true })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: /^Egg white/ }));
    await waitFor(() => expect(screen.getByText('17 kcal')).toBeTruthy());
  });

  it("changes a draft's amount in the food's detail", async () => {
    await render();
    await describeMeal('2 eggs');
    await fireEvent.press(
      screen.getByRole('button', { name: '2 servings (100 g). Change the amount' }),
    );
    await fireEvent.press(screen.getByRole('radio', { name: 'Grams' }));
    await fireEvent.changeText(screen.getByLabelText('Amount'), '150');
    await fireEvent.press(screen.getByRole('button', { name: 'Use this amount' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: '150 g. Change the amount' })).toBeTruthy(),
    );
    expect(mockAddMeal).not.toHaveBeenCalled();
  });
});
