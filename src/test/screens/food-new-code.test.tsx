import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, screen } from '@testing-library/react-native';

import NewFood from '@/app/food/new';
import { settings } from '@/lib/storage';
import { renderWithProviders } from '@/test/render';

// (`food-new.test.tsx` holds the label scan.) A food made from a scanned package (`/food/new?code=` or `?from=off:<code>`): prefilled with
// what the bundled extract knows, and saved WITH its code so the next scan finds it.
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default,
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
jest.mock('@/features/auth/auth-context', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
// The label scan's camera and OCR are native (`food-new.test.tsx` covers reading a label).
jest.mock('@/features/nutrition/components/LabelScan', () => ({ LabelScan: () => null }));
jest.mock('@/db/client', () => ({ db: {}, sqlite: {} }));
jest.mock('@/db/useLiveQuery', () => ({ useLiveQuery: () => ({ data: [] }) }));
const mockCreate = jest.fn();
jest.mock('@/features/nutrition/food-log.repo', () => ({
  customFoodQuery: () => 'own',
  createCustomFood: (...args: unknown[]) => mockCreate(...args),
  updateCustomFood: () => {},
  deleteCustomFood: () => {},
}));
const mockCreateWithCode = jest.fn();
jest.mock('@/features/nutrition/barcode.repo', () => ({
  foodCodesQuery: () => 'codes',
  createFoodWithCode: (...args: unknown[]) => mockCreateWithCode(...args),
}));
jest.mock('@/features/nutrition/packaged.data', () => ({
  packagedRows: () => [
    '7501030467090|Pan blanco|Bimbo|610 g|55.5||203|10.7|36.9|1.7|6.1|4.2|0.4|176',
    '7509999999973|Sabritas Original|Sabritas|45 g|||520',
  ],
}));
const mockToast = { success: jest.fn(), error: jest.fn(), info: jest.fn() };
jest.mock('@/components/ui', () => ({
  ...jest.requireActual<object>('@/components/ui'),
  useToast: () => mockToast,
  useUnsavedGuard: () => ({ leave: (go: () => void) => go() }),
}));
jest.mock('@/lib/announce', () => ({ announce: () => {} }));

const field = (label: string) => screen.getByLabelText(label);
const save = () => fireEvent.press(screen.getByRole('button', { name: 'Save' }));

describe('a food made from a package', () => {
  beforeEach(() => {
    settings.setLocale('en');
    jest.clearAllMocks();
    mockParams = {};
  });

  it('carries the scanned code when nothing knew it', async () => {
    mockParams = { code: '012345678905' };
    await renderWithProviders(<NewFood />);
    // The code as every scan spells it.
    expect(screen.getByText('Barcode 0012345678905: scanning it finds this food.')).toBeTruthy();
    expect(field('Name').props.value).toBe('');

    await fireEvent.changeText(field('Name'), 'Galletas de avena');
    await fireEvent.changeText(field('Calories'), '450');
    await save();
    expect(mockCreateWithCode).toHaveBeenCalledWith(
      'u1',
      expect.objectContaining({ name: 'Galletas de avena', kcal: 450, servingG: 100 }),
      '0012345678905',
    );
    expect(mockCreate).not.toHaveBeenCalled();
    expect(mockBack).toHaveBeenCalled();
  });

  it('starts from a partial label: what is known filled in, the rest left to the package', async () => {
    mockParams = { from: 'off:7509999999973' };
    await renderWithProviders(<NewFood />);
    // The brand is in the name already.
    expect(field('Name').props.value).toBe('Sabritas Original');
    expect(field('Calories').props.value).toBe('520');
    expect(field('Protein (g)').props.value).toBe('');

    await fireEvent.changeText(field('Protein (g)'), '6');
    await save();
    expect(mockCreateWithCode).toHaveBeenCalledWith(
      'u1',
      expect.objectContaining({ name: 'Sabritas Original', kcal: 520, proteinG: 6 }),
      '7509999999973',
    );
  });

  it('copies a product with its brand in the name and its serving, keeping its code', async () => {
    mockParams = { from: 'off:7501030467090' };
    await renderWithProviders(<NewFood />);
    expect(field('Name').props.value).toBe('Pan blanco, Bimbo');
    expect(field('Serving (g)').props.value).toBe('55.5');
    expect(screen.getByText('Barcode 7501030467090: scanning it finds this food.')).toBeTruthy();
    await save();
    expect(mockCreateWithCode).toHaveBeenCalledWith(
      'u1',
      {
        name: 'Pan blanco, Bimbo',
        kcal: 203,
        proteinG: 10.7,
        carbsG: 36.9,
        fatG: 1.7,
        fiberG: 6.1,
        servingG: 55.5,
      },
      '7501030467090',
    );
  });

  it('makes a plain food with no code at all', async () => {
    await renderWithProviders(<NewFood />);
    expect(screen.queryByText(/scanning it finds this food/)).toBeNull();
    await fireEvent.changeText(field('Name'), 'Licuado');
    await fireEvent.changeText(field('Calories'), '120');
    await save();
    expect(mockCreate).toHaveBeenCalledWith('u1', expect.objectContaining({ name: 'Licuado' }));
    expect(mockCreateWithCode).not.toHaveBeenCalled();
  });
});
