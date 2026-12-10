import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, screen } from '@testing-library/react-native';

import ScanFood from '@/app/food/scan';
import type { CustomFood } from '@/db/schema';
import { settings } from '@/lib/storage';
import { renderWithProviders } from '@/test/render';

// Screens live in `src/app`, where Expo Router would read a test file as a route: their tests
// sit here. The camera is a stand-in that hands the test its scan callback; the extract is cut
// down to a product and a partial label; the lifter's own foods are the test's.
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default,
);
// The detail is a sheet: the gesture handler's native module is not registered under Jest.
jest.mock('react-native-gesture-handler/lib/commonjs/RNGestureHandlerModule', () =>
  jest.requireActual('react-native-gesture-handler/lib/commonjs/mocks/mocks'),
);
const mockBack = jest.fn();
const mockPush = jest.fn();
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  return {
    ...jest.requireActual<object>('expo-router'),
    useFocusEffect: (effect: () => void | (() => void)) => useEffect(effect, [effect]),
    useLocalSearchParams: () => ({ meal: 'lunch', date: '2026-12-02' }),
    useNavigation: () => ({ addListener: () => () => {} }),
    useRouter: () => ({ back: mockBack, push: mockPush }),
  };
});
type Scan = { data: string; type: string };
let mockScan: ((scan: Scan) => void) | undefined;
let mockGranted = true;
jest.mock('expo-camera', () => {
  const { createElement } = jest.requireActual<typeof import('react')>('react');
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    CameraView: ({ onBarcodeScanned }: { onBarcodeScanned?: (scan: Scan) => void }) => {
      mockScan = onBarcodeScanned;
      return createElement(View, { testID: 'camera' });
    },
    useCameraPermissions: () => [{ granted: mockGranted, canAskAgain: true }, jest.fn()],
  };
});
jest.mock('@/features/app-lock/lock', () => ({ keepUnlockedWhile: () => Promise.resolve() }));
jest.mock('@/features/auth/auth-context', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
jest.mock('@/db/client', () => ({ db: {}, sqlite: {} }));
// The detail's star and its recipe link read tables this test does not hold.
jest.mock('@/features/nutrition/favorites.repo', () => ({
  favoriteQuery: () => 'star',
  setFavorite: () => {},
}));
jest.mock('@/features/nutrition/recipes.repo', () => ({ recipeForFoodQuery: () => 'recipeFor' }));
// The lifter's own food carrying the scanned code, if any: read live, and once on the scan.
let mockOwn: { food: CustomFood }[] = [];
const mockOwnRead = jest.fn(() => mockOwn);
const mockOwnQuery = { all: () => mockOwnRead() };
jest.mock('@/db/useLiveQuery', () => ({
  useLiveQuery: (query: unknown) => ({ data: query === mockOwnQuery ? mockOwn : [] }),
}));
jest.mock('@/features/body/body-goals.repo', () => ({ activeGoalQuery: () => 'goal' }));
// Where an own food came from (the online search's link): none here.
jest.mock('@/features/nutrition/online-foods.repo', () => ({ foodSourceQuery: () => 'origin' }));
jest.mock('@/features/nutrition/barcode.repo', () => ({
  ownFoodByCodesQuery: () => mockOwnQuery,
}));
const mockAdd = jest.fn((..._args: unknown[]) => ({ joined: false }));
jest.mock('@/features/nutrition/food-log.repo', () => ({
  customFoodQuery: () => 'own',
  logFood: (...args: unknown[]) => mockAdd(...args),
  saveEntry: () => {},
  updateEntry: () => {},
  removeEntry: () => {},
}));
jest.mock('@/features/nutrition/packaged.data', () => ({
  packagedRows: () => [
    '7501030467090|Pan Bimbo cero|Bimbo|610 g|55.5||203|10.7|36.9|1.7|6.1|4.2|0.4|176',
    '7509999999973|Sabritas Original|Sabritas|45 g|||520',
  ],
}));
const mockAnnounce = jest.fn();
jest.mock('@/lib/announce', () => ({ announce: (m: string) => mockAnnounce(m) }));

const scan = async (data: string, type = 'ean13') => {
  if (!mockScan) throw new Error('the camera is not reading');
  const read = mockScan;
  await act(async () => read({ data, type }));
};

const MINE: CustomFood = {
  id: 'own-bread',
  userId: 'u1',
  name: 'Mi pan de caja',
  kcal: 250,
  proteinG: 9,
  carbsG: 46,
  fatG: 3,
  fiberG: 2,
  servingG: 60,
  createdAt: new Date(0),
  updatedAt: new Date(0),
};

describe('scanning a barcode', () => {
  beforeEach(() => {
    settings.setLocale('en');
    jest.clearAllMocks();
    mockOwn = [];
    mockGranted = true;
  });

  it('opens a bundled product with its brand and logs its serving to the meal', async () => {
    await renderWithProviders(<ScanFood />);
    expect(screen.getByText(/Point the camera at the barcode/)).toBeTruthy();

    await scan('7501030467090');
    expect(mockAnnounce).toHaveBeenCalledWith('Found: Pan Bimbo cero.');
    // Said once, from the lookup the screen shows: no second read just to say it.
    expect(mockAnnounce).toHaveBeenCalledTimes(1);
    expect(mockOwnRead).not.toHaveBeenCalled();
    expect(screen.getByText('Bimbo')).toBeTruthy();
    expect(screen.getByText('Pan Bimbo cero')).toBeTruthy();
    // The package's serving is the amount it opens at.
    expect(screen.getByRole('button', { name: 'Servings (55.5 g)', selected: true })).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Add to Lunch' }));
    // Counted in the package's servings: a second scan of it grows the same entry.
    expect(mockAdd).toHaveBeenCalledWith(
      'u1',
      { date: '2026-12-02', meal: 'lunch' },
      expect.objectContaining({ id: 'off:7501030467090', name: 'Pan Bimbo cero' }),
      55.5,
      55.5,
    );
    expect(mockBack).toHaveBeenCalled();
  });

  it('finds the lifter’s own food first', async () => {
    mockOwn = [{ food: MINE }];
    await renderWithProviders(<ScanFood />);
    await scan('7501030467090');
    expect(mockAnnounce).toHaveBeenCalledWith('Found: Mi pan de caja.');
    expect(screen.getByText('My food')).toBeTruthy();
    expect(screen.getByText('Mi pan de caja')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Add to Lunch' }));
    expect(mockAdd).toHaveBeenCalledWith(
      'u1',
      { date: '2026-12-02', meal: 'lunch' },
      expect.objectContaining({ id: 'own-bread' }),
      60,
      60,
    );
  });

  it('offers a new food under the code when nothing knows it', async () => {
    await renderWithProviders(<ScanFood />);
    // A UPC-A, made the EAN-13 every code is stored as.
    await scan('012345678905', 'upc_a');
    expect(screen.getByText('Not in the offline list yet')).toBeTruthy();
    expect(screen.getByText('Code 0012345678905')).toBeTruthy();
    expect(mockAnnounce).toHaveBeenCalledWith('Not in the offline list yet');

    await fireEvent.press(screen.getByRole('button', { name: 'Create it from the package' }));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/food/new',
      params: { code: '0012345678905' },
    });
    expect(mockAdd).not.toHaveBeenCalled();
  });

  it('starts the new food from a partial label', async () => {
    await renderWithProviders(<ScanFood />);
    await scan('7509999999973');
    expect(screen.getByText('Only part of its label is here')).toBeTruthy();
    expect(screen.getByText(/Sabritas Original is in the offline list/)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Create it from the package' }));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/food/new',
      params: { from: 'off:7509999999973' },
    });
  });

  it('ignores what no package carries, and scans again on request', async () => {
    await renderWithProviders(<ScanFood />);
    await scan('metri:p2:abc:1/3:xyz', 'qr');
    await scan('7501055300847');
    expect(mockAnnounce).not.toHaveBeenCalled();
    expect(screen.getByText(/Point the camera at the barcode/)).toBeTruthy();

    await scan('7501055300846');
    await fireEvent.press(screen.getByRole('button', { name: 'Scan another' }));
    expect(screen.getByText(/Point the camera at the barcode/)).toBeTruthy();
    await scan('7501030467090');
    expect(screen.getByText('Pan Bimbo cero')).toBeTruthy();
  });

  it('asks for the camera before anything else', async () => {
    mockGranted = false;
    await renderWithProviders(<ScanFood />);
    expect(screen.getByText('Camera access')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Allow the camera' })).toBeTruthy();
    expect(screen.queryByTestId('camera')).toBeNull();
  });
});
