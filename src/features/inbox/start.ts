import type { InboxTarget } from './types';

/**
 * Getting started: the first things a new lifter does in metri, in the order
 * that makes sense on a first week — who you are, what you train, the first
 * session, the first weigh-in, the phase that sets your targets, the first
 * food, the first photo. Each step checks ITSELF off from the data the app
 * already keeps (`startedSteps`, read-only), never from a tap; reading one
 * without doing it only stops it counting on the bell. Pure: the reads are
 * `inbox.repo.ts`', the marks `store.ts`'.
 *
 * Seven at most, on purpose (owner's call): a first look is a short list, not a backlog. The
 * roadmap on metrifitness.com stays a note of its own (`roadmap`): the app cannot see
 * a page read in the browser, so it could never check itself off.
 */
export const START_STEPS = [
  'profile',
  'program',
  'workout',
  'weigh-in',
  'phase',
  'food',
  'photo',
] as const;

export type StartStep = (typeof START_STEPS)[number];

/** A step as cached: whether the lifter's data shows it done. */
export type StartTask = { step: StartStep; done: boolean };

/** Where each step's "Do it" leads. */
export const START_TARGET: Record<StartStep, InboxTarget> = {
  profile: 'profile',
  program: 'train',
  workout: 'train',
  'weigh-in': 'checkin',
  phase: 'goal',
  food: 'food',
  photo: 'progress',
};

/**
 * A step's id in the read and deleted marks, beside the notes' own. Ids are a
 * contract: never rename one.
 */
export const startTaskId = (step: StartStep): string => `start:${step}`;

/** Every step in order, each done or not. */
export const startTasks = (done: ReadonlySet<StartStep>): StartTask[] =>
  START_STEPS.map((step) => ({ step, done: done.has(step) }));

/** The steps the data shows done. */
export const doneSteps = (tasks: readonly StartTask[]): Set<StartStep> =>
  new Set(tasks.filter((task) => task.done).map((task) => task.step));

/**
 * The steps to list: those not deleted, in order, done ones included (checked
 * off) — and none at all once nothing listed is left to do, so a set-up lifter
 * never scrolls past a finished checklist.
 */
export const startList = (
  tasks: readonly StartTask[],
  deleted: ReadonlySet<string>,
): StartTask[] => {
  const listed = tasks.filter((task) => !deleted.has(startTaskId(task.step)));
  return listed.some((task) => !task.done) ? listed : [];
};

/** The steps that count on the bell: not done, not read, not deleted. */
export const unreadTasks = (
  tasks: readonly StartTask[],
  read: ReadonlySet<string>,
  deleted: ReadonlySet<string>,
): StartTask[] =>
  tasks.filter((task) => {
    const id = startTaskId(task.step);
    return !task.done && !read.has(id) && !deleted.has(id);
  });

/** "3 of 7": the listed steps done, out of those not deleted. */
export const startProgress = (
  tasks: readonly StartTask[],
  deleted: ReadonlySet<string>,
): { done: number; total: number } => {
  const kept = tasks.filter((task) => !deleted.has(startTaskId(task.step)));
  return { done: kept.filter((task) => task.done).length, total: kept.length };
};
