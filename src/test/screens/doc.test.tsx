import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, screen } from '@testing-library/react-native';

import DocDetail from '@/app/docs/[id]';
import { SETTLE_MS } from '@/features/docs/reveal';
import { settings } from '@/lib/storage';
import { renderWithProviders } from '@/test/render';

// Screens live in `src/app`, where Expo Router would read a test file as a route: their
// tests sit here.
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default,
);
// "On this page" and the topic browser are sheets: the gesture handler's native module is
// not registered under Jest, so its own mock stands in (as in Sheet.test).
jest.mock('react-native-gesture-handler/lib/commonjs/RNGestureHandlerModule', () =>
  jest.requireActual('react-native-gesture-handler/lib/commonjs/mocks/mocks'),
);
const mockPush = jest.fn();
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  return {
    ...jest.requireActual<object>('expo-router'),
    useFocusEffect: (effect: () => void | (() => void)) => useEffect(effect, [effect]),
    useLocalSearchParams: () => mockParams,
    useNavigation: () => ({ addListener: () => () => {} }),
    useRouter: () => ({ back: jest.fn(), push: mockPush }),
  };
});

const open = async (id: string) => {
  mockParams = { id };
  await renderWithProviders(<DocDetail />);
};

/** A frame at a time: a timer set by a render (each section's `Deferred`) runs in a later step. */
const advance = async (ms: number) => {
  for (let left = ms; left > 0; left -= 16) {
    await act(async () => {
      jest.advanceTimersByTime(Math.min(16, left));
    });
  }
};

const LOADING = 'Loading…';

/** The body's sections, mounted under the skeleton: hidden from a screen reader until shown. */
const pieces = () => screen.queryAllByTestId(/^doc-piece-/, { includeHiddenElements: true });

/** The push ends (no `transitionEnd` here: the 450 ms fallback) and the sections mount a frame apart. */
const mountBody = () => advance(800);

const layOut = async (index: number) =>
  fireEvent(pieces()[index], 'layout', {
    nativeEvent: { layout: { x: 0, y: index * 400, width: 360, height: 400 } },
  });

/** Every section mounts and lays out, and nothing moves for a beat (`DocBody.test`). */
const layOutBody = async () => {
  await mountBody();
  for (const i of pieces().keys()) await layOut(i);
  await advance(SETTLE_MS);
};

describe('a guide', () => {
  beforeEach(() => {
    settings.setLocale('en');
    jest.clearAllMocks();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  // Owner's call, 2026-12-01: a guide reads like a page of metrifitness.com's docs — its section
  // in the bar, a big title and the description in the page.
  it('names its section in the bar and carries its own title and description', async () => {
    await open('progressive-overload');
    const [bar, title] = screen.getAllByRole('header');
    expect(bar.props.children).toBe('Training');
    expect(title.props.children).toBe('Progressive overload');
    expect(
      screen.getByText(
        'The one principle that drives every gain, and practical ways to apply it without burning out.',
      ),
    ).toBeTruthy();
  });

  it('lists its sections under "On this page"', async () => {
    await open('progressive-overload');
    await fireEvent.press(screen.getByRole('button', { name: 'On this page' }));
    expect(screen.getByText('Ways to add load')).toBeTruthy();
    expect(screen.getByText('Sources & references')).toBeTruthy();
  });

  // Owner's call, 2026-12-03: no watching a long guide draw itself section by section while
  // the pager and the links under it move — a skeleton of the page, then the body whole. The
  // waiting rules (a beat of stillness, the cap, reduced motion) are `DocBody.test`'s.
  it('keeps its big title in view over a skeleton, then shows the body and its pager at once', async () => {
    jest.useFakeTimers();
    await open('progressive-overload');
    expect(screen.getAllByRole('header')[1].props.children).toBe('Progressive overload');
    expect(screen.getByLabelText(LOADING)).toBeTruthy();

    await mountBody();
    const count = pieces().length;
    expect(count).toBeGreaterThan(1);
    // Laid out out of sight: no section, and no pager, until the last one is in.
    for (const i of pieces().keys()) if (i < count - 1) await layOut(i);
    await advance(SETTLE_MS * 2);
    expect(screen.getByLabelText(LOADING)).toBeTruthy();
    expect(screen.queryAllByTestId(/^doc-piece-/)).toHaveLength(0);
    expect(screen.queryByRole('button', { name: /^Next:/ })).toBeNull();

    await layOut(count - 1);
    await advance(SETTLE_MS);
    expect(screen.queryByLabelText(LOADING)).toBeNull();
    expect(screen.queryAllByTestId(/^doc-piece-/)).toHaveLength(count);
    expect(
      screen.getByRole('button', { name: 'Next: Intensity & proximity to failure' }),
    ).toBeTruthy();
  });

  // Reading on stays inside the section; the first guide of one has nothing before it.
  it('pages to the next guide of its section, never across', async () => {
    jest.useFakeTimers();
    // The section's first guide: nothing before it, though another section ends there.
    await open('why-training-matters');
    await layOutBody();
    expect(screen.queryByRole('button', { name: /^Previous:/ })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Next: Progressive overload' }));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/docs/[id]',
      params: { id: 'progressive-overload' },
    });
  });

  it('opens the tree on its own section and guide, and goes to another', async () => {
    await open('progressive-overload');
    await fireEvent.press(screen.getByRole('button', { name: 'Browse guides' }));
    // Its section is open, and its own sections are listed under it.
    expect(screen.getAllByText('Ways to add load').length).toBeGreaterThan(0);
    await fireEvent.press(screen.getByRole('button', { name: 'Recovery' }));
    await fireEvent.press(screen.getByText('Improve your sleep quality'));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/docs/[id]',
      params: { id: 'sleep-quality' },
    });
  });

  it('scrolls to a section of itself instead of opening itself again', async () => {
    await open('progressive-overload');
    await fireEvent.press(screen.getByRole('button', { name: 'Browse guides' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Double progression' }));
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('opens at a section of another guide from the tree', async () => {
    await open('progressive-overload');
    await fireEvent.press(screen.getByRole('button', { name: 'Browse guides' }));
    await fireEvent.press(
      screen.getByRole('button', { name: 'Sections of Intensity & proximity to failure' }),
    );
    await fireEvent.press(screen.getByRole('button', { name: 'What RIR means' }));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/docs/[id]',
      params: { id: 'training-intensity', section: 'what-rir-means' },
    });
  });
});
