import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, screen } from '@testing-library/react-native';

import { settings } from '@/lib/storage';
import type { ShareOutcome } from '@/lib/share-file';
import type { CaptureSize } from '@/lib/useShareCard';
import { renderWithProviders } from '@/test/render';

import type { Totals } from '../diary';
import { weekReport } from '../reports';
import { DayShare } from './DayShare';

// A sheet reads the safe area and hosts gestures: their own mocks stand in.
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default,
);
jest.mock('react-native-gesture-handler/lib/commonjs/RNGestureHandlerModule', () =>
  jest.requireActual('react-native-gesture-handler/lib/commonjs/mocks/mocks'),
);
jest.mock('@/db/client', () => ({ db: {}, sqlite: {} }));
jest.mock('@/features/auth/auth-context', () => ({
  useAuth: () => ({ user: { id: 'u1', weightKg: 80, activityLevel: 'moderate' } }),
}));
// Sentry starts a timer at import that would keep Jest running.
jest.mock('@/lib/telemetry', () => ({ captureError: jest.fn() }));
// Jest has no SVG transformer (the mark's asset imports as a plain object): the mark draws nothing here.
jest.mock('@/components/ui/BrandMark', () => ({ BrandMark: () => null }));
jest.mock('@/components/ui', () => ({
  ...jest.requireActual<object>('@/components/ui'),
  useToast: () => ({ success: jest.fn(), error: jest.fn(), info: jest.fn() }),
}));
const mockShare = jest.fn<(size?: CaptureSize) => Promise<ShareOutcome | null>>();
jest.mock('@/lib/useShareCard', () => ({
  useShareCard: () => ({ ref: { current: null }, share: mockShare, busy: false }),
}));
// The day's water and its week, as the tab's own reads would give them.
jest.mock('../useWater', () => ({
  useWater: () => ({ drinks: [], totalMl: 1500, target: { ml: 2500, source: 'estimate' } }),
}));
let mockWeek = weekReport([], '2026-11-30', '2026-12-03');
jest.mock('../useDiary', () => ({ useWeekReport: () => mockWeek }));

const entry = (meal: 'breakfast' | 'lunch', kcal: number) => ({
  date: '2026-12-03',
  meal,
  kcal,
  proteinG: 30,
  carbsG: 50,
  fatG: 10,
  fiberG: 4,
});

const totals: Totals = { kcal: 1100, proteinG: 60, carbsG: 100, fatG: 20, fiberG: 8 };
const diary = {
  entries: [entry('breakfast', 400), entry('lunch', 700)],
  meals: {
    breakfast: [entry('breakfast', 400)],
    lunch: [entry('lunch', 700)],
    dinner: [],
    snack: [],
    other: [],
  },
  totals,
};

const show = (entries = diary.entries) =>
  renderWithProviders(
    <DayShare
      userId="u1"
      date="2026-12-03"
      today="2026-12-03"
      weightKg={80}
      diary={{ ...diary, entries }}
      targets={{ kcal: 2000, proteinG: 150, carbsG: 200, fatG: 60 }}
      marks={{}}
    />,
  );

describe('Share this day', () => {
  beforeEach(() => {
    settings.setLocale('en');
    jest.clearAllMocks();
    mockShare.mockResolvedValue('shared');
    mockWeek = weekReport([], '2026-11-30', '2026-12-03');
  });

  it('offers nothing before a food is logged', async () => {
    await show([]);
    expect(screen.queryByRole('button', { name: 'Share this day' })).toBeNull();
  });

  it("makes today's card: the calories against the phase, water, the meals eaten", async () => {
    await show();
    await fireEvent.press(screen.getByRole('button', { name: 'Share this day' }));
    expect(screen.getByText('Share what you ate')).toBeOnTheScreen();
    expect(screen.getByText('What I ate today')).toBeOnTheScreen();
    expect(screen.getByText('1,100')).toBeOnTheScreen();
    expect(screen.getByText('of 2,000 kcal · 900 kcal left')).toBeOnTheScreen();
    expect(screen.getByText('1.5 L')).toBeOnTheScreen();
    expect(screen.getByText('700 kcal')).toBeOnTheScreen();
    // A week with nothing eaten yet has no card: the day stands alone.
    expect(screen.queryByRole('button', { name: 'Week' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Share' }));
    expect(mockShare).toHaveBeenCalledWith({ width: 1080, height: 1920 });
  });

  it('adds its week once anything in it was eaten', async () => {
    mockWeek = weekReport(diary.entries, '2026-11-30', '2026-12-03');
    await show();
    await fireEvent.press(screen.getByRole('button', { name: 'Share this day' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Week' }));
    expect(screen.getByText('My week of eating')).toBeOnTheScreen();
    // Monday to Wednesday hold nothing: unknown, and said (owner's call, 2026-12-10).
    expect(screen.getByText('1 of 7 days logged · 3 unknown')).toBeOnTheScreen();
  });
});
