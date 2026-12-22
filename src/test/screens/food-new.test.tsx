import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, screen } from '@testing-library/react-native';

import NewFood from '@/app/food/new';
import type { CustomFoodInput } from '@/features/nutrition/food-log.repo';
import { readLabel, type LabelReading } from '@/features/nutrition/label-parse';
import { settings } from '@/lib/storage';
import { renderWithProviders } from '@/test/render';

// Screens live in `src/app`, where Expo Router would read a test file as a route: their
// tests sit here. A new food from a scanned label: what was read fills the form, tagged,
// and nothing is written until the lifter saves.
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default,
);
const mockBack = jest.fn();
jest.mock('expo-router', () => ({
  ...jest.requireActual<object>('expo-router'),
  useLocalSearchParams: () => ({}),
  useFocusEffect: () => {},
  useNavigation: () => ({ addListener: () => () => {}, isFocused: () => true }),
  useRouter: () => ({ back: mockBack }),
}));
jest.mock('@/db/client', () => ({ db: {}, sqlite: {} }));
jest.mock('@/db/useLiveQuery', () => ({ useLiveQuery: () => ({ data: [], updatedAt: 1 }) }));
jest.mock('@/features/auth/auth-context', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
// A new food carries no barcode here (`food-new-code.test.tsx` covers the scanned code).
jest.mock('@/features/nutrition/barcode.repo', () => ({
  foodCodesQuery: () => 'codes',
  createFoodWithCode: jest.fn(),
}));
const mockToast = { success: jest.fn(), error: jest.fn(), info: jest.fn() };
jest.mock('@/components/ui', () => ({
  ...jest.requireActual<object>('@/components/ui'),
  useToast: () => mockToast,
  // A new food never asks before leaving: the guard only runs the way out.
  useUnsavedGuard: () => ({ leave: (go: () => void) => go() }),
}));
const mockCreate = jest.fn<(userId: string, input: CustomFoodInput) => void>();
jest.mock('@/features/nutrition/food-log.repo', () => ({
  customFoodQuery: () => ({}),
  createCustomFood: (userId: string, input: CustomFoodInput) => mockCreate(userId, input),
  updateCustomFood: jest.fn(),
  deleteCustomFood: jest.fn(),
}));
// The camera and the recognizer are `LabelScan`'s (tested beside it): here a press hands the
// form a reading, as a scan does.
let mockReading: LabelReading;
jest.mock('@/features/nutrition/components/LabelScan', () => {
  const { Pressable, Text } = jest.requireActual<typeof import('react-native')>('react-native');
  const React = jest.requireActual<typeof import('react')>('react');
  return {
    LabelScan: ({ onRead }: { onRead: (r: LabelReading) => void }) =>
      React.createElement(
        Pressable,
        { accessibilityRole: 'button', onPress: () => onRead(mockReading) },
        React.createElement(Text, null, 'Scan'),
      ),
  };
});

const field = (name: string) => screen.getByLabelText(name);

describe('a new food from a scanned label', () => {
  beforeEach(() => {
    settings.setLocale('en');
    settings.setNumberFormat('system');
    jest.clearAllMocks();
    mockReading = readLabel(
      [
        'Tamaño de la porción 30 g',
        'Por 100 g Por porción',
        'Contenido energético 1966 kJ (470 kcal) 590 kJ (141 kcal)',
        'Proteínas 6.8 g 2.0 g',
        'Grasas totales 23 g 6.9 g',
        'Hidratos de carbono disponibles 59 g 17.7 g',
      ].map((text) => ({ text })),
    );
  });

  it('fills what was read, tags it until edited, and saves only on Save', async () => {
    await renderWithProviders(<NewFood />);
    await fireEvent.press(screen.getByRole('button', { name: 'Scan' }));

    expect(field('Calories').props.value).toBe('470');
    expect(field('Protein (g)').props.value).toBe('6.8');
    expect(field('Carbs (g)').props.value).toBe('59');
    expect(field('Fat (g)').props.value).toBe('23');
    expect(field('Serving (g)').props.value).toBe('30');
    // Fiber was not on the label: left as it was, untagged.
    expect(field('Fiber (g)').props.value).toBe('');
    expect(screen.getAllByText('From the label')).toHaveLength(5);

    await fireEvent.changeText(field('Protein (g)'), '7');
    expect(screen.getAllByText('From the label')).toHaveLength(4);

    // Nothing is written by the scan; the name is still the lifter's to give.
    expect(mockCreate).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    await fireEvent.changeText(field('Name'), 'Galletas de avena');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(mockCreate).toHaveBeenCalledWith('u1', {
      name: 'Galletas de avena',
      kcal: 470,
      proteinG: 7,
      carbsG: 59,
      fatG: 23,
      fiberG: 0,
      servingG: 30,
    });
  });
});
