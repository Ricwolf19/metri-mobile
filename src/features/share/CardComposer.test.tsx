import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, screen, within } from '@testing-library/react-native';
import { Text } from 'react-native';

import type { SessionFormat, ShareCardModel } from '@/components/ui';
import type { ShareOutcome } from '@/lib/share-file';
import { settings } from '@/lib/storage';
import type { CaptureSize } from '@/lib/useShareCard';
import { renderWithProviders } from '@/test/render';

import { LiftTrendShare, WeekSetsShare, WeightTrendShare } from './metrics/MetricsShare';
import { CardComposer, type SharePage } from './ShareComposer';

// Jest hoists `jest.mock` above the imports: only `mock`-prefixed names may be
// captured by a factory, and only read lazily (inside the returned functions).
const mockShare = jest.fn<(size?: CaptureSize) => Promise<ShareOutcome | null>>();
const mockRef = { current: null };
jest.mock('@/lib/useShareCard', () => ({
  useShareCard: () => ({ ref: mockRef, share: mockShare, busy: false }),
}));
// A sheet reads the safe area and hosts gestures: their own mocks stand in.
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default,
);
jest.mock('react-native-gesture-handler/lib/commonjs/RNGestureHandlerModule', () =>
  jest.requireActual('react-native-gesture-handler/lib/commonjs/mocks/mocks'),
);
// Sentry starts a timer at import that would keep Jest running.
jest.mock('@/lib/telemetry', () => ({ captureError: jest.fn() }));
// Jest has no SVG transformer (the mark's asset imports as a plain object): the mark draws nothing here.
jest.mock('@/components/ui/BrandMark', () => ({ BrandMark: () => null }));
const mockToast = { success: jest.fn(), error: jest.fn(), info: jest.fn() };
jest.mock('@/components/ui', () => ({
  ...jest.requireActual<object>('@/components/ui'),
  useToast: () => mockToast,
}));
// The week a Metrics card names: no navigator here to tell a focus.
jest.mock('@/lib/useTodayKey', () => ({ useTodayKey: () => '2026-12-03' }));

const footer = 'metrifitness.com · open source';

/** The panel cards, each in the format it is asked for: the real template draws them. */
const day = (format: SessionFormat): ShareCardModel => ({
  look: 'day',
  eyebrow: 'What I ate today',
  title: `Thursday (${format})`,
  footer,
  hero: { label: 'Calories', value: '1,840', unit: 'kcal' },
  gauges: [{ label: 'Protein', value: '142 g', share: 0.9, color: '#38bdf8' }],
  mealsLabel: 'Meals',
  meals: [{ label: 'Lunch', value: '820 kcal', share: 1, color: '#f59e0b' }],
});

const week = (format: SessionFormat): ShareCardModel => ({
  look: 'foodWeek',
  eyebrow: 'My week of eating',
  title: `Week of 30 Nov (${format})`,
  footer,
  hero: { label: 'Daily average', value: '2,133', unit: 'kcal' },
  days: ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((label) => ({ label, share: 0.5 })),
  gauges: [],
});

const calc = (format: SessionFormat): ShareCardModel => ({
  look: 'calc',
  eyebrow: 'My result',
  title: `1RM Calculator (${format})`,
  footer: 'metrifitness.com/tools/1rm-calculator',
  hero: { label: 'Estimated 1RM', value: '116.7', unit: 'kg' },
  inputsLabel: 'Inputs',
  inputs: [{ label: 'Weight', value: '100 kg' }],
  rows: [],
});

const shareNow = async () => {
  await fireEvent.press(screen.getByRole('button', { name: 'Share' }));
  return mockShare.mock.calls.at(-1)?.[0];
};

