import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Dimensions, StyleSheet, Text } from 'react-native';

import { renderWithProviders } from '@/test/render';

import { Carousel, CAROUSEL_INTERVAL_MS } from './Carousel';

let mockReduced = false;
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual<object>('react-native-reanimated/mock'),
  useReducedMotion: () => mockReduced,
}));
// The carousel is the screen in focus: its focus effect runs as a plain effect.
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  return {
    ...jest.requireActual<object>('expo-router'),
    useFocusEffect: (effect: () => void | (() => void)) => useEffect(effect, [effect]),
  };
});

const PAGES = ['One', 'Two', 'Three'].map((word) => ({ key: word, node: <Text>{word}</Text> }));

const render = async (pages = PAGES) => {
  await renderWithProviders(<Carousel pages={pages} />);
  await fireEvent(screen.getByTestId('carousel'), 'layout', {
    nativeEvent: { layout: { width: 300, height: 120, x: 0, y: 0 } },
  });
};

/** The page the dots mark as current. */
const currentPage = () =>
  screen
    .getAllByTestId(/^carousel-dot/, { includeHiddenElements: true })
    .findIndex((dot) => dot.props.testID === 'carousel-dot-current');

const wait = (ms: number) => act(async () => jest.advanceTimersByTime(ms));

describe('Carousel', () => {
  beforeEach(() => {
    mockReduced = false;
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('moves on a page at a time and comes back round to the first', async () => {
    await render();
    expect(currentPage()).toBe(0);
    await wait(CAROUSEL_INTERVAL_MS - 1);
    expect(currentPage()).toBe(0);
    await wait(1);
    expect(currentPage()).toBe(1);
    await wait(CAROUSEL_INTERVAL_MS);
    expect(currentPage()).toBe(2);
    await wait(CAROUSEL_INTERVAL_MS);
    expect(currentPage()).toBe(0);
  });

  it('holds still while a finger is on it, and starts the full wait again after', async () => {
    await render();
    const pages = screen.getByTestId('carousel-pages');
    await fireEvent(pages, 'touchStart');
    await wait(CAROUSEL_INTERVAL_MS * 3);
    expect(currentPage()).toBe(0);
    await fireEvent(pages, 'touchEnd');
    await wait(CAROUSEL_INTERVAL_MS - 1);
    expect(currentPage()).toBe(0);
    await wait(1);
    expect(currentPage()).toBe(1);
  });

  it('follows a swipe to the page it settles on', async () => {
    await render();
    await fireEvent(screen.getByTestId('carousel-pages'), 'momentumScrollEnd', {
      nativeEvent: { contentOffset: { x: 600, y: 0 } },
    });
    expect(currentPage()).toBe(2);
  });

  it('never moves by itself under reduced motion', async () => {
    mockReduced = true;
    await render();
    await wait(CAROUSEL_INTERVAL_MS * 3);
    expect(currentPage()).toBe(0);
    // A swipe still pages.
    await fireEvent(screen.getByTestId('carousel-pages'), 'momentumScrollEnd', {
      nativeEvent: { contentOffset: { x: 300, y: 0 } },
    });
    expect(currentPage()).toBe(1);
  });

  // Content moving under a screen reader is content the reader loses.
  it('never moves by itself under a screen reader', async () => {
    jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(true);
    await render();
    await wait(CAROUSEL_INTERVAL_MS * 3);
    expect(currentPage()).toBe(0);
  });

  // An advance is not news: nothing in it is a live region.
  it('announces nothing as it moves', async () => {
    await render();
    await wait(CAROUSEL_INTERVAL_MS);
    const live = screen.container.queryAll(
      (n) => n.props.accessibilityLiveRegion != null || n.props['aria-live'] != null,
    );
    expect(live).toHaveLength(0);
  });

  // Gated on its own layout, the first frame — and the first after every remount (Home keys
  // it by its cards) — drew the dots over nothing: "For you" looked broken (2026-12-21).
  // Before, a page was `bleed * 2` wide until then: its content had no width at all.
  it('draws its pages a window wide on the first frame, before its layout lands', async () => {
    await renderWithProviders(<Carousel pages={PAGES} bleed={10} />);
    const [page] = screen.getAllByTestId('carousel-page');
    expect(StyleSheet.flatten(page.props.style)).toMatchObject({
      width: Dimensions.get('window').width,
      paddingHorizontal: 10,
    });
  });

  it('shows one page alone, with no dots and no timer', async () => {
    await render(PAGES.slice(0, 1));
    expect(screen.getByText('One')).toBeTruthy();
    expect(screen.queryAllByTestId(/^carousel-dot/, { includeHiddenElements: true })).toHaveLength(
      0,
    );
  });
});
