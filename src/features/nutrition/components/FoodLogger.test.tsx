import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { SettingKeys, settings, storage } from '@/lib/storage';
import { renderWithProviders } from '@/test/render';

import { FoodLogger } from './FoodLogger';

jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default,
);
// The meal picker and the detail are sheets: the gesture handler's native module is not
// registered under Jest, so its own mock stands in (as in Sheet.test).
jest.mock('react-native-gesture-handler/lib/commonjs/RNGestureHandlerModule', () =>
  jest.requireActual('react-native-gesture-handler/lib/commonjs/mocks/mocks'),
);
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  return {
    ...jest.requireActual<object>('expo-router'),
    useFocusEffect: (effect: () => void | (() => void)) => useEffect(effect, [effect]),
    useRouter: () => ({ back: () => {}, push: () => {} }),
  };
});
// The picker's reads are stubbed: the phase's targets, the lifter's own foods, the history,
// the stars, the recipes and the saved meals.
let mockGoal: { targetKcal: number; proteinG: number; carbsG: number; fatG: number }[] = [];
let mockReads: Record<string, object[]> = {};
jest.mock('@/db/useLiveQuery', () => ({
  useLiveQuery: (query: string) => ({
    data: query === 'goal' ? mockGoal : query === 'recent' ? mockRecent : (mockReads[query] ?? []),
  }),
}));
jest.mock('@/db/client', () => ({ db: {}, sqlite: {} }));
jest.mock('@/features/body/body-goals.repo', () => ({ activeGoalQuery: () => 'goal' }));
let mockRecent: { foodId: string; grams: number }[] = [];
const mockAdd = jest.fn();
const mockLog = jest.fn((..._args: unknown[]) => ({ joined: false }));
const mockAddMeal = jest.fn();
jest.mock('../food-log.repo', () => ({
  customFoodsQuery: () => 'custom',
  customFoodQuery: () => 'own',
  recentEntriesQuery: () => 'recent',
  addEntry: (...args: unknown[]) => mockAdd(...args),
  logFood: (...args: unknown[]) => mockLog(...args),
  addMealEntries: (...args: unknown[]) => mockAddMeal(...args),
  saveEntry: () => {},
  updateEntry: () => {},
  removeEntry: () => {},
}));
// The staples only: five thousand FNDDS rows would all render in a list Jest never lays out
// (the search over them is `catalog.test.ts`'s).
jest.mock('../fndds.data', () => ({ fnddsRows: () => [] }));
// Where an own food came from (the online search's link): none here. The online search itself
// is `OnlineFoodResults.test.tsx`'s; its invite is all a search shows here.
jest.mock('../online-foods.repo', () => ({
  foodSourceQuery: () => 'origin',
  saveOnlineFood: () => {},
}));
jest.mock('@/lib/useIsOffline', () => ({ useIsOffline: () => false }));
// A pick from the online search toasts; nothing here picks one.
jest.mock('@/components/ui', () => ({
  ...jest.requireActual<object>('@/components/ui'),
  useToast: () => ({ success: jest.fn(), error: jest.fn(), info: jest.fn() }),
}));
jest.mock('../favorites.repo', () => ({
  favoritesQuery: () => 'stars',
  favoriteQuery: () => 'star',
  setFavorite: () => {},
}));
jest.mock('../recipes.repo', () => ({
  recipesQuery: () => 'recipes',
  recipeForFoodQuery: () => 'recipeFor',
}));
jest.mock('../saved-meals.repo', () => ({
  savedMealsQuery: () => 'saved',
  savedMealItemsQuery: () => 'savedItems',
  lineOf: ({
    foodId,
    name,
    grams,
    kcal,
    proteinG,
    carbsG,
    fatG,
    fiberG,
  }: Record<string, unknown>) => ({
    foodId,
    name,
    grams,
    kcal,
    proteinG,
    carbsG,
    fatG,
    fiberG,
  }),
}));
const mockAnnounce = jest.fn();
jest.mock('@/lib/announce', () => ({ announce: (m: string) => mockAnnounce(m) }));
// The bundled Open Food Facts extract, cut down to one product.
jest.mock('../packaged.data', () => ({
  packagedRows: () => [
    '7501030467090|Pan Bimbo cero|Bimbo|610 g|55.5||203|10.7|36.9|1.7|6.1|4.2|0.4|176',
  ],
}));

