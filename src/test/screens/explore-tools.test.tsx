import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, screen } from '@testing-library/react-native';

import Explore from '@/app/explore';
import { CALC_CONTENT } from '@/features/calculators/content';
import { settings } from '@/lib/storage';
import { renderWithProviders } from '@/test/render';

// Screens live in `src/app`, where Expo Router would read a test file as a route: their
// tests sit here. The guides' half has its own (`explore.test.tsx`).
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default,
);
// The topic browser is a sheet: the gesture handler's native module is not registered
// under Jest, so its own mock stands in (as in Sheet.test).
jest.mock('react-native-gesture-handler/lib/commonjs/RNGestureHandlerModule', () =>
  jest.requireActual('react-native-gesture-handler/lib/commonjs/mocks/mocks'),
);
const mockPush = jest.fn();
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  return {
    ...jest.requireActual<object>('expo-router'),
    useFocusEffect: (effect: () => void | (() => void)) => useEffect(effect, [effect]),
    useLocalSearchParams: () => ({}),
    useNavigation: () => ({ addListener: () => () => {} }),
    useRouter: () => ({ back: () => {}, push: mockPush }),
  };
});

const openTools = async (tools = 'Tools') => {
  await renderWithProviders(<Explore />);
  await fireEvent.press(screen.getByRole('radio', { name: tools }));
};

describe('the tools of Guides & tools', () => {
  beforeEach(() => {
    settings.setLocale('en');
    jest.clearAllMocks();
  });

  // Owner's call, 2026-12-01: the web's three groups, each named and said in a line.
  it('heads each of the three groups with a line saying what it holds', async () => {
    await openTools();
    for (const [group, line] of [
      ['Energy & nutrition', /^Your daily calories/],
      ['Body', /^Where your body stands/],
      ['Training', /^Your max, the plates/],
    ] as const) {
      expect(screen.getByText(group)).toBeTruthy();
      expect(screen.getByText(line)).toBeTruthy();
    }
  });

  it("makes each tool a card with the web's name and what it works out", async () => {
    await openTools();
    const tdee = screen.getByRole('button', { name: /^TDEE Calculator\./ });
    expect(tdee.props.accessibilityLabel).toBe(`TDEE Calculator. ${CALC_CONTENT.tdee.en.tagline}`);
    await fireEvent.press(tdee);
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/calculators/[id]',
      params: { id: 'tdee' },
    });
  });

  it('carries the lb ↔ kg converter and the exercise library under Training', async () => {
    await openTools();
    await fireEvent.press(screen.getByText('lb ↔ kg Converter'));
    expect(mockPush).toHaveBeenLastCalledWith({
      pathname: '/calculators/[id]',
      params: { id: 'lbkg' },
    });
    await fireEvent.press(screen.getByText('Exercises'));
    expect(mockPush).toHaveBeenLastCalledWith('/training/exercises');
  });

  it('finds a tool by what it works out', async () => {
    await renderWithProviders(<Explore />);
    await fireEvent.changeText(screen.getByPlaceholderText('Search'), 'maintenance calories');
    expect(screen.getByText('TDEE Calculator')).toBeTruthy();
    expect(screen.queryByText('1RM Calculator')).toBeNull();
  });

  it('reads in Spanish', async () => {
    settings.setLocale('es');
    await openTools('Herramientas');
    expect(screen.getByText('Energía y nutrición')).toBeTruthy();
    expect(screen.getByText('Conversor lb ↔ kg')).toBeTruthy();
    expect(screen.getByText(CALC_CONTENT.lbkg.es.tagline)).toBeTruthy();
  });
});
