import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, screen } from '@testing-library/react-native';

import TimelineScreen from '@/app/timeline';
import { settings } from '@/lib/storage';
import { renderWithProviders } from '@/test/render';

import type { TimelineEvent } from './events';
import type { Timeline } from './useTimeline';

// The screen is rendered whole; only what it reads is stubbed: the lifter, the
// window's events (`useTimeline` — its maths is `events.test.ts`), the photo
// lock, and the platform pieces Jest has no native side for.
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default,
);
const mockPush = jest.fn();
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  return {
    ...jest.requireActual<object>('expo-router'),
    useFocusEffect: (effect: () => void | (() => void)) => useEffect(effect, [effect]),
    useNavigation: () => ({ addListener: () => () => {}, isFocused: () => true }),
    useRouter: () => ({ push: mockPush, back: () => {} }),
  };
});
jest.mock('@/lib/useTransitionSettled', () => ({
  useTransitionSettled: () => true,
  afterTransition: (_navigation: unknown, done: () => void) => {
    done();
    return () => {};
  },
}));
jest.mock('@/db/client', () => ({ db: {}, sqlite: {} }));
jest.mock('@/features/auth/auth-context', () => ({
  useAuth: () => ({ user: { id: 'u1', authKind: 'local' } }),
}));
// The day sheet has its own tests; here it only has to open on the right day.
const mockDaySheet = jest.fn();
jest.mock('@/features/training/components/DayDetailSheet', () => ({
  DayDetailSheet: (props: { date: string | null }) => {
    mockDaySheet(props.date);
    return null;
  },
}));
let mockLocked = false;
jest.mock('@/features/app-lock/lock', () => ({
  isLocked: () => mockLocked,
  subscribeLock: () => () => {},
}));
jest.mock('@/features/photos/components/MediaThumb', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { MediaThumb: () => <View testID="thumb" /> };
});
// A FlashList measures itself before it draws rows, and nothing has a size here: the rows are
// drawn as a plain column, in the list's own order, header and footer included.
jest.mock('@shopify/flash-list', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    FlashList: ({
      data,
      renderItem,
      keyExtractor,
      ListHeaderComponent,
      ListFooterComponent,
      ListEmptyComponent,
    }: {
      data: unknown[];
      renderItem: (info: { item: unknown; index: number }) => React.ReactNode;
      keyExtractor: (item: unknown) => string;
      ListHeaderComponent: React.ReactNode;
      ListFooterComponent: React.ReactNode;
      ListEmptyComponent: React.ReactNode;
    }) => (
      <View>
        {ListHeaderComponent}
        {data.length
          ? data.map((item, index) => (
              <View key={keyExtractor(item)}>{renderItem({ item, index })}</View>
            ))
          : ListEmptyComponent}
        {ListFooterComponent}
      </View>
    ),
  };
});
let mockTimeline: Timeline;
jest.mock('./useTimeline', () => ({ useTimeline: () => mockTimeline }));

const today = (() => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
})();

const EVENTS: TimelineEvent[] = [
  {
    kind: 'session',
    key: 'session:s1',
    date: today,
    at: 2,
    logId: 's1',
    dayName: 'Push day',
    dayOrder: 0,
    free: false,
    durationSeconds: 3120,
    setCount: 18,
    volumeKg: 4320,
    records: [
      {
        exerciseId: 'bench',
        name: 'Bench press',
        record: { kind: 'weight', weightKg: 100, reps: 5, e1rmKg: null },
      },
    ],
  },
  {
    kind: 'weighIn',
    key: `weighIn:${today}`,
    date: today,
    at: 0,
    weightKg: 80.4,
    avgKg: 80.9,
    avgCount: 5,
    weekChangeKg: -0.4,
  },
  {
    kind: 'checkin',
    key: 'checkin:c1',
    date: today,
    at: 1,
    checkinId: 'c1',
    photos: 2,
    clips: 1,
    thumbs: [
      { id: 'm1', kind: 'photo', thumbUri: 'a.jpg', durationMs: null },
      { id: 'm2', kind: 'photo', thumbUri: 'b.jpg', durationMs: null },
    ],
  },
  {
    kind: 'food',
    key: 'food:2026-01-05',
    date: '2026-01-05',
    at: 0,
    kcal: 2140,
    targetKcal: 2300,
    meals: [
      { meal: 'breakfast', kcal: 640 },
      { meal: 'dinner', kcal: 1500 },
    ],
    entries: 6,
    mark: null,
  },
];

