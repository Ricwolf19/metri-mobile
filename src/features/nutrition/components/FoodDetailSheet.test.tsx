import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, screen } from '@testing-library/react-native';

import type { FoodLog } from '@/db/schema';
import { addDays } from '@/features/body/weekly';
import { localDateKey } from '@/features/training/dates';
import { settings } from '@/lib/storage';
import { renderWithProviders } from '@/test/render';

import { scale } from '../diary';
import { fromCatalog } from '../foods';
import { FOODS } from '../foods.data';
import { FoodDetailSheet, type DetailTarget } from './FoodDetailSheet';

jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default,
);
jest.mock('react-native-gesture-handler/lib/commonjs/RNGestureHandlerModule', () =>
  jest.requireActual('react-native-gesture-handler/lib/commonjs/mocks/mocks'),
);
let mockGoal: { targetKcal: number; proteinG: number; carbsG: number; fatG: number }[] = [];
let mockOwn: object[] = [];
let mockReads: Record<string, object[]> = {};
jest.mock('@/db/useLiveQuery', () => ({
  useLiveQuery: (query: string) => ({
    data: query === 'goal' ? mockGoal : query === 'own' ? mockOwn : (mockReads[query] ?? []),
  }),
}));
jest.mock('@/db/client', () => ({ db: {}, sqlite: {} }));
jest.mock('@/features/body/body-goals.repo', () => ({ activeGoalQuery: () => 'goal' }));
const mockUpdate = jest.fn();
const mockDelete = jest.fn();
const mockSave = jest.fn();
jest.mock('../food-log.repo', () => ({
  customFoodQuery: () => 'own',
  updateEntry: (...args: unknown[]) => mockUpdate(...args),
  // An entry the diary shows is saved by its id with the patch; the rows read into it ride along.
  saveEntry: (entry: { id: string }, patch: unknown) => {
    mockSave(entry);
    mockUpdate(entry.id, patch);
  },
  removeEntry: (entry: { id: string }) => mockDelete(entry),
}));
const mockAnnounce = jest.fn();
jest.mock('@/lib/announce', () => ({ announce: (m: string) => mockAnnounce(m) }));
// The bundled Open Food Facts extract, cut down to a carton of milk that states no fiber.
jest.mock('../packaged.data', () => ({
  packagedRows: () => ['7501055300846|Leche entera|Lala|1 l|250|ml|62|3.1|4.8|3.3'],
}));
const mockSetFavorite = jest.fn();
// Where an own food came from (the online search's link): none here.
jest.mock('../online-foods.repo', () => ({ foodSourceQuery: () => 'origin' }));
jest.mock('../favorites.repo', () => ({
  favoriteQuery: () => 'star',
  setFavorite: (...args: unknown[]) => mockSetFavorite(...args),
}));
jest.mock('../recipes.repo', () => ({ recipeForFoodQuery: () => 'recipeFor' }));
const mockCopy = jest.fn();
jest.mock('../useCopyToDays', () => ({ useCopyToDays: () => mockCopy }));

const RICE = fromCatalog(
  FOODS.find((f) => f.id === 'rice-white-cooked')!,
  'en',
);

const entry = (over: Partial<FoodLog> = {}): FoodLog => ({
  id: 'e-1',
  userId: 'u-1',
  date: '2026-12-02',
  meal: 'lunch',
  foodId: RICE.id,
  name: RICE.name,
  grams: 200,
  unitG: null,
  ...scale(RICE, 200),
  createdAt: new Date(0),
  updatedAt: new Date(0),
  ...over,
});

const onLog = jest.fn();
const onLeave = jest.fn();
const onClose = jest.fn();

const open = (target: DetailTarget) =>
  renderWithProviders(
    <FoodDetailSheet
      userId="u-1"
      target={target}
      meal="lunch"
      onClose={onClose}
      onLog={onLog}
      onLeave={onLeave}
    />,
  );

const amountField = () => screen.getByLabelText('Amount');

