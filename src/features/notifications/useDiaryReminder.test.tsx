import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, renderHook } from '@testing-library/react-native';

import { useDiaryReminder } from './useDiaryReminder';

type MockChange = (event: { tableName: string }) => void;
const mockListeners = new Set<MockChange>();
jest.mock('expo-sqlite', () => ({
  addDatabaseChangeListener: (listener: MockChange) => {
    mockListeners.add(listener);
    return { remove: () => mockListeners.delete(listener) };
  },
}));
const mockRefresh = jest.fn(() => Promise.resolve());
jest.mock('./policies', () => ({ refreshDiaryReminder: () => mockRefresh() }));
// The tables are the repo's; its database is not loaded here.
jest.mock('@/features/nutrition/day-marks.repo', () => ({
  DIARY_TABLES: ['food_logs', 'water_logs', 'day_marks', 'body_goals'],
}));

const write = (tableName: string) => mockListeners.forEach((listener) => listener({ tableName }));

describe('useDiaryReminder', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    mockListeners.clear();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  // The launch reconcile runs before the migrations: on the launch that created `day_marks` it
  // could fail and leave the reminder unbooked until the next write.
  it('books the reminder as it mounts, on a migrated database', async () => {
    await renderHook(() => useDiaryReminder('u-1'));
    expect(mockRefresh).toHaveBeenCalledTimes(1);
  });

  it('books the reminder again once, a second after a write to the diary', async () => {
    await renderHook(() => useDiaryReminder('u-1'));
    mockRefresh.mockClear();
    write('food_logs');
    write('food_logs');
    write('sets');
    expect(mockRefresh).not.toHaveBeenCalled();
    await act(() => jest.advanceTimersByTime(1000));
    expect(mockRefresh).toHaveBeenCalledTimes(1);
  });

  // A sign-out kept the last lifter's reminders booked for up to a week ("Today's food isn't
  // logged yet" to nobody signed in): leaving books them again from the session, now empty.
  it('books the reminder again when the lifter leaves, and stops listening', async () => {
    const { rerender } = await renderHook(
      ({ userId }: { userId: string | undefined }) => useDiaryReminder(userId),
      { initialProps: { userId: 'u-1' as string | undefined } },
    );
    mockRefresh.mockClear();

    await rerender({ userId: undefined });
    expect(mockRefresh).toHaveBeenCalledTimes(1);
    write('food_logs');
    await act(() => jest.advanceTimersByTime(1000));
    expect(mockRefresh).toHaveBeenCalledTimes(1);
  });
});
