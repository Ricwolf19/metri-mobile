import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { settings } from '@/lib/storage';
import { renderWithProviders } from '@/test/render';

import { TabScreen } from './TabScreen';

// Jest hoists `jest.mock` above the imports: only `mock`-prefixed names may be
// captured by a factory, and only read lazily (inside the returned functions).
const mockOpen = jest.fn();
const mockScreen = jest.fn();
jest.mock('@/features/spotlight/context', () => ({
  useSpotlight: () => ({ open: mockOpen }),
}));
// The frame's own behaviour (keyboard, bar, pull at the top) is `Screen`'s, tested
// there; here only what a tab hands it matters.
jest.mock('./ui/Screen', () => ({
  Screen: (props: { children: React.ReactNode }) => {
    mockScreen(props);
    return props.children;
  },
}));
// The jump row holds its section list, a sheet (SectionJump.test.tsx).
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default,
);
jest.mock('react-native-gesture-handler/lib/commonjs/RNGestureHandlerModule', () =>
  jest.requireActual('react-native-gesture-handler/lib/commonjs/mocks/mocks'),
);
// The row's controls (avatar, sync, menu) are `TabHeader`'s, tested there.
jest.mock('./TabHeader', () => {
  const { Text: MockText } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    TabHeader: ({ title, subtitle }: { title: string; subtitle?: string }) => (
      <MockText>{subtitle ? `${title} / ${subtitle}` : title}</MockText>
    ),
  };
});

describe('TabScreen', () => {
  beforeEach(() => {
    settings.setLocale('en');
    jest.clearAllMocks();
  });

  // Every tab is the same frame: a scroll screen under the status bar only (the
  // docked bar holds the bottom inset) that opens the spotlight on a pull at its top.
  it('frames a tab as a scroll screen that opens the spotlight', async () => {
    await renderWithProviders(
      <TabScreen title="Nutrition" subtitle="What you ate today.">
        <Text>Body</Text>
      </TabScreen>,
    );
    expect(mockScreen).toHaveBeenCalledWith(
      expect.objectContaining({ scroll: true, edges: ['top'], onPullHold: mockOpen }),
    );
    expect(screen.getByText('Nutrition / What you ate today.')).toBeTruthy();
    expect(screen.getByText('Body')).toBeTruthy();
  });

  it('has no jump row, and lays nothing over the page, when the tab names no sections', async () => {
    await renderWithProviders(
      <TabScreen title="Home">
        <Text>Body</Text>
      </TabScreen>,
    );
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    const props = mockScreen.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(props.overlay).toBeUndefined();
    expect(props.scrollRef).toBeUndefined();
  });

  // The row sits in the content under the title; its pinned copy is the
  // screen's overlay, OUTSIDE the scroll view (owner's report, 2026-12-10: a
  // sticky header's chips missed taps), and the screen hands it the scroll view.
  it('puts the jump row under the title, and its pinned copy over the page', async () => {
    await renderWithProviders(
      <TabScreen
        title="Nutrition"
        jump={[
          { id: 'today', label: 'diary.today' },
          { id: 'reports', label: 'reports.title' },
        ]}
      >
        <Text>Body</Text>
      </TabScreen>,
    );
    expect(screen.getByText('Today')).toBeTruthy();
    expect(screen.getByText('Reports')).toBeTruthy();
    const props = mockScreen.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(props).toEqual(
      expect.objectContaining({
        scrollRef: expect.anything(),
        scrollListener: expect.objectContaining({ onScroll: expect.any(Function) }),
        overlay: expect.anything(),
      }),
    );
    expect(props.stickyHeaderIndices).toBeUndefined();
  });
});
