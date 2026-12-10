import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, screen } from '@testing-library/react-native';

import type { FoodLog } from '@/db/schema';
import { localDateKey } from '@/features/training/dates';
import { settings } from '@/lib/storage';
import { renderWithProviders } from '@/test/render';

import { MealBlock } from './MealBlock';

jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default,
);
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
jest.mock('@/db/useLiveQuery', () => ({ useLiveQuery: () => ({ data: [] }) }));
jest.mock('@/db/client', () => ({ db: {}, sqlite: {} }));
// The add sheet's online search asks whether the lifter has an account.
jest.mock('@/features/auth/auth-context', () => ({ useAuth: () => ({ hasServerAccount: false }) }));
const mockSuccess = jest.fn();
jest.mock('@/components/ui', () => ({
  ...jest.requireActual<object>('@/components/ui'),
  useToast: () => ({ success: mockSuccess, error: jest.fn(), info: jest.fn() }),
}));
const mockCopy = jest.fn(() => 1);
jest.mock('../food-copy.repo', () => ({
  copyEntries: (...args: unknown[]) => mockCopy(...(args as [])),
}));
const mockSave = jest.fn();
jest.mock('../saved-meals.repo', () => ({
  createSavedMeal: (...args: unknown[]) => mockSave(...args),
}));
const mockAnnounce = jest.fn();
jest.mock('@/lib/announce', () => ({ announce: (m: string) => mockAnnounce(m) }));

const today = localDateKey();

const entry = (over: Partial<FoodLog> = {}): FoodLog => ({
  id: 'e-1',
  userId: 'u-1',
  date: today,
  meal: 'lunch',
  foodId: null,
  name: 'Tacos',
  grams: null,
  unitG: null,
  kcal: 520,
  proteinG: 30,
  carbsG: 50,
  fatG: 20,
  fiberG: 0,
  createdAt: new Date(0),
  updatedAt: new Date(0),
  ...over,
});

describe('MealBlock', () => {
  beforeEach(() => {
    settings.setLocale('en');
    jest.clearAllMocks();
  });

  it("offers yesterday's meal while this one is empty, and copies it here in one tap", async () => {
    const yesterday = [
      entry({ id: 'y-1' }),
      entry({ id: 'y-2', name: 'Agua de jamaica', kcal: 80 }),
    ];
    await renderWithProviders(
      <MealBlock meal="lunch" entries={[]} previous={yesterday} userId="u-1" date={today} />,
    );
    expect(screen.getByText('Same as yesterday')).toBeTruthy();
    expect(screen.getByText('2 foods · 600 kcal')).toBeTruthy();
    await fireEvent.press(screen.getByText('Same as yesterday'));
    expect(mockCopy).toHaveBeenCalledWith('u-1', yesterday, [today]);
    // It lands right here: spoken, never toasted.
    expect(mockAnnounce).toHaveBeenCalledWith('Copied to Lunch.');
    expect(mockSuccess).not.toHaveBeenCalled();
  });

  it('offers nothing once the meal holds food, or when the day before had none', async () => {
    await renderWithProviders(
      <MealBlock meal="lunch" entries={[entry()]} previous={[entry()]} userId="u-1" date={today} />,
    );
    expect(screen.queryByText('Same as yesterday')).toBeNull();
    await renderWithProviders(
      <MealBlock meal="dinner" entries={[]} previous={[]} userId="u-1" date={today} />,
    );
    expect(screen.queryByText('Same as yesterday')).toBeNull();
    // An empty meal has no menu: nothing to copy or save.
    expect(screen.queryByRole('button', { name: 'Dinner options' })).toBeNull();
  });

  it('saves a logged meal under a name, every food as it was logged', async () => {
    const lunch = [entry(), entry({ id: 'e-2', name: 'Rice' })];
    await renderWithProviders(<MealBlock meal="lunch" entries={lunch} userId="u-1" date={today} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Lunch options' }));
    await fireEvent.press(screen.getByText('Save as a meal'));
    // The meal's name to start from, a value to change rather than a placeholder.
    const name = screen.getByLabelText('Name');
    expect(name.props.value).toBe('Lunch');
    await fireEvent.changeText(name, 'Taco Tuesday ');
    await fireEvent.press(screen.getByRole('button', { name: 'Save the meal' }));
    expect(mockSave).toHaveBeenCalledWith('u-1', 'Taco Tuesday', lunch);
    expect(mockSuccess).toHaveBeenCalledWith('Saved to My foods, under Meals.');
  });

  it('copies a logged meal to the days picked, from its menu', async () => {
    const lunch = [entry()];
    await renderWithProviders(<MealBlock meal="lunch" entries={lunch} userId="u-1" date={today} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Lunch options' }));
    await fireEvent.press(screen.getByText('Copy to other days'));
    expect(
      screen.getByText('Everything in Lunch goes into Lunch on every day you pick.'),
    ).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: /^Copy to / }));
    expect(mockCopy).toHaveBeenCalledWith('u-1', lunch, [expect.any(String)]);
    expect(mockSuccess).toHaveBeenCalledWith(expect.stringMatching(/^Copied to /));
  });
});
