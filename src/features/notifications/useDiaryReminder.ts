import { addDatabaseChangeListener } from 'expo-sqlite';
import { useEffect } from 'react';

import { makeLiveRunner, type Scheduler } from '@/db/live-runner';
import { DIARY_TABLES } from '@/features/nutrition/day-marks.repo';

import { refreshDiaryReminder } from './policies';

/**
 * A write lands as many row changes (a day copied, a meal logged): the first schedules ONE
 * re-booking this long after it and the rest ride along (`makeLiveRunner`).
 */
const REFRESH_DELAY_MS = 1000;

const afterDelay: Scheduler = (callback) => {
  const id = setTimeout(callback, REFRESH_DELAY_MS);
  return () => clearTimeout(id);
};

const TABLES = new Set(DIARY_TABLES);

/**
 * Keeps the evening diary reminder true while the app is used: every write to what it reads
 * (the diary, the water, the marks, the phase) books it again (`refreshDiaryReminder`), so a day
 * logged or marked loses its reminder — and one already in the shade, with the app-icon dot —
 * at once. The tabs layout hosts this and books it as it mounts: the launch reconcile runs
 * before the migrations, so on the launch that creates a table it reads it could fail (and say
 * nothing), while the tabs only ever mount on a migrated database. When the lifter
 * leaves (a sign-out) or another takes their place, it is booked again from whoever the session
 * holds now: what was booked from the last lifter's diary never fires for them.
 */
export const useDiaryReminder = (userId: string | undefined): void => {
  useEffect(() => {
    if (!userId) return;
    void refreshDiaryReminder();
    const runner = makeLiveRunner(() => void refreshDiaryReminder(), afterDelay);
    const change = addDatabaseChangeListener(({ tableName }) => {
      if (TABLES.has(tableName)) runner.notify();
    });
    return () => {
      runner.dispose();
      change.remove();
      void refreshDiaryReminder();
    };
  }, [userId]);
};