describe('FoodDetailSheet', () => {
  beforeEach(() => {
    settings.setLocale('en');
    jest.clearAllMocks();
    mockGoal = [{ targetKcal: 2000, proteinG: 150, carbsG: 200, fatG: 60 }];
    mockOwn = [];
    mockReads = {};
  });

  describe('a food about to be logged', () => {
    it('opens on the household portion it was picked at, with its share of every target', async () => {
      await open({ kind: 'food', food: RICE, grams: 158 });
      expect(screen.getByText('White rice, cooked')).toBeTruthy();
      expect(amountField().props.value).toBe('1');
      expect(screen.getByRole('button', { name: 'Counted in: 1 cup (158 g)' })).toBeTruthy();
      // 205 of 2,000 kcal.
      expect(screen.getByText('205')).toBeTruthy();
      expect(screen.getByText('10% of your target')).toBeTruthy();
    });

    it('prints its label for the amount and per 100 g, kJ beside kcal', async () => {
      await open({ kind: 'food', food: RICE, grams: 158 });
      expect(screen.getByText('Nutritional information')).toBeTruthy();
      expect(screen.getByText('205 kcal')).toBeTruthy();
      expect(screen.getByText('858 kJ')).toBeTruthy();
      expect(screen.getByText('130 kcal')).toBeTruthy();
      expect(screen.getByText('544 kJ')).toBeTruthy();
      expect(screen.getByText('Carbohydrates')).toBeTruthy();
      // The catalogue's extras: 0.1 g sugars and 1 mg sodium per 100 g, scaled to 158 g.
      expect(screen.getByText('Sugars')).toBeTruthy();
      expect(screen.getByText('Saturated fat')).toBeTruthy();
      expect(screen.getByText('Sodium')).toBeTruthy();
      expect(screen.getByText('2 mg')).toBeTruthy();
      expect(screen.getByText('1 mg')).toBeTruthy();
    });

    // The lifter's own foods carry no sugars, saturated fat or sodium: an invented 0 would read
    // as a measured one.
    it("prints only what a food's source knows", async () => {
      const mine = {
        ...RICE,
        id: 'own-1',
        name: 'Licuado',
        source: 'custom' as const,
        portions: undefined,
        extras: undefined,
      };
      await open({ kind: 'food', food: mine, grams: 158 });
      expect(screen.getByText('Carbohydrates')).toBeTruthy();
      expect(screen.queryByText(/sodium|sugar|saturated/i)).toBeNull();
      // No household portions: servings or grams.
      expect(screen.getByRole('button', { name: 'Servings (158 g)', selected: true })).toBeTruthy();
    });

    it('lists the household portions as units, and keeps the amount when the unit changes', async () => {
      await open({ kind: 'food', food: RICE, grams: 158 });
      await fireEvent.changeText(amountField(), '1.5');
      await fireEvent.press(screen.getByRole('button', { name: 'Counted in: 1 cup (158 g)' }));
      expect(screen.getByText('1 cup, cooked (163 g)')).toBeTruthy();
      await fireEvent.press(screen.getByText('Grams'));
      expect(amountField().props.value).toBe('237');
    });

    it('logs its grams to the meal', async () => {
      await open({ kind: 'food', food: RICE, grams: 158 });
      await fireEvent.changeText(amountField(), '2');
      await fireEvent.press(screen.getByRole('button', { name: 'Add to Lunch' }));
      // Counted in cups: a second cup added to the meal grows the same entry.
      expect(onLog).toHaveBeenCalledWith(RICE, 316, 158);
    });

    it('hands back the grams as their unit when counted in grams', async () => {
      await open({ kind: 'food', food: RICE, grams: 158 });
      await fireEvent.press(screen.getByRole('button', { name: 'Counted in: 1 cup (158 g)' }));
      await fireEvent.press(screen.getByText('Grams'));
      await fireEvent.changeText(amountField(), '90');
      await fireEvent.press(screen.getByRole('button', { name: 'Add to Lunch' }));
      expect(onLog).toHaveBeenCalledWith(RICE, 90, 1);
    });

    // A described meal's draft only takes the amount: its button says so, and nothing is logged here.
    it('names its button as the host asks, and hands the grams back', async () => {
      await renderWithProviders(
        <FoodDetailSheet
          userId="u-1"
          target={{ kind: 'food', food: RICE, grams: 158 }}
          meal="lunch"
          confirmLabel="Use this amount"
          onClose={onClose}
          onLog={onLog}
          onLeave={onLeave}
        />,
      );
      expect(screen.queryByRole('button', { name: 'Add to Lunch' })).toBeNull();
      await fireEvent.changeText(amountField(), '2');
      await fireEvent.press(screen.getByRole('button', { name: 'Use this amount' }));
      expect(onLog).toHaveBeenCalledWith(RICE, 316, 158);
    });

    // The USDA rows stay as published: a correction is the lifter's own copy.
    it('offers a catalogue food only as a copy to edit', async () => {
      await open({ kind: 'food', food: RICE, grams: 158 });
      expect(screen.queryByText('Edit this food')).toBeNull();
      await fireEvent.press(screen.getByText('Save a copy to edit'));
      expect(onLeave).toHaveBeenCalledWith({
        pathname: '/food/new',
        params: { from: 'rice-white-cooked' },
      });
    });

    it("opens the lifter's own food on its form", async () => {
      const mine = { ...RICE, id: 'own-1', name: 'Licuado', source: 'custom' as const };
      await open({ kind: 'food', food: mine, grams: 158 });
      await fireEvent.press(screen.getByText('Edit this food'));
      expect(onLeave).toHaveBeenCalledWith({ pathname: '/food/new', params: { id: 'own-1' } });
    });
  });

  describe('an entry already logged', () => {
    it('saves nothing until something changes', async () => {
      await open({ kind: 'entry', entry: entry() });
      expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    });

    it('moves to another meal, its snapshot untouched', async () => {
      await open({ kind: 'entry', entry: entry() });
      await fireEvent.press(screen.getByRole('button', { name: 'Dinner' }));
      await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
      expect(mockUpdate).toHaveBeenCalledWith('e-1', { meal: 'dinner' });
      expect(onClose).toHaveBeenCalled();
    });

    it('rescales to a new amount', async () => {
      await open({ kind: 'entry', entry: entry() });
      expect(amountField().props.value).toBe('200');
      await fireEvent.changeText(amountField(), '100');
      await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
      expect(mockUpdate).toHaveBeenCalledWith('e-1', { grams: 100, unitG: 1, ...scale(RICE, 100) });
    });

    // Two cups added one at a time are one entry of two: it opens as "2" cups, not 316 g.
    it('opens in the unit it was counted in, and keeps it through a new amount', async () => {
      await open({ kind: 'entry', entry: entry({ grams: 316, unitG: 158, ...scale(RICE, 316) }) });
      expect(amountField().props.value).toBe('2');
      expect(screen.getByRole('button', { name: 'Counted in: 1 cup (158 g)' })).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
      await fireEvent.changeText(amountField(), '3');
      await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
      expect(mockUpdate).toHaveBeenCalledWith('e-1', {
        grams: 474,
        unitG: 158,
        ...scale(RICE, 474),
      });
    });

    // Rows the diary read as one (`groupEntries`) are saved and removed as one.
    it('saves an entry with the rows read into it, as one', async () => {
      const shown = { ...entry({ grams: 316, unitG: 158 }), merged: ['e-2'] };
      await open({ kind: 'entry', entry: shown });
      await fireEvent.press(screen.getByRole('button', { name: 'Dinner' }));
      await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
      expect(mockSave).toHaveBeenCalledWith(expect.objectContaining({ merged: ['e-2'] }));
      expect(mockUpdate).toHaveBeenCalledWith('e-1', { meal: 'dinner' });
    });

    // A switch rounds: 100 g as 30 g servings is "3.33", and back in grams that read 99.9 g, the
    // entry dirty though nothing was changed.
    it('keeps its exact grams through a switch of units and back', async () => {
      mockOwn = [
        {
          id: 'own-1',
          userId: 'u-1',
          name: 'Licuado',
          kcal: 60,
          proteinG: 5,
          carbsG: 8,
          fatG: 1,
          fiberG: 0,
          servingG: 30,
          createdAt: new Date(0),
          updatedAt: new Date(0),
        },
      ];
      const own = { kcal: 60, proteinG: 5, carbsG: 8, fatG: 1, fiberG: 0 };
      await open({
        kind: 'entry',
        entry: entry({ foodId: 'own-1', name: 'Licuado', grams: 100, ...scale(own, 100) }),
      });
      await fireEvent.press(screen.getByRole('button', { name: 'Servings (30 g)' }));
      expect(amountField().props.value).toBe('3.33');
      // While the rounded amount stands, it is the same 100 g: nothing to save.
      expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
      await fireEvent.press(screen.getByRole('button', { name: 'Grams' }));
      expect(amountField().props.value).toBe('100');
      expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
      // A number typed is the lifter's: it reads as typed.
      await fireEvent.press(screen.getByRole('button', { name: 'Servings (30 g)' }));
      await fireEvent.changeText(amountField(), '2');
      await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
      expect(mockUpdate).toHaveBeenCalledWith('e-1', { grams: 60, unitG: 30, ...scale(own, 60) });
    });

    // Its own food deleted, an entry still rescales from what it logged.
    it('rescales from its own snapshot once the food behind it is gone', async () => {
      await open({ kind: 'entry', entry: entry({ foodId: 'deleted-own', name: 'Licuado' }) });
      expect(screen.queryByRole('button', { name: 'Grams' })).toBeNull();
      await fireEvent.changeText(amountField(), '400');
      await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
      expect(mockUpdate).toHaveBeenCalledWith(
        'e-1',
        expect.objectContaining({ grams: 400, kcal: 520 }),
      );
    });

    it('shows a quick add as typed: no amount, and no fiber nobody asked for', async () => {
      await open({
        kind: 'entry',
        entry: entry({
          foodId: null,
          name: 'Tacos',
          grams: null,
          kcal: 650,
          proteinG: 30,
          carbsG: 60,
          fatG: 30,
          fiberG: 0,
        }),
      });
      expect(screen.queryByLabelText('Amount')).toBeNull();
      expect(screen.getByText(/A quick add has no weight/)).toBeTruthy();
      expect(screen.getByText('This entry')).toBeTruthy();
      expect(screen.getByText('—')).toBeTruthy();
      expect(screen.queryByText('Is this information accurate?')).toBeNull();
    });
  });

  // A scanned product (`off:<code>`) of the bundled Open Food Facts extract.
  describe('a packaged food', () => {
    const scanned = (over: Partial<FoodLog> = {}) =>
      entry({
        foodId: 'off:7501055300846',
        name: 'Leche entera',
        grams: 250,
        kcal: 155,
        proteinG: 7.8,
        carbsG: 12,
        fatG: 8.3,
        fiberG: 0,
        ...over,
      });

    it('reopens a logged scan with its brand above, per 100 ml, its unknown fiber unknown', async () => {
      await open({ kind: 'entry', entry: scanned() });
      expect(screen.getByText('Lala')).toBeTruthy();
      expect(screen.getByText('Leche entera')).toBeTruthy();
      expect(screen.getByText('This label is per 100 ml: metri counts 1 ml as 1 g.')).toBeTruthy();
      // The package states no fiber: "—" in both columns, never a measured 0.
      expect(screen.getAllByText('—')).toHaveLength(2);
      expect(
        screen.getByRole('link', { name: 'Product data: Open Food Facts contributors (ODbL)' }),
      ).toBeTruthy();
    });

    it('edits a product only as a copy, which keeps its code', async () => {
      await open({ kind: 'entry', entry: scanned() });
      expect(screen.getByText(/Packaged foods come from Open Food Facts/)).toBeTruthy();
      await fireEvent.press(screen.getByText('Save a copy to edit'));
      expect(onLeave).toHaveBeenCalledWith({
        pathname: '/food/new',
        params: { from: 'off:7501055300846' },
      });
    });
  });

  describe("the diary's shortcuts", () => {
    it('stars a food and unstars it, saying so', async () => {
      await open({ kind: 'food', food: RICE, grams: 158 });
      await fireEvent.press(screen.getByRole('button', { name: 'Add to favorites' }));
      expect(mockSetFavorite).toHaveBeenCalledWith('u-1', 'rice-white-cooked', true);
      expect(mockAnnounce).toHaveBeenCalledWith('Added to favorites.');
    });

    it('reads a starred food as one to unstar', async () => {
      mockReads = { star: [{ id: 's-1' }] };
      await open({ kind: 'entry', entry: entry() });
      await fireEvent.press(screen.getByRole('button', { name: 'Remove from favorites' }));
      expect(mockSetFavorite).toHaveBeenCalledWith('u-1', 'rice-white-cooked', false);
    });

    it('copies an entry to the next day, as it was logged', async () => {
      const today = localDateKey();
      const logged = entry({ date: today });
      await open({ kind: 'entry', entry: logged });
      await fireEvent.press(screen.getByRole('button', { name: 'Copy to other days' }));
      expect(
        screen.getByText('White rice, cooked goes into Lunch on every day you pick.'),
      ).toBeTruthy();
      // The day after starts picked; the button names it.
      await fireEvent.press(screen.getByRole('button', { name: /^Copy to \d/ }));
      expect(mockCopy).toHaveBeenCalledWith([logged], [addDays(today, 1)]);
    });

    it("sends a recipe's food to its recipe, never to the plain food form", async () => {
      mockReads = { recipeFor: [{ id: 'r-1' }] };
      const tinga = { ...RICE, id: 'own-9', name: 'Tinga', source: 'custom' as const };
      await open({ kind: 'food', food: tinga, grams: 200 });
      expect(screen.getByText('My recipe')).toBeTruthy();
      await fireEvent.press(screen.getByText('Edit the recipe'));
      expect(onLeave).toHaveBeenCalledWith({
        pathname: '/food/recipe/[id]',
        params: { id: 'r-1' },
      });
    });
  });
});
