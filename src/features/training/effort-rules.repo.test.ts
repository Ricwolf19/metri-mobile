import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  exercises,
  userPrograms,
  weekConfigs,
  workoutDayExercises,
  workoutLogs,
  type SetGroup,
} from '@/db/schema';
import { createTestDb } from '@/test/sqlite';

import { FREE_SESSION_ID } from './free-session';

vi.mock('@/db/client', async () => ({ db: await createTestDb() }));
vi.mock('@/lib/crypto', () => ({ randomId: () => crypto.randomUUID() }));

const { db } = await import('@/db/client');
const { effortRules } = await import('./effort-rules.repo');

const U = 'u-1';

/** An enrollment of `programId` and one session trained under it, both under the id `up`. */
const trained = (up: string, programId: string, userId = U) => {
  db.insert(userPrograms).values({ id: up, userId, programId, status: 'completed' }).run();
  logged(up, up, userId);
};
const logged = (id: string, userProgramId: string, userId = U) =>
  db
    .insert(workoutLogs)
    .values({ id, userId, userProgramId, workoutDayId: 'd', weekNumber: 1, startedAt: new Date() })
    .run();

const slot = (
  userProgramId: string,
  exerciseId: string,
  week: { toFailure?: boolean; setGroups?: SetGroup[] },
) => {
  const id = `${userProgramId}-${exerciseId}`;
  db.insert(workoutDayExercises).values({ id, workoutDayId: 'd', exerciseId, userProgramId }).run();
  db.insert(weekConfigs)
    .values({ id: `${id}-w`, workoutDayExerciseId: id, weekNumber: 1, sets: 3, reps: 8, ...week })
    .run();
};

describe('effortRules', () => {
  beforeEach(() => {
    for (const table of [weekConfigs, workoutDayExercises, workoutLogs, userPrograms, exercises])
      db.delete(table).run();
  });

  it('takes failure as asked for only where that plan sends every set there', () => {
    trained('mine', 'custom');
    trained('other', 'custom');
    slot('mine', 'curl', { toFailure: true });
    slot('mine', 'row', { toFailure: false });
    // A top set to failure asks nothing of the back-off sets.
    slot('mine', 'squat', {
      setGroups: [
        { sets: 1, reps: 6, toFailure: true },
        { sets: 3, reps: 8 },
      ],
    });
    slot('mine', 'press', { setGroups: [{ sets: 3, reps: 8, toFailure: true }] });
    slot('other', 'deadlift', { toFailure: true });
    const { failureByDesign } = effortRules(U);
    const all = ['curl', 'row', 'squat', 'press', 'deadlift'];
    expect(all.filter((id) => failureByDesign(id, 'mine'))).toEqual(['curl', 'press']);
    expect(all.filter((id) => failureByDesign(id, 'other'))).toEqual(['deadlift']);
  });

  it('keeps what a finished beginner preset asked, whatever runs now', () => {
    trained('done', 'metri-foundations');
    trained('now', 'metri-progression');
    logged('holiday', FREE_SESSION_ID);
    const { failureByDesign } = effortRules(U);
    expect(failureByDesign('anything', 'done')).toBe(true);
    expect(failureByDesign('anything', 'now')).toBe(false);
    expect(failureByDesign('anything', 'holiday')).toBe(false);
    expect(effortRules('someone-else').failureByDesign('anything', 'done')).toBe(false);
  });

  it('reads what failure costs from the exercise itself', () => {
    db.insert(exercises)
      .values({
        id: 'mine',
        name: 'Front squat',
        category: 'legs',
        equipment: 'barbell',
        primaryMuscles: ['quads'],
      })
      .run();
    const { failureCost } = effortRules(U);
    expect(failureCost('mine')).toBe('high');
    expect(failureCost('gone')).toBe('moderate');
  });
});
