import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, screen } from '@testing-library/react-native';

import { settings } from '@/lib/storage';
import { renderWithProviders } from '@/test/render';

import type { HighlightSources } from '../highlights';
import { HighlightsBody } from './HighlightsBody';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  ...jest.requireActual<object>('expo-router'),
  useRouter: () => ({ push: mockPush }),
}));
jest.mock('@/lib/useFocusRead', () => ({ useFocusRead: (read: () => unknown) => read() }));
jest.mock('@/lib/useTodayKey', () => ({ useTodayKey: () => '2026-12-21' }));
jest.mock('@/features/training/useActiveEffort', () => ({
  useActiveEffort: () => ({ mode: 'rir', failureByDesign: false }),
}));
let mockLocked = false;
jest.mock('@/features/timeline/usePhotosLocked', () => ({ usePhotosLocked: () => mockLocked }));
jest.mock('@/features/photos/components/MediaThumb', () => ({ MediaThumb: () => null }));
let mockSources: Partial<HighlightSources> & { names?: Map<string, string> } = {};
jest.mock('../highlights.repo', () => ({
  highlightSources: (_u: string, period: unknown, opts: { today: string }) => ({
    period,
    today: opts.today,
    sessions: [],
    records: new Map(),
    byExercise: new Map(),
    names: new Map(),
    loadless: () => false,
    failureByDesign: false,
    trainingDays: [],
    weighIns: [],
    tape: [],
    goals: [],
    checkins: [],
    media: [],
    food: [],
    marks: [],
    ...mockSources,
  }),
}));

const NOV = { kind: 'month', key: '2026-11' } as const;
const at = (d: number) => new Date(2026, 10, d, 18);
const photo = (id: string, checkinId: string) => ({
  id,
  checkinId,
  kind: 'photo' as const,
  pose: 'front' as const,
  thumbUri: `${id}.jpg`,
  durationMs: null,
  takenAt: at(2),
});

describe('HighlightsBody', () => {
  beforeEach(() => {
    settings.setLocale('en');
    settings.setNumberFormat('system');
    mockLocked = false;
    mockSources = {};
    mockPush.mockClear();
  });

  it('says so when the period holds nothing', async () => {
    await renderWithProviders(<HighlightsBody userId="u1" period={NOV} />);
    expect(screen.getByText('Nothing recorded in this period yet.')).toBeTruthy();
  });

  it('leads with the sessions, one card a screen reader reads as one', async () => {
    mockSources = {
      sessions: [
        {
          id: 'a',
          completedAt: at(3),
          durationSeconds: 3600,
          dayName: 'Upper A',
          setCount: 20,
          volumeKg: 8000,
        },
        {
          id: 'b',
          completedAt: at(10),
          durationSeconds: 3000,
          dayName: 'Lower A',
          setCount: 18,
          volumeKg: 12000,
        },
      ],
    };
    await renderWithProviders(<HighlightsBody userId="u1" period={NOV} />);
    expect(
      screen.getByLabelText('Sessions. 2 sessions finished. Training on 2 different days.'),
    ).toBeTruthy();
    expect(screen.getByText('20,000')).toBeTruthy();
    // The biggest session opens its summary.
    await fireEvent.press(screen.getByRole('button', { name: /Biggest session/ }));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/training/summary/[id]',
      params: { id: 'b' },
    });
    // Nothing else was recorded: no body, no food, no anomalies.
    expect(screen.queryByText('Body')).toBeNull();
    expect(screen.queryByText('Nutrition')).toBeNull();
    expect(screen.queryByText('Anomalies')).toBeNull();
  });

  it('keeps the photos behind the privacy lock', async () => {
    mockSources = {
      checkins: [
        { id: 'c1', date: '2026-11-02' },
        { id: 'c2', date: '2026-11-30' },
      ],
      media: [photo('p1', 'c1'), photo('p2', 'c2')],
    };
    mockLocked = true;
    const view = await renderWithProviders(<HighlightsBody userId="u1" period={NOV} />);
    expect(screen.getByText('Photos locked')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /First check-in/ })).toBeNull();
    mockLocked = false;
    await view.rerender(<HighlightsBody userId="u1" period={NOV} />);
    expect(screen.getByRole('button', { name: /First check-in/ })).toBeTruthy();
  });

  it('tells the diary from its unknown days', async () => {
    mockSources = { food: [{ date: '2026-11-05', kcal: 2100, proteinG: 150, entries: 3 }] };
    await renderWithProviders(<HighlightsBody userId="u1" period={NOV} />);
    expect(screen.getByText('Nutrition')).toBeTruthy();
    expect(screen.getByText(/^29 days had nothing logged or were marked unknown/)).toBeTruthy();
  });
});
