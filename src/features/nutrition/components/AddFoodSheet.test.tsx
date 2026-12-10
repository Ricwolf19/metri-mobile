import { describe, expect, it, jest } from '@jest/globals';
import { screen } from '@testing-library/react-native';

import { renderWithProviders } from '@/test/render';

import { AddFoodSheet } from './AddFoodSheet';

// The sheet's surface (a Modal driven by gestures and the keyboard) is not under test here, only
// the stops the add sheet asks of it; the search inside it is `FoodLogger.test`'s.
type SheetProps = { snapPoints?: string[]; openFull?: boolean; fill?: boolean };
const mockSheetProps = jest.fn<(props: SheetProps) => void>();
jest.mock('@/components/ui/Sheet', () => ({
  PICKER_STOPS: [],
  Sheet: ({
    visible,
    children,
    onClose: _onClose,
    ...rest
  }: SheetProps & { visible: boolean; children: React.ReactNode; onClose: () => void }) => {
    mockSheetProps(rest);
    return visible ? children : null;
  },
}));
jest.mock('./FoodLogger', () => {
  const { createElement } = jest.requireActual<typeof import('react')>('react');
  const { Text: MockText } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    FoodLogger: ({ initialMeal }: { initialMeal: string }) =>
      createElement(MockText, null, `logger:${initialMeal}`),
  };
});
jest.mock('expo-router', () => ({
  ...jest.requireActual<object>('expo-router'),
  useRouter: () => ({ push: () => {} }),
}));

describe('AddFoodSheet', () => {
  // Owner's call, 2026-12-10: the food search opens as the whole screen, every option in it.
  it('rises at the full stop, its chevron down to a tall one', async () => {
    await renderWithProviders(
      <AddFoodSheet visible onClose={jest.fn()} userId="u1" date="2026-12-10" meal="lunch" />,
    );
    expect(screen.getByText('logger:lunch')).toBeTruthy();
    expect(mockSheetProps).toHaveBeenLastCalledWith(
      expect.objectContaining({ openFull: true, fill: true, snapPoints: ['80%', '100%'] }),
    );
  });
});
