import { beforeEach, describe, expect, it, vi } from 'vitest';

import { exercises, setLogs, users, workoutLogs, type WorkoutStatus } from '@/db/schema';
import { createTestDb } from '@/test/sqlite';

vi.mock('@/db/client', async () => ({ db: await createTestDb() }));
vi.mock('@/lib/crypto', () => ({ randomId: () => crypto.randomUUID() }));

const { db } = await import('@/db/client');
const { ratedSessionsOf } = await import('./strength.repo');

const DAY = 86_400_000;
const NOW = new Date(2026, 10, 24, 18).getTime();

const log = (
  id: string,
  daysAgo: number,
  over: { status?: WorkoutStatus; userId?: string; startedAt?: number } = {},
) =>
  db
    .insert(workoutLogs)
    .values({
      id,
      userId: over.userId ?? 'u1',
      userProgramId: 'up1',
      workoutDayId: 'day',
      weekNumber: 1,
      status: over.status ?? 'completed',
      startedAt: new Date(over.startedAt ?? NOW - daysAgo * DAY),
      completedAt: new Date((over.startedAt ?? NOW - daysAgo * DAY) + 3_600_000),
    })
    .run();

let n = 0;
const set = (
  logId: string,
  exerciseId: string,
  weightKg: number,
  reps: number,
  at: number,
  over: { isWarmup?: boolean; rir?: number; setNumber?: number } = {},
) =>
  db
    .insert(setLogs)
    .values({
      id: `s${++n}`,
      workoutLogId: logId,
      exerciseId,
      setNumber: over.setNumber ?? 1,
      weightKg,
      reps,
      rir: over.rir ?? null,
      isWarmup: over.isWarmup ?? false,
      createdAt: new Date(at),
    })
    .run();

describe('ratedSessionsOf', () => {
  beforeEach(() => {
    for (const t of [setLogs, workoutLogs, exercises, users]) db.delete(t).run();
    db.insert(users)
      .values([
        { id: 'u1', email: null, authKind: 'local' },
        { id: 'u2', email: null, authKind: 'local' },
      ])
      .run();
  });

  it("is the owner's completed history, oldest first, its working sets rated in order", () => {
    log('a', 14);
    set('a', 'bench', 40, 10, NOW - 14 * DAY, { isWarmup: true });
    set('a', 'bench', 100, 5, NOW - 14 * DAY + 1, { rir: 2, setNumber: 2 });
    set('a', 'bench', 95, 6, NOW - 14 * DAY + 2, { setNumber: 3 });
    log('b', 7);
    set('b', 'bench', 102.5, 5, NOW - 7 * DAY);
    // Another lifter, an open session and an abandoned one: in nobody's history.
    log('theirs', 3, { userId: 'u2' });
    set('theirs', 'bench', 200, 5, NOW - 3 * DAY);
    log('open', 1, { status: 'in_progress' });
    set('open', 'bench', 150, 5, NOW - DAY);
    log('gone', 2, { status: 'abandoned' });
    set('gone', 'bench', 150, 5, NOW - 2 * DAY);

    const sessions = ratedSessionsOf('u1', 'bench');
    expect(sessions.map((s) => s.logId)).toEqual(['a', 'b']);
    expect(sessions[0].sets.map((s) => [s.weightKg, s.rir, s.logged])).toEqual([
      [100, 2, true],
      [95, 0, false],
    ]);
  });

  it('a reopened session is in progress: out of history until it is finished again', () => {
    log('done', 7);
    set('done', 'bench', 100, 5, NOW - 7 * DAY);
    db.insert(workoutLogs)
      .values({
        id: 'reopened',
        userId: 'u1',
        userProgramId: 'up1',
        workoutDayId: 'day',
        weekNumber: 1,
        status: 'in_progress',
        startedAt: new Date(NOW - DAY),
        completedAt: new Date(NOW - DAY + 3_600_000),
      })
      .run();
    set('reopened', 'bench', 120, 5, NOW - DAY);
    expect(ratedSessionsOf('u1', 'bench').map((s) => s.logId)).toEqual(['done']);
  });

  it('keeps the sessions before one, equal starts told apart by id, and from a date', () => {
    const at = NOW - 7 * DAY;
    for (const id of ['x1', 'x3', 'x2']) {
      log(id, 0, { startedAt: at });
      set(id, 'bench', 100, 5, at);
    }
    log('early', 30);
    set('early', 'bench', 90, 5, NOW - 30 * DAY);
    expect(ratedSessionsOf('u1', 'bench').map((s) => s.logId)).toEqual(['early', 'x1', 'x2', 'x3']);
    expect(
      ratedSessionsOf('u1', 'bench', { before: { id: 'x2', startedAt: new Date(at) } }).map(
        (s) => s.logId,
      ),
    ).toEqual(['early', 'x1']);
    expect(
      ratedSessionsOf('u1', 'bench', { since: new Date(NOW - 10 * DAY) }).map((s) => s.logId),
    ).toEqual(['x1', 'x2', 'x3']);
  });
});
