import type { SetGroup } from '@/db/schema';

/**
 * A free session (owner's request, 2026-12-21: a holiday, another gym, an
 * injury) is a session tied to no program: it opens empty, the lifter adds
 * exercises and logs sets, and it is logging only. `workout_logs` keeps
 * `user_program_id` and `workout_day_id` NOT NULL and synced (wire format), so
 * a free session carries this sentinel in BOTH instead of a schema change: no
 * row of any table has this id, so every read scoped to an enrollment or a
 * split (the week cursor, adherence's enrollment, program history, "vs last
 * time") leaves it out by construction, and the reads that join a split find
 * none. `randomId` never writes it (a UUID has no letters past `f`).
 * @see src/features/training/AGENTS.md "Free sessions"
 */
export const FREE_SESSION_ID = 'free-session';

/** A free session has no program week: the column is NOT NULL, the sentinel week is 0. */
export const FREE_SESSION_WEEK = 0;

/** Whether a session (or any row carrying its enrollment or split) is a free one. */
export const isFreeSession = (
  row: { userProgramId?: string | null; workoutDayId?: string | null } | null | undefined,
): boolean =>
  !!row && (row.userProgramId === FREE_SESSION_ID || row.workoutDayId === FREE_SESSION_ID);

/**
 * What an exercise added to a free session opens with: ONE set and no effort
 * asked for — logging only, no target to hit. More sets are the card's "Add a
 * set", as for any exercise added to a session.
 */
export const FREE_ADDED_SETS: SetGroup[] = [{ sets: 1, reps: 8 }];