// The list itself, with its scroll position read through its ref.
const mockScrollToOffset = jest.fn();
// What the list was last told, its anchoring included.
const mockListProps = jest.fn<(props: Record<string, unknown>) => void>();
jest.mock('@shopify/flash-list', () => {
  const actual = jest.requireActual<typeof import('@shopify/flash-list')>('@shopify/flash-list');
  const { createElement, useImperativeHandle } =
    jest.requireActual<typeof import('react')>('react');
  const FlashList = ({ ref, ...props }: { ref?: React.Ref<unknown> }) => {
    useImperativeHandle(ref, () => ({ scrollToOffset: mockScrollToOffset }));
    mockListProps(props);
    return createElement(actual.FlashList as React.ComponentType<object>, props);
  };
  return { ...actual, FlashList };
});

const PHASE = { targetKcal: 2000, proteinG: 150, carbsG: 200, fatG: 60 };

const mockLeave = jest.fn();
const render = () =>
  renderWithProviders(
    <FoodLogger
      userId="u-1"
      date="2026-12-02"
      initialMeal="lunch"
      onDone={jest.fn()}
      onLeave={mockLeave}
    />,
  );

const OWN = (id: string, name: string) => ({
  id,
  userId: 'u-1',
  name,
  kcal: 120,
  proteinG: 10,
  carbsG: 5,
  fatG: 6,
  fiberG: 1,
  servingG: 200,
  createdAt: new Date(0),
  updatedAt: new Date(0),
});

