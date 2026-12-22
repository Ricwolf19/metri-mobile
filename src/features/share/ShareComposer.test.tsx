import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, screen } from '@testing-library/react-native';
import { Dimensions } from 'react-native';

import type { ShareOutcome } from '@/lib/share-file';
import { settings } from '@/lib/storage';
import type { CaptureSize } from '@/lib/useShareCard';
import { renderWithProviders } from '@/test/render';

import type { SessionSummary } from '../training/session.repo';
import type { SessionShareData } from './models';
import { ShareComposer } from './ShareComposer';

// Jest hoists `jest.mock` above the imports: only `mock`-prefixed names may be
// captured by a factory, and only read lazily (inside the returned functions).
const mockShare = jest.fn<(size?: CaptureSize) => Promise<ShareOutcome | null>>();
const mockRef = { current: null };
jest.mock('@/lib/useShareCard', () => ({
  useShareCard: () => ({ ref: mockRef, share: mockShare, busy: false }),
}));
// Sentry starts a timer at import that would keep Jest running.
jest.mock('@/lib/telemetry', () => ({ captureError: jest.fn() }));
const mockToast = { success: jest.fn(), error: jest.fn(), info: jest.fn() };
// The card has its own test: here it names its style, its format and whether
// it carries the capture ref, so the composer's wiring is what is asserted.
jest.mock('@/components/ui', () => {
  const { createElement } = jest.requireActual<typeof import('react')>('react');
  const { Text } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    ...jest.requireActual<object>('@/components/ui'),
    useToast: () => mockToast,
    ShareCard: ({
      model,
      format,
      ref,
    }: {
      model: { look: string };
      format: string;
      ref?: unknown;
    }) => createElement(Text, null, `card ${model.look} ${format}${ref ? ' captured' : ''}`),
  };
});

const exercise = (record: boolean) => ({
  exerciseId: 'bench',
  name: 'Bench Press',
  topKg: 100,
  topReps: 6,
  isPr: record,
  record: record ? { kind: 'weight' as const, weightKg: 100, reps: 6, e1rmKg: null } : null,
  baseline: false,
  loadless: false,
});

const data = (records: boolean): SessionShareData => {
  const summary: SessionSummary = {
    volumeKg: 5400,
    setCount: 18,
    durationSeconds: 3660,
    missedSets: 0,
    prs: [],
    exercises: [exercise(records)],
    plannedSets: 18,
    top: null,
  };
  return { summary, splitName: 'Side A', programLine: 'Week 3', unit: 'kg' };
};

const open = (records = true) => renderWithProviders(<ShareComposer data={data(records)} />);

const shareNow = async () => {
  await fireEvent.press(screen.getByRole('button', { name: 'Share' }));
  return mockShare.mock.calls.at(-1)?.[0];
};

/** The pager: the one sideways scroller, whose pages are the window's width. */
const swipeTo = async (page: number) => {
  const [pager] = screen.container.queryAll(
    (n) => n.type === 'RCTScrollView' && !!n.props.horizontal,
  );
  const x = page * Dimensions.get('window').width;
  await fireEvent(pager, 'momentumScrollEnd', { nativeEvent: { contentOffset: { x, y: 0 } } });
};

