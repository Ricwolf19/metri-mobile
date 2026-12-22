import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, screen } from '@testing-library/react-native';

import Explore from '@/app/explore';
import { CALC_CONTENT } from '@/features/calculators/content';
import { en } from '@/features/docs/content/en';
import { markDocRead } from '@/features/docs/read-marks';
import { settings } from '@/lib/storage';
import { renderWithProviders } from '@/test/render';

// Screens live in `src/app`, where Expo Router would read a test file as a route: their
// tests sit here.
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
const mockBack = jest.fn();
// A screen rendered here is the one in focus: its focus effect runs as a plain effect, and no
// transition ever ends (the deferred topics wait out their fallback).
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  return {
    ...jest.requireActual<object>('expo-router'),
    useFocusEffect: (effect: () => void | (() => void)) => useEffect(effect, [effect]),
    useLocalSearchParams: () => ({}),
    useNavigation: () => ({ addListener: () => () => {} }),
    useRouter: () => ({ back: mockBack, push: mockPush }),
  };
});

describe('the knowledge base', () => {
  beforeEach(() => {
    settings.setLocale('en');
    jest.clearAllMocks();
  });

  // Owner's call, 2026-12-01: four tabs, and the knowledge base one tap away from the book in
  // every tab's header — a nested screen, so its way out is Back, not a tab.
  it('is a nested screen: a top bar with Back and its title, no tab header', async () => {
    await renderWithProviders(<Explore />);
    // The bar's title is the first heading; the sections' labels follow it.
    expect(screen.getAllByRole('header')[0].props.children).toBe('Guides & tools');
    await fireEvent.press(screen.getByRole('button', { name: 'Go back' }));
    expect(mockBack).toHaveBeenCalledTimes(1);
    // The tab header's controls (the guides, the menu) are a tab's own.
    expect(screen.queryByRole('button', { name: 'More options' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Guides & tools' })).toBeNull();
  });

  // The quick answers' glyph left the header for the book: they open first in here instead.
  it('leads with the quick answers, then the knowledge check', async () => {
    await renderWithProviders(<Explore />);
    // Host texts in render order: the answers come before the check and every topic.
    const texts = screen.container
      .queryAll((n) => typeof n.type === 'string' && typeof n.props.children === 'string')
      .map((n) => n.props.children as string);
    const answers = texts.indexOf('Quick answers');
    expect(answers).toBeGreaterThanOrEqual(0);
    expect(answers).toBeLessThan(texts.indexOf('Knowledge check'));
    expect(answers).toBeLessThan(texts.indexOf('Getting started'));
    await fireEvent.press(screen.getByText('Quick answers'));
    expect(mockPush).toHaveBeenCalledWith('/faq');
  });

  it('finds the quick answers by name in its search', async () => {
    await renderWithProviders(<Explore />);
    await fireEvent.changeText(screen.getByPlaceholderText('Search'), 'quick ans');
    await fireEvent.press(screen.getByText('Quick answers'));
    expect(mockPush).toHaveBeenCalledWith('/faq');
  });

  // The guides' search ignores accents; the tools' did not, so "proteina" found the
  // guides about protein and missed its calculator ("Calculadora de Proteína").
  it('finds a calculator with the accents left out, as it finds a guide', async () => {
    settings.setLocale('es');
    await renderWithProviders(<Explore />);
    await fireEvent.changeText(screen.getByPlaceholderText('Buscar'), 'proteina');
    await fireEvent.press(screen.getByText(CALC_CONTENT.protein.es.h1));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/calculators/[id]',
      params: { id: 'protein' },
    });
  });

  // Owner's call, 2026-12-01: the same split as metrifitness.com — its docs sections for the
  // guides, its three calculator groups for the tools.
  it("lists the guides under the web's sections, each with its description", async () => {
    await renderWithProviders(<Explore />);
    expect(screen.getByText('Getting started')).toBeTruthy();
    // The description is metrifitness.com's, generated: read from the content, never pinned here.
    const welcome = en.find((d) => d.id === 'welcome');
    expect(screen.getByText(welcome?.description ?? 'missing welcome')).toBeTruthy();
    await fireEvent.press(screen.getByText('What is metri?'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/docs/[id]', params: { id: 'welcome' } });
  });

  it('marks a guide read to its end, by a glyph and a word', async () => {
    markDocRead('welcome');
    await renderWithProviders(<Explore />);
    const welcome = screen.getByRole('button', { name: /^What is metri\?\./ });
    expect(welcome.props.accessibilityLabel).toMatch(/\. Read$/);
    const app = screen.getByRole('button', { name: /^The metri app\./ });
    expect(app.props.accessibilityLabel).not.toMatch(/\. Read$/);
  });

  it("shows the calculators in the web's three groups under Tools", async () => {
    await renderWithProviders(<Explore />);
    await fireEvent.press(screen.getByRole('radio', { name: 'Tools' }));
    for (const group of ['Energy & nutrition', 'Body', 'Training'])
      expect(screen.getByText(group)).toBeTruthy();
    expect(screen.queryByText('What is metri?')).toBeNull();
  });

  it('opens every guide as a tree from the bar', async () => {
    await renderWithProviders(<Explore />);
    await fireEvent.press(screen.getByRole('button', { name: 'Browse guides' }));
    expect(screen.getByText('All guides')).toBeTruthy();
  });
});