describe('CardComposer', () => {
  beforeEach(() => {
    settings.setLocale('en');
    jest.clearAllMocks();
    mockShare.mockResolvedValue('shared');
  });

  it('draws a lone card with no style to pick, and its own ways out under the format', async () => {
    const pages: SharePage[] = [{ key: 'calc', label: '1RM Calculator', model: calc }];
    await renderWithProviders(
      <CardComposer
        title="Share this result"
        pages={pages}
        actions={<Text>Open on the web</Text>}
      />,
    );
    expect(screen.getByText('Share this result')).toBeOnTheScreen();
    expect(screen.getByText('1RM Calculator (story)')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: '1RM Calculator' })).toBeNull();
    expect(screen.getByText('Open on the web')).toBeOnTheScreen();
    expect(await shareNow()).toEqual({ width: 1080, height: 1920 });
    await fireEvent.press(screen.getByRole('radio', { name: 'Square' }));
    expect(screen.getByText('1RM Calculator (square)')).toBeOnTheScreen();
    expect(await shareNow()).toEqual({ width: 1080, height: 1080 });
  });

  it('offers the day and its week side by side, picked by name', async () => {
    const pages: SharePage[] = [
      { key: 'day', label: 'Day', model: day },
      { key: 'week', label: 'Week', model: week },
    ];
    await renderWithProviders(<CardComposer title="Share what you ate" pages={pages} />);
    expect(screen.getByRole('radio', { name: 'Day', checked: true })).toBeOnTheScreen();
    expect(screen.getByText('Thursday (story)')).toBeOnTheScreen();
    expect(screen.getByText('Week of 30 Nov (story)')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('radio', { name: 'Week' }));
    expect(screen.getByRole('radio', { name: 'Week', checked: true })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('radio', { name: 'Square' }));
    expect(screen.getByText('Week of 30 Nov (square)')).toBeOnTheScreen();
    expect(await shareNow()).toEqual({ width: 1080, height: 1080 });
  });

  it('opens a Metrics card from its section’s glyph, and hides the glyph with nothing to post', async () => {
    const { rerender } = await renderWithProviders(
      <WeekSetsShare rows={[{ head: 'chest', sets: 12, status: 'optimal' }]} />,
    );
    await fireEvent.press(screen.getByRole('button', { name: "Share this week's sets" }));
    expect(screen.getAllByText('Sets per muscle').length).toBeGreaterThan(0);
    expect(screen.getByText('Chest')).toBeOnTheScreen();
    expect(await shareNow()).toEqual({ width: 1080, height: 1920 });
    await rerender(<WeekSetsShare rows={[{ head: 'chest', sets: 0, status: 'untrained' }]} />);
    expect(screen.queryByRole('button', { name: "Share this week's sets" })).toBeNull();
  });
  it('opens the weight trend on CHANGES, never the weight, and offers FULL beside it', async () => {
    const week = (index: number, avgKg: number | null) => ({
      index,
      weekStart: `2026-11-${String(2 + index * 7).padStart(2, '0')}`,
      avgKg,
      n: avgKg == null ? 0 : 4,
      confidence: 'ok' as const,
    });
    await renderWithProviders(
      <WeightTrendShare
        log={{
          weeks: [week(0, 84.2), week(1, 83.6), week(2, 83.1)],
          currentWeek: 2,
          weightDeltaKg: -0.5,
          goal: { phase: 'cut' },
        }}
      />,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Share your weight trend' }));
    expect(screen.getByRole('radio', { name: 'Changes', checked: true })).toBeOnTheScreen();
    expect(screen.getByText('Changes shows only what moved, never your weight.')).toBeOnTheScreen();
    // Both cards sit side by side in the pager; only the one picked is captured.
    const changes = screen.getByLabelText('Card preview: Changes');
    expect(within(changes).queryByText('83.1')).toBeNull();
    expect(within(changes).getByText('−1.1')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('radio', { name: 'Full' }));
    expect(screen.getByRole('radio', { name: 'Full', checked: true })).toBeOnTheScreen();
    expect(within(screen.getByLabelText('Card preview: Full')).getByText('83.1')).toBeOnTheScreen();
  });

  it("opens a lift's estimated max, and has no glyph before two estimates", async () => {
    const at = (d: number) => new Date(2026, 9, d).getTime();
    const { rerender } = await renderWithProviders(
      <LiftTrendShare
        name="Bench Press"
        points={[
          { at: at(1), e1rmKg: 100 },
          { at: at(8), e1rmKg: 107.4 },
        ]}
      />,
    );
    await fireEvent.press(screen.getByRole('button', { name: "Share this lift's trend" }));
    expect(screen.getAllByText('Bench Press').length).toBeGreaterThan(0);
    expect(screen.getByText('Latest e1RM')).toBeOnTheScreen();
    await rerender(<LiftTrendShare name="Bench Press" points={[{ at: at(1), e1rmKg: 100 }]} />);
    expect(screen.queryByRole('button', { name: "Share this lift's trend" })).toBeNull();
  });
});