describe('FoodLogger', () => {
  beforeEach(() => {
    settings.setLocale('en');
    // metri's own list, asked for: what a clean base lists is its own block below.
    storage.set(SettingKeys.builtInFoods, true);
    jest.clearAllMocks();
    mockGoal = [PHASE];
    mockRecent = [{ foodId: 'rice-white-cooked', grams: 200 }];
    mockReads = {};
  });

  it('lists what was logged before, at the amount it was, with its share of the target', async () => {
    await render();
    expect(screen.getByText('White rice (cooked)')).toBeTruthy();
    expect(screen.getByText('200 g')).toBeTruthy();
    // 130 kcal per 100 g; 260 of 2,000 kcal.
    expect(screen.getByText('260 kcal (13%)')).toBeTruthy();
  });

  it('writes no share at all with no phase to measure against', async () => {
    mockGoal = [];
    await render();
    expect(screen.getByText('260 kcal')).toBeTruthy();
    expect(screen.queryByText(/%/)).toBeNull();
  });

  it("cycles a row's amounts with its ▾", async () => {
    await render();
    await fireEvent.press(screen.getByRole('button', { name: '200 g. Show another amount' }));
    // The serving weighs what a cup does, so it reads as the cup.
    expect(screen.getByText('1 cup (158 g)')).toBeTruthy();
    expect(screen.getByText('205 kcal (10%)')).toBeTruthy();
    await fireEvent.press(
      screen.getByRole('button', { name: '1 cup (158 g). Show another amount' }),
    );
    expect(screen.getByText('1 cup, cooked (163 g)')).toBeTruthy();
    await fireEvent.press(
      screen.getByRole('button', { name: '1 cup, cooked (163 g). Show another amount' }),
    );
    expect(screen.getByText('100 g')).toBeTruthy();
  });

  it("logs the row's amount with its +, to the meal in the header", async () => {
    await render();
    await fireEvent.press(screen.getByRole('button', { name: 'Log 200 g of White rice, cooked' }));
    // 200 g is no portion of it: counted in grams.
    expect(mockLog).toHaveBeenCalledWith(
      'u-1',
      { date: '2026-12-02', meal: 'lunch' },
      expect.objectContaining({ id: 'rice-white-cooked', name: 'White rice, cooked' }),
      200,
      1,
    );
    expect(mockAnnounce).toHaveBeenCalledWith('Added to Lunch.');
  });

  // Owner's report, 2026-12-10: a second + of the same food in the same unit grows the entry
  // the meal holds, and says so.
  it("logs a portion's + in that portion, and says when it joined the entry already there", async () => {
    mockLog.mockReturnValueOnce({ joined: true });
    await render();
    await fireEvent.press(screen.getByRole('button', { name: '200 g. Show another amount' }));
    await fireEvent.press(
      screen.getByRole('button', { name: 'Log 1 cup (158 g) of White rice, cooked' }),
    );
    expect(mockLog).toHaveBeenCalledWith(
      'u-1',
      { date: '2026-12-02', meal: 'lunch' },
      expect.objectContaining({ id: 'rice-white-cooked' }),
      158,
      158,
    );
    expect(mockAnnounce).toHaveBeenCalledWith('Added to the White rice, cooked already in Lunch.');
  });

  // History was read once when the sheet opened: what the + had just logged never showed.
  it('shows in History what was just logged, the sheet still open', async () => {
    mockLog.mockImplementationOnce(() => {
      // The write, as the live read sees it next.
      mockRecent = [{ foodId: 'banana', grams: 126 }, ...mockRecent];
      return { joined: false };
    });
    await render();
    expect(screen.queryByText('Banana')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Log 200 g of White rice, cooked' }));
    expect(screen.getByText('Banana')).toBeTruthy();
  });

  it('switches the meal the entries go to', async () => {
    await render();
    await fireEvent.press(screen.getByRole('button', { name: 'Adding to Lunch. Change the meal' }));
    await fireEvent.press(screen.getByText('Dinner'));
    await fireEvent.press(screen.getByRole('button', { name: 'Log 200 g of White rice, cooked' }));
    expect(mockLog).toHaveBeenCalledWith(
      'u-1',
      { date: '2026-12-02', meal: 'dinner' },
      expect.anything(),
      200,
      1,
    );
  });

  // History holds only what was eaten before: a typed word looks through everything.
  it('searches the catalogue once a word is typed', async () => {
    await render();
    await fireEvent.changeText(screen.getByLabelText('Search for food'), 'banana');
    expect(screen.getByRole('radio', { name: 'Search', checked: true })).toBeTruthy();
    expect(screen.getByText('Banana')).toBeTruthy();
    expect(screen.queryByText('White rice (cooked)')).toBeNull();
    // The catalogue offers its serving first.
    expect(screen.getByText('1 serving (126 g)')).toBeTruthy();
    // The next word lands after a pause in the typing.
    await fireEvent.changeText(screen.getByLabelText('Search for food'), 'oats');
    await waitFor(() => expect(screen.getByText('Oats (dry)')).toBeTruthy());
    expect(screen.queryByText('Banana')).toBeNull();
  });

  // Owner's call, 2026-12-10: a list scrolled down kept its place under a new word, so the
  // first results of the new search were out of sight.
  it('starts every new search, tab and chip at the top of the list', async () => {
    await render();
    const scrolls = () => mockScrollToOffset.mock.calls.length;
    const before = scrolls();
    await fireEvent.changeText(screen.getByLabelText('Search for food'), 'banana');
    await waitFor(() => expect(scrolls()).toBeGreaterThan(before));
    expect(mockScrollToOffset).toHaveBeenLastCalledWith({ offset: 0, animated: false });

    const typed = scrolls();
    await fireEvent.press(screen.getByRole('radio', { name: 'My foods' }));
    expect(scrolls()).toBeGreaterThan(typed);
    const onMine = scrolls();
    await fireEvent.press(screen.getByRole('button', { name: 'Recipes' }));
    expect(scrolls()).toBeGreaterThan(onMine);

    await fireEvent.press(screen.getByRole('radio', { name: 'Search' }));
    const onSearch = scrolls();
    await fireEvent.press(screen.getByRole('button', { name: 'Catalogue' }));
    expect(scrolls()).toBeGreaterThan(onSearch);
  });

  // Owner's report, 2026-12-21: the reset above ran, and the list still opened mid-list —
  // FlashList v2 anchors to the row that topped the viewport (`maintainVisibleContentPosition`,
  // on by default), and a narrower search keeps that row, so it scrolled back to it.
  it('keeps the list from anchoring to the row it showed before, so the reset holds', async () => {
    await render();
    await fireEvent.changeText(screen.getByLabelText('Search for food'), 'banana');
    expect(mockListProps.mock.lastCall?.[0].maintainVisibleContentPosition).toEqual({
      disabled: true,
    });
  });

  // Owner's request, 2026-12-21: the sources explicit and quick to filter.
  describe('by source', () => {
    beforeEach(() => {
      mockRecent = [];
      mockReads = {
        custom: [OWN('f-ban', 'Banana bread')],
        saved: [{ id: 'm-1', userId: 'u-1', name: 'Banana smoothie' }],
        savedItems: [
          {
            savedMealId: 'm-1',
            foodId: 'banana',
            name: 'Banana',
            grams: 126,
            kcal: 112,
            proteinG: 1,
            carbsG: 29,
            fatG: 0,
            fiberG: 3,
          },
        ],
      };
    });

    const search = async (words: string) => {
      await render();
      await fireEvent.changeText(screen.getByLabelText('Search for food'), words);
      await waitFor(() => expect(screen.queryAllByText(/Banana/).length).toBeGreaterThan(0));
    };

    it('lists every source on All, each row saying where it comes from', async () => {
      await search('banana');
      expect(screen.getByRole('button', { name: 'All', selected: true })).toBeTruthy();
      expect(screen.getByRole('button', { name: /^Banana smoothie, .*Saved meal$/ })).toBeTruthy();
      expect(screen.getByRole('button', { name: /^Banana bread, .*Mine$/ })).toBeTruthy();
      expect(screen.getByRole('button', { name: /^Banana, .*Catalogue$/ })).toBeTruthy();
      // The word is drawn beside its glyph, never a colour alone (the row's name speaks it).
      const drawn = (word: string) =>
        screen.getAllByText(word, { includeHiddenElements: true }).length;
      expect(drawn('Catalogue')).toBeGreaterThan(1);
      expect(drawn('Saved meal')).toBe(1);
    });

    it("narrows to the catalogue, or to the lifter's own foods and meals", async () => {
      await search('banana');
      await fireEvent.press(screen.getByRole('button', { name: 'Catalogue' }));
      expect(screen.getByRole('button', { name: /^Banana, .*Catalogue$/ })).toBeTruthy();
      expect(screen.queryByRole('button', { name: /^Banana bread, / })).toBeNull();
      expect(screen.queryByRole('button', { name: /^Banana smoothie, / })).toBeNull();

      await fireEvent.press(screen.getByRole('button', { name: 'Mine' }));
      expect(screen.getByRole('button', { name: /^Banana bread, / })).toBeTruthy();
      expect(screen.getByRole('button', { name: /^Banana smoothie, / })).toBeTruthy();
      expect(screen.queryByRole('button', { name: /^Banana, / })).toBeNull();
    });

    it('says none of the own foods match, and offers to create it', async () => {
      await search('banana');
      await fireEvent.press(screen.getByRole('button', { name: 'Mine' }));
      await fireEvent.changeText(screen.getByLabelText('Search for food'), 'quinoa');
      expect(
        await screen.findByText(/^None of your foods match “quinoa”/, {}, { timeout: 2000 }),
      ).toBeTruthy();
      await fireEvent.press(screen.getByRole('button', { name: 'Create it' }));
      expect(mockLeave).toHaveBeenCalledWith('/food/new');
    });

    it('shows the online search alone on Online, inviting while it was never decided', async () => {
      await search('banana');
      await fireEvent.press(screen.getByRole('button', { name: 'Online' }));
      expect(screen.queryByRole('button', { name: /^Banana, / })).toBeNull();
      expect(screen.getByRole('button', { name: 'See how it works' })).toBeTruthy();
    });
  });

  // Owner: a diary starts with the lifter's own foods alone, the rest searched online or imported.
  describe('on a clean base', () => {
    beforeEach(() => {
      storage.remove(SettingKeys.builtInFoods);
      storage.remove(SettingKeys.onlineFoodSearch);
      mockRecent = [];
    });

    it('lists nothing of its own, and says every way to fill it', async () => {
      await render();
      expect(screen.getByText(/^Your list starts clean/)).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'Catalogue' })).toBeNull();
      expect(screen.queryByRole('button', { name: 'Meal ideas' })).toBeNull();
      // The online search invites; nothing is asked until it is on.
      expect(screen.getByRole('button', { name: 'See how it works' })).toBeTruthy();
      expect(screen.getByRole('button', { name: 'New food' })).toBeTruthy();
    });

    it("finds only the lifter's own, until the built-in foods are listed", async () => {
      mockReads = { custom: [OWN('f-ban', 'Banana bread')] };
      await render();
      await fireEvent.changeText(screen.getByLabelText('Search for food'), 'banana');
      await waitFor(() =>
        expect(screen.getByRole('button', { name: /^Banana bread, .*Mine$/ })).toBeTruthy(),
      );
      expect(screen.queryByRole('button', { name: /^Banana, / })).toBeNull();

      await fireEvent.changeText(screen.getByLabelText('Search for food'), 'oats');
      await fireEvent.press(
        await screen.findByRole('button', { name: 'List the built-in foods' }, { timeout: 2000 }),
      );
      expect(storage.getBoolean(SettingKeys.builtInFoods)).toBe(true);
      expect(await screen.findByText('Oats (dry)')).toBeTruthy();
    });

    it('still names a built-in food logged before', async () => {
      mockRecent = [{ foodId: 'rice-white-cooked', grams: 200 }];
      await render();
      expect(screen.getByText('White rice (cooked)')).toBeTruthy();
    });
  });

  it('clears the search with its ×', async () => {
    await render();
    await fireEvent.changeText(screen.getByLabelText('Search for food'), 'banana');
    await fireEvent.press(screen.getByRole('button', { name: 'Clear the search' }));
    expect(screen.getByLabelText('Search for food').props.value).toBe('');
    expect(screen.queryByRole('button', { name: 'Clear the search' })).toBeNull();
  });

  it('opens on Search, with the ways to log without a list, when nothing was logged yet', async () => {
    mockRecent = [];
    await render();
    expect(screen.getByRole('radio', { name: 'Search', checked: true })).toBeTruthy();
    for (const tile of [
      'Quick add',
      'New food',
      'Meal ideas',
      'Describe your meal',
      'Scan barcode',
    ]) {
      expect(screen.getByRole('button', { name: tile })).toBeTruthy();
    }
  });

  it('opens a meal described in words, for the meal in the header', async () => {
    await render();
    await fireEvent.press(screen.getByRole('button', { name: 'Describe your meal' }));
    expect(screen.getByLabelText('What did you eat?')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Add to Lunch' })).toBeDisabled();
  });

  it('opens the scanner for the meal and day the sheet is on', async () => {
    await render();
    await fireEvent.press(screen.getByRole('button', { name: 'Adding to Lunch. Change the meal' }));
    await fireEvent.press(screen.getByText('Dinner'));
    await fireEvent.press(screen.getByRole('button', { name: 'Scan barcode' }));
    expect(mockLeave).toHaveBeenCalledWith({
      pathname: '/food/scan',
      params: { meal: 'dinner', date: '2026-12-02' },
    });
  });

  it('keeps a scanned product in History, at the amount it was logged', async () => {
    mockRecent = [{ foodId: 'off:7501030467090', grams: 55.5 }];
    await render();
    expect(screen.getByText('Pan Bimbo cero')).toBeTruthy();
    expect(screen.getByText('1 serving (55.5 g)')).toBeTruthy();
  });

  it('lists the favorites first, starred, and each food once', async () => {
    mockReads = { stars: [{ foodId: 'banana' }, { foodId: 'rice-white-cooked' }] };
    await render();
    const rows = screen.getAllByRole('button', { name: /^Favorite, / });
    expect(rows).toHaveLength(2);
    expect(rows[0].props.accessibilityLabel).toMatch(/^Favorite, Banana/);
    // Rice is a favorite AND in the history: once, at the amount it was last logged.
    expect(screen.getAllByText('White rice (cooked)')).toHaveLength(1);
    expect(screen.getByText('200 g')).toBeTruthy();
  });

  it("logs a saved meal's every food from My foods, and opens it from its row", async () => {
    mockReads = {
      saved: [{ id: 'm-1', userId: 'u-1', name: 'Usual breakfast' }],
      savedItems: [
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
        },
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
        },
      ],
    };
    await render();
    await fireEvent.press(screen.getByRole('radio', { name: 'My foods' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Meals' }));
    expect(screen.getByText('Usual breakfast')).toBeTruthy();
    expect(screen.getByText('2 foods · 233 kcal · 12% of your target')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Add Usual breakfast to Lunch' }));
    expect(mockAddMeal).toHaveBeenCalledWith('u-1', {
      date: '2026-12-02',
      meal: 'lunch',
      items: [
        expect.objectContaining({ name: 'Coffee' }),
        expect.objectContaining({ name: 'Oats' }),
      ],
    });
    expect(mockAnnounce).toHaveBeenCalledWith('Added to Lunch.');

    await fireEvent.press(screen.getByText('Usual breakfast'));
    expect(mockLeave).toHaveBeenCalledWith({
      pathname: '/food/saved/[id]',
      params: { id: 'm-1', date: '2026-12-02', meal: 'lunch' },
    });
  });

  it("keeps a recipe's food under Recipes, apart from the lifter's own foods", async () => {
    mockReads = {
      custom: [OWN('f-bar', 'Protein bar'), OWN('f-tinga', 'Chicken tinga')],
      recipes: [{ id: 'r-1', foodId: 'f-tinga', name: 'Chicken tinga' }],
    };
    await render();
    await fireEvent.press(screen.getByRole('radio', { name: 'My foods' }));
    expect(screen.getByText(/Protein bar/)).toBeTruthy();
    expect(screen.queryByText(/Chicken tinga/)).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: 'Recipes' }));
    expect(screen.getByText(/Chicken tinga/)).toBeTruthy();
    expect(screen.queryByText(/Protein bar/)).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'New recipe' }));
    expect(mockLeave).toHaveBeenCalledWith({
      pathname: '/food/recipe/[id]',
      params: { id: 'new' },
    });
  });

  it('says where saved meals come from while there are none', async () => {
    await render();
    await fireEvent.press(screen.getByRole('radio', { name: 'My foods' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Meals' }));
    expect(screen.getByText(/Meals you save from the diary show up here/)).toBeTruthy();
  });
});
