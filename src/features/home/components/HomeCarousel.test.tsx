import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, screen } from '@testing-library/react-native';
import { Dimensions, StyleSheet } from 'react-native';

import { SCREEN_GUTTER } from '@/components/ui';
import { settings, storage } from '@/lib/storage';
import { renderWithProviders } from '@/test/render';

import { HomeCarousel } from './HomeCarousel';

const mockPush = jest.fn();
// The carousel is on the screen in focus: its focus effects run as plain effects.
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  return {
    ...jest.requireActual<object>('expo-router'),
    useFocusEffect: (effect: () => void | (() => void)) => useEffect(effect, [effect]),
    useNavigation: () => ({ addListener: () => () => {}, isFocused: () => true }),
    useRouter: () => ({ push: mockPush, navigate: jest.fn() }),
  };
});
jest.mock('@/features/auth/auth-context', () => ({ useAuth: () => ({ isLocalOnly: false }) }));
jest.mock('@/features/widget/pin', () => ({ pinWidget: async () => true }));

const WIDTH = 340;
const PAGE = WIDTH + SCREEN_GUTTER * 2;

const show = async () => {
  await renderWithProviders(<HomeCarousel phase={null} day={0} />);
  await fireEvent(screen.getByTestId('carousel'), 'layout', {
    nativeEvent: { layout: { width: WIDTH, height: 200, x: 0, y: 0 } },
  });
};

/** The page the dots mark as current. */
const currentPage = () =>
  screen
    .getAllByTestId(/^carousel-dot/, { includeHiddenElements: true })
    .findIndex((dot) => dot.props.testID === 'carousel-dot-current');

describe("Home's carousel", () => {
  beforeEach(() => {
    storage.clearAll();
    settings.setLocale('en');
    jest.clearAllMocks();
  });

  it('heads its cards with "For you"', async () => {
    await show();
    expect(screen.getByRole('header', { name: 'For you' })).toBeTruthy();
    // Two guides, the tip and the knowledge base.
    expect(screen.getAllByTestId(/^carousel-dot/, { includeHiddenElements: true })).toHaveLength(4);
  });

  // Owner's report, 2026-12-21: "For you" looked broken. Until its own layout landed (and
  // again after every remount — the row is keyed by its cards) a page was the gutter twice
  // over, 35 dp, so each card's text had no width at all. Every card is on the phone.
  it('draws its cards a screen wide on the first frame, with no layout and no network', async () => {
    await renderWithProviders(<HomeCarousel phase={null} day={0} />);
    const pages = screen.getAllByTestId('carousel-page');
    expect(pages).toHaveLength(4);
    for (const page of pages)
      expect(StyleSheet.flatten(page.props.style).width).toBe(Dimensions.get('window').width);
    expect(screen.getAllByRole('button', { name: /^Guide · To start\./ })).toHaveLength(2);
    expect(screen.getByText('metri tip')).toBeTruthy();
  });

  // The owner's "For you with nothing under it": Android's horizontal scroll view keeps its
  // offset when its content shrinks, so putting away the card on screen — the last one,
  // which "Open the guides" does on its way out — left the row scrolled past its end.
  it('starts a fresh row on its first card when the card on screen is put away', async () => {
    await show();
    const before = screen.getByTestId('carousel-pages');
    await fireEvent(before, 'momentumScrollEnd', {
      nativeEvent: { contentOffset: { x: 3 * PAGE, y: 0 } },
    });
    expect(currentPage()).toBe(3);

    await fireEvent.press(screen.getByRole('button', { name: /^Guides & tools\. Learn before/ }));
    expect(mockPush).toHaveBeenCalledWith('/explore');

    await fireEvent(screen.getByTestId('carousel'), 'layout', {
      nativeEvent: { layout: { width: WIDTH, height: 200, x: 0, y: 0 } },
    });
    // A new scroll view, so its native offset starts at the first page — not the old
    // scroll view clamped to a page its offset no longer shows.
    expect(screen.getByTestId('carousel-pages')).not.toBe(before);
    expect(currentPage()).toBe(0);
    expect(screen.getAllByTestId(/^carousel-dot/, { includeHiddenElements: true })).toHaveLength(3);
    expect(screen.queryByText('Learn before you lift')).toBeNull();
  });
});