describe('ShareComposer', () => {
  beforeEach(() => {
    settings.setLocale('en');
    jest.clearAllMocks();
    mockShare.mockResolvedValue('shared');
  });

  it('opens on the summary as a story and shares it 1080 × 1920', async () => {
    await open();
    expect(screen.getByRole('radio', { name: 'Summary', checked: true })).toBeOnTheScreen();
    expect(screen.getByRole('radio', { name: 'Story', checked: true })).toBeOnTheScreen();
    // Every style is laid side by side; only the one in view is captured.
    expect(screen.getByText('card summary story captured')).toBeOnTheScreen();
    expect(screen.getByText('card records story')).toBeOnTheScreen();
    expect(screen.getByText('card sticker story')).toBeOnTheScreen();
    expect(await shareNow()).toEqual({ width: 1080, height: 1920 });
  });

  it('switches the format: a square leaves 1080 × 1080', async () => {
    await open();
    await fireEvent.press(screen.getByRole('radio', { name: 'Square' }));
    expect(screen.getByText('card summary square captured')).toBeOnTheScreen();
    expect(screen.getByText('For a post or a chat.')).toBeOnTheScreen();
    expect(await shareNow()).toEqual({ width: 1080, height: 1080 });
  });

  it('switches the style by name, and the capture follows it', async () => {
    await open();
    await fireEvent.press(screen.getByRole('radio', { name: 'Records' }));
    expect(screen.getByText('card records story captured')).toBeOnTheScreen();
    expect(screen.getByText('card summary story')).toBeOnTheScreen();
    expect(await shareNow()).toEqual({ width: 1080, height: 1920 });
  });

  it('settles on the style a swipe comes to rest on', async () => {
    await open();
    await swipeTo(1);
    expect(screen.getByRole('radio', { name: 'Records', checked: true })).toBeOnTheScreen();
    expect(screen.getByText('card records story captured')).toBeOnTheScreen();
    await swipeTo(2);
    expect(screen.getByRole('radio', { name: 'Sticker', checked: true })).toBeOnTheScreen();
    expect(await shareNow()).toEqual({ width: 1080, height: 810 });
  });

  it('captures the page under the finger mid-drag, and a release on a page settles it', async () => {
    await open();
    const [pager] = screen.container.queryAll(
      (n) => n.type === 'RCTScrollView' && !!n.props.horizontal,
    );
    const at = (page: number) => ({
      nativeEvent: { contentOffset: { x: page * Dimensions.get('window').width, y: 0 } },
    });
    // A fling still under way: past halfway to Records, no momentum end yet.
    await fireEvent(pager, 'scrollBeginDrag', at(0));
    await fireEvent(pager, 'scroll', at(0.6));
    expect(screen.getByText('card records story captured')).toBeOnTheScreen();
    expect(await shareNow()).toEqual({ width: 1080, height: 1920 });
    // Released right on the sticker's page: iOS sends no momentum end for it.
    await fireEvent(pager, 'scrollEndDrag', at(2));
    expect(screen.getByRole('radio', { name: 'Sticker', checked: true })).toBeOnTheScreen();
    expect(await shareNow()).toEqual({ width: 1080, height: 810 });
  });

  it('jumps from the style picker without flicking through the pages between', async () => {
    await open();
    await fireEvent.press(screen.getByRole('radio', { name: 'Sticker' }));
    const [pager] = screen.container.queryAll(
      (n) => n.type === 'RCTScrollView' && !!n.props.horizontal,
    );
    // The pager's own animated scroll passes Records on the way: ignored.
    await fireEvent(pager, 'scroll', {
      nativeEvent: { contentOffset: { x: Dimensions.get('window').width, y: 0 } },
    });
    expect(screen.getByRole('radio', { name: 'Sticker', checked: true })).toBeOnTheScreen();
  });

  it('keeps the sticker its own transparent shape: the format stays in view, inert', async () => {
    await open();
    await fireEvent.press(screen.getByRole('radio', { name: 'Sticker' }));
    expect(screen.getByRole('radio', { name: 'Story' })).toBeDisabled();
    expect(screen.getByRole('radio', { name: 'Square' })).toBeDisabled();
    expect(
      screen.getByText('No background: lay it over your own photo in a story.'),
    ).toBeOnTheScreen();
    expect(await shareNow()).toEqual({ width: 1080, height: 810 });
  });

  it('offers no records style for a session that set none', async () => {
    await open(false);
    expect(screen.getByRole('radio', { name: 'Summary' })).toBeOnTheScreen();
    expect(screen.getByRole('radio', { name: 'Sticker' })).toBeOnTheScreen();
    expect(screen.queryByRole('radio', { name: 'Records' })).toBeNull();
    expect(screen.queryByText(/^card records/)).toBeNull();
  });

  it('tells the lifter only when sharing really failed', async () => {
    await open();
    mockShare.mockResolvedValueOnce('dismissed');
    await shareNow();
    expect(mockToast.error).not.toHaveBeenCalled();
    mockShare.mockResolvedValueOnce('failed');
    await shareNow();
    expect(mockToast.error).toHaveBeenCalledWith('Could not share right now.');
  });
});
