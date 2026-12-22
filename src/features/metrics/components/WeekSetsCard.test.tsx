import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, screen } from '@testing-library/react-native';

import { muscleBalance, type LoadedSet } from '@/features/training/muscle-load';
import { settings } from '@/lib/storage';
import { renderWithProviders } from '@/test/render';

import { WeekSetsCard } from './WeekSetsCard';

// The share button reads today's key on focus (a navigator); its card is the
// share module's to test (`CardComposer.test.tsx`).
jest.mock('@/features/share/metrics/MetricsShare', () => ({ WeekSetsShare: () => null }));

const INDEX = new Map([
  [
    'bench',
    { primary: ['chest'], secondary: ['triceps', 'front_delts'], category: 'chest' as const },
  ],
]);
const bench = (n: number): LoadedSet[] =>
  Array.from({ length: n }, () => ({
    exerciseId: 'bench',
    reps: 8,
    weightKg: 100,
    rir: 2,
    isFailure: false,
    at: 0,
  }));

const show = async (sets: LoadedSet[], onOpen = jest.fn()) => {
  await renderWithProviders(
    <WeekSetsCard rows={muscleBalance(sets, INDEX)} empty={sets.length === 0} onOpen={onOpen} />,
  );
  return onOpen;
};

describe('WeekSetsCard', () => {
  beforeEach(() => {
    settings.setLocale('en');
  });

  it('lists every muscle with its sets this week', async () => {
    await show(bench(5));
    expect(screen.getByText('Chest')).toBeOnTheScreen();
    expect(screen.getByText('5')).toBeOnTheScreen();
    // Triceps and front delts assist the bench: half a set each.
    expect(screen.getByText('Triceps')).toBeOnTheScreen();
    expect(screen.getAllByText('2.5')).toHaveLength(2);
    // Nothing trained still shows, at zero, against the band.
    expect(screen.getByText('Calves')).toBeOnTheScreen();
    expect(screen.getAllByText('0')).toHaveLength(16);
  });

  // The fill's colour is never the only signal: the bar's label says where it stands.
  it('speaks each muscle against the target', async () => {
    await show(bench(12));
    expect(
      screen.getByLabelText('Chest: 12 of 10–20 sets this week. On target.'),
    ).toBeOnTheScreen();
    expect(
      screen.getByLabelText('Front delts: 6 of 10–20 sets this week. Below target.'),
    ).toBeOnTheScreen();
  });

  it("opens the tapped muscle's drilldown", async () => {
    const onOpen = await show(bench(3));
    await fireEvent.press(screen.getByText('Chest'));
    expect(onOpen).toHaveBeenCalledWith('chest');
  });

  it('says what fills the bars while nothing is logged this week', async () => {
    await show([]);
    expect(
      screen.getByText(
        "Nothing logged since Monday yet. Every set you finish fills its muscles' bars.",
      ),
    ).toBeOnTheScreen();
  });
});