const timeline = (over: Partial<Timeline> = {}): Timeline => ({
  events: EVENTS,
  from: '2025-12-01',
  hasEarlier: true,
  empty: false,
  loadEarlier: jest.fn(),
  ...over,
});

describe('the timeline', () => {
  beforeEach(() => {
    settings.setLocale('en');
    settings.setUnits('kg');
    mockLocked = false;
    mockTimeline = timeline();
    jest.clearAllMocks();
  });

  it('draws each event with its key numbers, a record highlighted', async () => {
    await renderWithProviders(<TimelineScreen />);
    expect(await screen.findByText('Push day')).toBeTruthy();
    expect(screen.getByText('52m · 18 sets · 4,320 kg')).toBeTruthy();
    expect(screen.getByText('Bench press')).toBeTruthy();
    expect(screen.getByText('Heaviest ever')).toBeTruthy();
    expect(screen.getByText('Weigh-in · 80.4 kg')).toBeTruthy();
    expect(screen.getByText('7-day average 80.9 kg · −0.4 kg on the week before')).toBeTruthy();
    expect(screen.getByText('Food · 2,140 kcal')).toBeTruthy();
    expect(screen.getByText('−160 kcal vs the 2,300 kcal target · 2 meals')).toBeTruthy();
    expect(screen.getByText('Today')).toBeTruthy();
    expect(screen.getAllByTestId('thumb')).toHaveLength(2);
  });

  it('narrows to one kind with the chips', async () => {
    await renderWithProviders(<TimelineScreen />);
    await fireEvent.press(await screen.findByText('Records'));
    expect(screen.getByText('Push day')).toBeTruthy();
    expect(screen.queryByText('Weigh-in · 80.4 kg')).toBeNull();
    expect(screen.queryByText('Food · 2,140 kcal')).toBeNull();

    await fireEvent.press(screen.getByText('Nutrition'));
    expect(screen.getByText('Food · 2,140 kcal')).toBeTruthy();
    expect(screen.queryByText('Push day')).toBeNull();

    await fireEvent.press(screen.getByText('Photos'));
    expect(screen.getByText('Photo check-in')).toBeTruthy();
    expect(screen.queryByText('Food · 2,140 kcal')).toBeNull();
  });

  it('opens what each event leads to', async () => {
    await renderWithProviders(<TimelineScreen />);
    await fireEvent.press(await screen.findByText('Push day'));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/training/summary/[id]',
      params: { id: 's1' },
    });
    await fireEvent.press(screen.getByText('Weigh-in · 80.4 kg'));
    // The check-in opens on the weigh-in's own day.
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/body/checkin', params: { date: today } });
    await fireEvent.press(screen.getByText('Food · 2,140 kcal'));
    expect(mockDaySheet).toHaveBeenLastCalledWith('2026-01-05');
  });

  it('draws no photo while the photos are locked', async () => {
    mockLocked = true;
    await renderWithProviders(<TimelineScreen />);
    expect(await screen.findByText('Photos locked')).toBeTruthy();
    expect(screen.queryAllByTestId('thumb')).toHaveLength(0);
  });

  it('pages back on request while anything older is recorded', async () => {
    await renderWithProviders(<TimelineScreen />);
    await fireEvent.press(await screen.findByText('Load earlier'));
    expect(mockTimeline.loadEarlier).toHaveBeenCalledTimes(1);
  });

  it('says what fills it when nothing was ever logged', async () => {
    mockTimeline = timeline({ events: [], hasEarlier: false, empty: true });
    await renderWithProviders(<TimelineScreen />);
    expect(
      await screen.findByText(
        'Nothing logged yet. Finish a workout, weigh in or log a meal and it shows up here.',
      ),
    ).toBeTruthy();
    expect(screen.queryByText('Records')).toBeNull();
  });
});
