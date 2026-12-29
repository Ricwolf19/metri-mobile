import { mmss } from '@/lib/duration';
import { parseJson } from '@/lib/safe-json';

import type { ActiveRest } from './rest-state';
import type { ActiveSession } from './session-state';

/**
 * The bar that says a session is under way, on every screen but its own
 * (owner's request, 2026-12-03: "keep an active indicator bar … that we can
 * tap to continue, and that shows the timer at every moment"). Its rules,
 * pure: where it hides, what it reads and how its clocks write.
 * @see docs/training.md "The session screen"
 */

/** The routes that ARE the session (its screen, and the summary that closes it). */
const SESSION_ROUTES: ReadonlySet<string> = new Set([
  'training/workout/[id]',
  'training/summary/[id]',
]);

/** Whether a screen (by its own route name, never the focused one's) shows the bar. */
export const showsSessionBar = (routeName: string): boolean => !SESSION_ROUTES.has(routeName);

/**
 * The session in progress, from its MMKV record (`session-state.ts`: written by
 * the session screen, dropped on finish or abandon and, at boot, when its log
 * is no longer open). A record an older build half-wrote reads as none.
 */
export const readSessionRecord = (raw: string | undefined): ActiveSession | null => {
  const record = parseJson<Partial<ActiveSession> | null>(raw, null);
  if (!record || typeof record !== 'object') return null;
  const { workoutId, startedAt } = record;
  if (typeof workoutId !== 'string' || workoutId === '') return null;
  if (typeof startedAt !== 'number' || !Number.isFinite(startedAt)) return null;
  return record as ActiveSession;
};

const pad2 = (n: number) => String(n).padStart(2, '0');

/** How long the session has run: "m:ss", "h:mm:ss" past the hour — the session screen's own clock. */
export const sessionClock = (startedAt: number, now: number): string => {
  const s = Math.max(0, Math.floor((now - startedAt) / 1000));
  const h = Math.floor(s / 3600);
  return h
    ? `${h}:${pad2(Math.floor((s % 3600) / 60))}:${pad2(s % 60)}`
    : `${Math.floor(s / 60)}:${pad2(s % 60)}`;
};

/** The rest as the bar reads it: what is left, or — once over — how long past it. */
type BarRest = { over: boolean; time: string };

/**
 * The rest of THIS session, as the docked timer counts it (`RestTimer`: the
 * seconds left rounded up, over at zero, the overrun counting up), or null when
 * none runs for it.
 */
export const barRest = (
  rest: ActiveRest | null,
  workoutId: string,
  now: number,
): BarRest | null => {
  if (!rest || rest.workoutId !== workoutId) return null;
  const left = Math.ceil((rest.endsAt - now) / 1000);
  return left > 0 ? { over: false, time: mmss(left) } : { over: true, time: mmss(-left) };
};

/**
 * What the bar names: the split first when the record carries it, then the set
 * up next as the notification names it ("Upper A · Bench press · Set 3/4"),
 * `done` once every planned set is done, and — on a record older than the
 * next-set copy — the split alone, or `fallback` with none.
 */
export const sessionLine = (
  session: Pick<ActiveSession, 'day' | 'next'>,
  copy: { done: string; fallback: string },
): string => {
  const { next } = session;
  const day = typeof session.day === 'string' ? session.day.trim() : '';
  const what =
    next === null
      ? copy.done
      : next?.exerciseName
        ? [next.exerciseName, next.setLabel].filter(Boolean).join(' · ')
        : '';
  if (!day) return what || copy.fallback;
  return what ? `${day} · ${what}` : day;
};
