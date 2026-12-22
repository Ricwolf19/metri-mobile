import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import AdjustScreen from '@/app/food/adjust/[id]';
import RecipeScreen from '@/app/food/recipe/[id]';
import SavedMealScreen from '@/app/food/saved/[id]';
import { scale } from '@/features/nutrition/diary';
import { FOODS } from '@/features/nutrition/foods.data';
import { SettingKeys, settings, storage } from '@/lib/storage';
import { renderWithProviders } from '@/test/render';

// Screens live in `src/app`, where Expo Router would read a test file as a route: their
// tests sit here. Nothing is written: the repos' writers are the test's.
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default,
);
jest.mock('react-native-gesture-handler/lib/commonjs/RNGestureHandlerModule', () =>
  jest.requireActual('react-native-gesture-handler/lib/commonjs/mocks/mocks'),
);
let mockParams: Record<string, string> = {};
const mockBack = jest.fn();
jest.mock('expo-router', () => ({
  ...jest.requireActual<object>('expo-router'),
  useFocusEffect: () => {},
  useLocalSearchParams: () => mockParams,
  useNavigation: () => ({ addListener: () => () => {} }),
  useRouter: () => ({ back: mockBack, push: () => {} }),
}));
// The staples only: five thousand FNDDS rows would all render in a list Jest never lays out.
jest.mock('@/features/nutrition/fndds.data', () => ({ fnddsRows: () => [] }));
jest.mock('@/features/auth/auth-context', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
jest.mock('@/db/client', () => ({ db: {}, sqlite: {} }));
let mockReads: Record<string, object[]> = {};
jest.mock('@/db/useLiveQuery', () => ({
  useLiveQuery: (query: string) => ({ data: mockReads[query] ?? [] }),
}));
jest.mock('@/features/nutrition/food-log.repo', () => ({
  customFoodsQuery: () => 'custom',
  addMealEntries: (...args: unknown[]) => mockAddMeal(...args),
  replaceEntries: (...args: unknown[]) => mockReplace(...args),
}));
const mockSaveRecipe = jest.fn();
jest.mock('@/features/nutrition/recipes.repo', () => ({
  ...jest.requireActual<object>('@/features/nutrition/recipes.repo'),
  recipeQuery: () => 'recipe',
  recipeItemsQuery: () => 'recipeItems',
  saveRecipe: (...args: unknown[]) => mockSaveRecipe(...args),
  deleteRecipe: () => {},
}));
const mockUpdateMeal = jest.fn();
const mockAddMeal = jest.fn();
const mockReplace = jest.fn();
jest.mock('@/features/nutrition/saved-meals.repo', () => ({
  ...jest.requireActual<object>('@/features/nutrition/saved-meals.repo'),
  savedMealQuery: () => 'saved',
  savedMealItemsQuery: () => 'savedItems',
  updateSavedMeal: (...args: unknown[]) => mockUpdateMeal(...args),
  deleteSavedMeal: () => {},
}));
const mockToast = { success: jest.fn(), error: jest.fn(), info: jest.fn() };
jest.mock('@/components/ui', () => ({
  ...jest.requireActual<object>('@/components/ui'),
  useToast: () => mockToast,
  useUnsavedGuard: () => ({ leave: (go: () => void) => go() }),
}));
jest.mock('@/lib/announce', () => ({ announce: () => {} }));

jest.mock('@/features/nutrition/useDiary', () => ({ usePhaseTargets: () => null }));
jest.mock('@/features/nutrition/online-foods.repo', () => ({ saveOnlineFood: () => {} }));
jest.mock('@/lib/useIsOffline', () => ({ useIsOffline: () => false }));

beforeEach(() => {
  // The ingredient search over metri's own list; a clean base is `FoodLogger.test.tsx`'s.
  storage.set(SettingKeys.builtInFoods, true);
});

const OATS = FOODS.find((f) => f.id === 'oats-raw')!;

describe('a recipe', () => {
  beforeEach(() => {
    settings.setLocale('en');
    mockParams = { id: 'new' };
    mockReads = {};
    jest.clearAllMocks();
  });

  it('is built from weighed ingredients, read per serving, and saved with them', async () => {
    await renderWithProviders(<RecipeScreen />);
    await fireEvent.changeText(screen.getByLabelText('Recipe name'), 'Porridge ');
    await fireEvent.changeText(screen.getByLabelText('Servings'), '2');

    await fireEvent.press(screen.getByRole('button', { name: 'Add an ingredient' }));
    await fireEvent.changeText(screen.getByLabelText('Search for food'), 'oats');
    await waitFor(() => expect(screen.getByText('Oats (dry)')).toBeTruthy());
    await fireEvent.press(screen.getByText('Oats (dry)'));
    // One of its serving to start with, in the household cup that weighs it.
    expect(screen.getByLabelText('Amount').props.value).toBe('1');
    expect(screen.getByRole('button', { name: '1 cup (81 g)', selected: true })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Grams' }));
    expect(screen.getByLabelText('Amount').props.value).toBe('81');
    await fireEvent.changeText(screen.getByLabelText('Amount'), '100');
    await fireEvent.press(screen.getByRole('button', { name: 'Add' }));

    // Two servings of a 100 g pot.
    expect(screen.getByText('50 g of a 100 g dish.')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(mockSaveRecipe).toHaveBeenCalledWith('u1', null, {
      name: 'Porridge',
      servings: 2,
      cookedG: null,
      items: [{ foodId: 'oats-raw', name: 'Oats, dry', grams: 100, unitG: 1, ...scale(OATS, 100) }],
    });
    expect(mockToast.success).toHaveBeenCalledWith(
      'Recipe saved. Find it under My foods, Recipes.',
    );
  });

  // A clean base lists only the lifter's own: an ingredient is a search online away, asked first.
  it('offers the online search for an ingredient while the built-in foods are off', async () => {
    storage.remove(SettingKeys.builtInFoods);
    storage.remove(SettingKeys.onlineFoodSearch);
    await renderWithProviders(<RecipeScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Add an ingredient' }));
    expect(screen.getByText(/^Your list starts clean/)).toBeTruthy();
    expect(screen.queryByText('Oats (dry)')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'See how it works' }));
    expect(await screen.findByRole('switch', { name: 'Search online too' })).toBeTruthy();
  });

  it('adds an ingredient counted in a household portion, its grams from the food', async () => {
    await renderWithProviders(<RecipeScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Add an ingredient' }));
    await fireEvent.changeText(screen.getByLabelText('Search for food'), 'oats');
    await waitFor(() => expect(screen.getByText('Oats (dry)')).toBeTruthy());
    await fireEvent.press(screen.getByText('Oats (dry)'));
    await fireEvent.changeText(screen.getByLabelText('Amount'), '2');
    expect(screen.getByText(/^162 g/)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Add' }));
    expect(screen.getByLabelText('Amount of Oats, dry').props.value).toBe('2');
    expect(screen.getByRole('button', { name: 'Unit for Oats, dry: 1 cup (81 g)' })).toBeTruthy();
  });

  // Owner's call, 2026-12-10: a recipe made for more or fewer people, every ingredient in
  // proportion — and one serving unchanged.
  it('makes more or less: every ingredient, the servings and the cooked weight in proportion', async () => {
    mockParams = { id: 'r-1' };
    mockReads = {
      recipe: [
        { id: 'r-1', userId: 'u1', name: 'Porridge', servings: 2, cookedG: 300, foodId: 'f' },
      ],
      recipeItems: [
        {
          recipeId: 'r-1',
          foodId: 'oats-raw',
          name: 'Oats, dry',
          grams: 162,
          unitG: 81,
          ...scale(OATS, 162),
          orderIndex: 0,
        },
      ],
    };
    await renderWithProviders(<RecipeScreen />);
    expect(screen.getByLabelText('Amount of Oats, dry').props.value).toBe('2');
    expect(screen.getByRole('button', { name: 'Adjust' })).toBeDisabled();
    await fireEvent.changeText(screen.getByLabelText('Servings to make'), '3');
    await fireEvent.press(screen.getByRole('button', { name: 'Adjust' }));
    expect(screen.getByLabelText('Amount of Oats, dry').props.value).toBe('3');
    // Each rescaled from its own snapshot, its unit kept.
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(mockSaveRecipe).toHaveBeenCalledWith('u1', expect.anything(), {
      name: 'Porridge',
      servings: 3,
      cookedG: 450,
      items: [expect.objectContaining({ grams: 243, unitG: 81, kcal: 921 })],
    });
  });

  // A recipe is logged through its own food, which cannot be one of its ingredients.
  it("never offers the recipe's own food as an ingredient", async () => {
    const own = (id: string, name: string) => ({
      id,
      userId: 'u1',
      name,
      servingG: 150,
      kcal: 100,
      proteinG: 4,
      carbsG: 18,
      fatG: 2,
      fiberG: 2,
    });
    mockParams = { id: 'r-1' };
    mockReads = {
      recipe: [
        { id: 'r-1', userId: 'u1', name: 'Porridge', servings: 2, cookedG: null, foodId: 'f-1' },
      ],
      recipeItems: [],
      custom: [own('f-1', 'Porridge'), own('f-2', 'Porridge pancakes')],
    };
    await renderWithProviders(<RecipeScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Add an ingredient' }));
    await fireEvent.changeText(screen.getByLabelText('Search for food'), 'porridge');
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /^Porridge pancakes, / })).toBeTruthy(),
    );
    expect(screen.queryByRole('button', { name: /^Porridge, / })).toBeNull();
  });

  it('saves nothing without an ingredient', async () => {
    await renderWithProviders(<RecipeScreen />);
    await fireEvent.changeText(screen.getByLabelText('Recipe name'), 'Porridge');
    expect(screen.getByText('No ingredients yet.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  });

  it('says so when the recipe is gone', async () => {
    mockParams = { id: 'r-gone' };
    await renderWithProviders(<RecipeScreen />);
    expect(screen.getByText('That recipe is no longer here. It was deleted.')).toBeTruthy();
  });
});

describe('a saved meal', () => {
  const ITEMS = [
    {
      savedMealId: 'm-1',
      foodId: 'oats-raw',
      name: 'Oats',
      grams: 60,
      kcal: 228,
      proteinG: 10,
      carbsG: 40,
      fatG: 4,
      fiberG: 6,
      orderIndex: 0,
    },
    {
      savedMealId: 'm-1',
      foodId: null,
      name: 'Coffee',
      grams: null,
      kcal: 5,
      proteinG: 0,
      carbsG: 0,
      fatG: 0,
      fiberG: 0,
      orderIndex: 1,
    },
  ];

  beforeEach(() => {
    settings.setLocale('en');
    mockParams = { id: 'm-1', date: '2026-12-02', meal: 'breakfast' };
    mockReads = { saved: [{ id: 'm-1', userId: 'u1', name: 'Usual' }], savedItems: ITEMS };
    jest.clearAllMocks();
  });

  it('changes an amount and drops a food, then saves the meal whole', async () => {
    await renderWithProviders(<SavedMealScreen />);
    await fireEvent.changeText(screen.getByLabelText('Amount of Oats, dry'), '90');
    await fireEvent.press(screen.getByRole('button', { name: 'Remove Coffee' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(mockUpdateMeal).toHaveBeenCalledWith('u1', 'm-1', 'Usual', [
      expect.objectContaining({ foodId: 'oats-raw', grams: 90, kcal: 342 }),
    ]);
  });

  it('logs what it shows to the meal it was opened for', async () => {
    await renderWithProviders(<SavedMealScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Add to Breakfast' }));
    expect(mockAddMeal).toHaveBeenCalledWith('u1', {
      date: '2026-12-02',
      meal: 'breakfast',
      items: [
        expect.objectContaining({ name: 'Oats', grams: 60, kcal: 228 }),
        expect.objectContaining({ name: 'Coffee', grams: null, kcal: 5 }),
      ],
    });
    expect(mockToast.success).toHaveBeenCalledWith('Added to Breakfast.');
    expect(mockBack).toHaveBeenCalled();
  });

  // Owner's call, 2026-12-10: a meal eaten at 1.5 of itself, every food in proportion.
  it('logs as many portions of it as were eaten, every food in proportion', async () => {
    await renderWithProviders(<SavedMealScreen />);
    await fireEvent.changeText(screen.getByLabelText('Portions to add'), '1.5');
    await fireEvent.press(screen.getByRole('button', { name: 'Add to Breakfast' }));
    expect(mockAddMeal).toHaveBeenCalledWith('u1', {
      date: '2026-12-02',
      meal: 'breakfast',
      items: [
        expect.objectContaining({ name: 'Oats', grams: 90, kcal: 342 }),
        expect.objectContaining({ name: 'Coffee', grams: null, kcal: 8 }),
      ],
    });
  });

  it('logs nothing at a number of portions that is none', async () => {
    await renderWithProviders(<SavedMealScreen />);
    await fireEvent.changeText(screen.getByLabelText('Portions to add'), '0');
    expect(screen.getByRole('button', { name: 'Add to Breakfast' })).toBeDisabled();
  });

  // Two cups saved stay two cups: a new amount is counted in them, its grams the food's.
  it('changes a food counted in a household portion in that portion', async () => {
    mockReads.savedItems = [{ ...ITEMS[0], grams: 162, unitG: 81 }];
    await renderWithProviders(<SavedMealScreen />);
    expect(screen.getByLabelText('Amount of Oats, dry').props.value).toBe('2');
    await fireEvent.changeText(screen.getByLabelText('Amount of Oats, dry'), '3');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(mockUpdateMeal).toHaveBeenCalledWith('u1', 'm-1', 'Usual', [
      expect.objectContaining({ grams: 243, unitG: 81 }),
    ]);
  });

  // A double tap, or a second press before the screen is gone, logged the meal twice.
  it('logs it once however often the button is pressed', async () => {
    await renderWithProviders(<SavedMealScreen />);
    const add = screen.getByRole('button', { name: 'Add to Breakfast' });
    await fireEvent.press(add);
    await fireEvent.press(add);
    expect(mockAddMeal).toHaveBeenCalledTimes(1);
    expect(mockToast.success).toHaveBeenCalledTimes(1);
  });
});

// Owner: "I ate that recipe with more turkey and no potatoes". The recipe stays as it is.
describe('a recipe eaten differently', () => {
  const item = (name: string, grams: number, kcal: number, unitG: number | null = null) => ({
    id: name,
    recipeId: 'r1',
    foodId: null,
    name,
    grams,
    unitG,
    kcal,
    proteinG: 0,
    carbsG: 0,
    fatG: 0,
    fiberG: 0,
  });
  const press = (name: string | RegExp) => fireEvent.press(screen.getByRole('button', { name }));

  beforeEach(() => {
    settings.setLocale('en');
    jest.clearAllMocks();
    // A 400 g pot; 200 g of it were eaten.
    mockReads = {
      recipe: [{ id: 'r1', name: 'Turkey bowl', servings: 2, cookedG: null, foodId: 'f1' }],
      recipeItems: [item('Turkey', 200, 230), item('Potatoes', 200, 150)],
    };
    mockParams = { id: 'r1', date: '2026-12-21', meal: 'lunch', grams: '200' };
  });

  it("starts from the amount eaten, and replaces the entry with this time's ingredients", async () => {
    mockParams = { ...mockParams, entries: 'e1,e2' };
    await renderWithProviders(<AdjustScreen />);
    const turkey = screen.getByLabelText('Amount of Turkey');
    expect(turkey.props.value).toBe('100');
    await fireEvent.changeText(turkey, '180');
    await press('Remove Potatoes');
    await press('Update Lunch');
    expect(mockReplace).toHaveBeenCalledTimes(1);
    const [userId, ids, to, lines] = mockReplace.mock.calls[0] as [
      string,
      string[],
      object,
      object[],
    ];
    expect([userId, ids, to]).toEqual(['u1', ['e1', 'e2'], { date: '2026-12-21', meal: 'lunch' }]);
    expect(lines).toEqual([expect.objectContaining({ name: 'Turkey', grams: 180, kcal: 207 })]);
    expect(mockSaveRecipe).not.toHaveBeenCalled();
    expect(mockBack).toHaveBeenCalledTimes(1);
  });

  it('logs a dish not logged yet as its ingredients, once', async () => {
    await renderWithProviders(<AdjustScreen />);
    await press('Add to Lunch');
    await press('Add to Lunch');
    expect(mockReplace).not.toHaveBeenCalled();
    expect(mockAddMeal).toHaveBeenCalledTimes(1);
    expect(mockAddMeal.mock.calls[0][1]).toMatchObject({
      date: '2026-12-21',
      meal: 'lunch',
      items: [
        { name: 'Turkey', grams: 100, kcal: 115 },
        { name: 'Potatoes', grams: 100, kcal: 75 },
      ],
    });
  });

  it('says so when the recipe is gone', async () => {
    mockReads = {};
    await renderWithProviders(<AdjustScreen />);
    expect(screen.getByText('That recipe is no longer here. It was deleted.')).toBeTruthy();
  });
});
