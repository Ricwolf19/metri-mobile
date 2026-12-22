import { beforeEach, describe, expect, it, vi } from 'vitest';

import { exercises, setLogs, users, workoutLogs } from '@/db/schema';
import { createTestDb } from '@/test/sqlite';

vi.mock('@/db/client', async () => ({ db: await createTestDb() }));
vi.mock('@/lib/crypto', () => ({ randomId: () => crypto.randomUUID() }));

const { db } = await import('@/db/client');
const { sessionAnomalies } = await import('./effort-anomalies.repo');

const U = 'u-1';
const OTHER = 'u-2';

const wipe = () => {
  for (const table of [setLogs, workoutLogs, exercises, users]) db.delete(table).run();
  db.insert(users).values({ id: U, email: null, authKind: 'local' }).run();
  db.insert(exercises)
    .values({ id: 'bench', name: 'Bench', category: 'chest', equipment: 'barbell' })
    .run();
};

let seq = 0;
const logSession = (day: number, weightKg: number, rir: number, userId = U) => {
  const id = `log-${seq++}`;
  const startedAt = new Date(2026, 10, day, 17);
  db.insert(workoutLogs)
    .values({
      id,
      userId,
      userProgramId: 'up',
      workoutDayId: 'push',
      weekNumber: 1,
      status: 'completed',
      startedAt,
      completedAt: new Date(startedAt.getTime() + 3600_000),
    })
    .run();
  db.insert(setLogs)
    .values({
      id: `${id}-s`,
      workoutLogId: id,
      exerciseId: 'bench',
      setNumber: 1,
      weightKg,
      reps: 8,
      rir,
      createdAt: startedAt,
    })
    .run();
  return { id, startedAt };
};

describe('sessionAnomalies', () => {
  beforeEach(wipe);

  it('finds the pattern this session closes, read the same after later sessions', () => {
    logSession(2, 100, 2);
    logSession(9, 102.5, 2);
    const third = logSession(16, 105, 2);
    // Later sessions (and another lifter's) never change what this one said.
    logSession(23, 107.5, 0);
    logSession(10, 200, 2, OTHER);
    const found = sessionAnomalies(U, third, ['bench'], { failureByDesign: false });
    expect(found).toMatchObject([{ exerciseId: 'bench', kind: 'underestimated' }]);
    expect(found[0].sessions.map((s) => s.logId).at(-1)).toBe(third.id);
  });

  it('says nothing for a session the pattern does not reach', () => {
    const first = logSession(2, 100, 2);
    logSession(9, 102.5, 2);
    logSession(16, 105, 2);
    expect(sessionAnomalies(U, first, ['bench'], { failureByDesign: false })).toEqual([]);
  });
});
