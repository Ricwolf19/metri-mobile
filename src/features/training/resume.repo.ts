import { and, desc, eq, exists, inArray, ne } from 'drizzle-orm';

import { db } from '@/db/client';
import type { TFunction } from '@/i18n';
import { programs, routines, userPrograms, workoutLogs, type UserProgram } from '@/db/schema';

import { localDateKey } from './adherence.repo';
import { reconcileAutoAdherence, settleAutoAdherenceThrough } from './auto-adherence.repo';
import { abandonEnrollment, refreshTrainingWeekdays } from './enroll';
import { routinesQuery } from './authoring.repo';
import { FREE_SESSION_ID } from './free-session';
import { routineDisplayName } from './labels';
import { deriveProgramWeek, totalProgramWeeks } from './progression';

/**
 * Picking an ended program back up (owner's request, 2026-12-21): an
 * enrollment the lifter abandoned keeps its copy of the program (since 1.32,
 * `abandonEnrollment`), so Continue makes the SAME enrollment active again at
 * the phase and week it stood on, its sessions and its history its own.
 * @see src/features/training/AGENTS.md "Continuing an ended program"
 */

/**
 * Live: the lifter's ended enrollments that can still be continued, newest
 * ended first — the copy is there (an older build deleted it on abandon) and
 * so is the program it came from (deleting a program leaves its ended copies,
 * which their sessions still read, but they can no longer be continued).
 */
export const resumableEnrollmentsQuery = (userId: string) =>
  db
    .select({ enrollment: userPrograms, programName: programs.name })
    .from(userPrograms)
    .innerJoin(programs, eq(programs.id, userPrograms.programId))
    .where(
      and(
        eq(userPrograms.userId, userId),
        eq(userPrograms.status, 'abandoned'),
        exists(
          db
            .select({ id: routines.id })
            .from(routines)
            .where(eq(routines.userProgramId, userPrograms.id)),
        ),
      ),
    )
    .orderBy(desc(userPrograms.updatedAt));

/** Why a Continue did not go ahead; `resumed` when it did. */
export type ResumeOutcome = 'resumed' | 'sessionOpen' | 'gone';

/**
 * Make an ended enrollment the running one again, where it stood. A program
 * running now is ended first (the caller confirms: the same answer as starting
 * another program, and the one ended can be continued in turn); refused while
 * a program's session is open, as ending a program is (a free session belongs
 * to none). The running program's passed planned days are judged first
 * (`reconcileAutoAdherence`, before it is ended); the days the continued program
 * was ended are never judged: the calendar's automatic marks start again from
 * today (`settleAutoAdherenceThrough`), so the gap is not filled in as missed.
 * One transaction.
 */
export const resumeEnrollment = (
  userId: string,
  userProgramId: string,
  today = localDateKey(),
): ResumeOutcome => {
  if (!userId) return 'gone';
  const resumable = resumableEnrollmentsQuery(userId)
    .all()
    .some((r) => r.enrollment.id === userProgramId);
  if (!resumable) return 'gone';
  const openProgramSession = db
    .select({ id: workoutLogs.id })
    .from(workoutLogs)
    .where(
      and(
        eq(workoutLogs.userId, userId),
        eq(workoutLogs.status, 'in_progress'),
        ne(workoutLogs.userProgramId, FREE_SESSION_ID),
      ),
    )
    .limit(1)
    .all();
  if (openProgramSession.length) return 'sessionOpen';
  db.transaction(() => {
    // The running program's planned days that passed are judged FIRST, while it is still the
    // active one: the settle below moves the bookmark to yesterday, which would leave them
    // unjudged for good once the program is ended.
    reconcileAutoAdherence(userId, today);
    const running = db
      .select({ id: userPrograms.id })
      .from(userPrograms)
      .where(
        and(eq(userPrograms.userId, userId), inArray(userPrograms.status, ['active', 'paused'])),
      )
      .all();
    for (const r of running) abandonEnrollment(r.id);
    db.update(userPrograms)
      .set({ status: 'active', updatedAt: new Date() })
      .where(eq(userPrograms.id, userProgramId))
      .run();
    refreshTrainingWeekdays(userProgramId);
    settleAutoAdherenceThrough(userId, today);
  });
  return 'resumed';
};

/**
 * Where an ended enrollment stands, as Continue offers it: the phase it is on
 * and the program week out of the whole ("Phase 2 · Week 5 of 12", the Train
 * tab's own words for a running program).
 */
export const resumePlace = (
  enrollment: Pick<UserProgram, 'id' | 'programId' | 'currentRoutineId' | 'currentWeek'>,
  t: TFunction,
): string => {
  const owned = routinesQuery(enrollment.programId, enrollment.id).all();
  const routine = owned.find((r) => r.id === enrollment.currentRoutineId) ?? owned[0] ?? null;
  const week = t('training.weekOf', {
    week: deriveProgramWeek(owned, enrollment.currentRoutineId, enrollment.currentWeek),
    total: totalProgramWeeks(owned),
  });
  return routine ? `${routineDisplayName(routine, t)} · ${week}` : week;
};
