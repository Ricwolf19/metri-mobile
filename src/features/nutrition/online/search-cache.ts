import type { OnlineFood } from './types';

/**
 * What the online searches answered, per source and query, kept for the app's run so going back
 * to a query (or reopening the sheet) shows it at once instead of asking again — Open Food Facts'
 * budget is ten searches a minute. A failure is kept briefly, so a query that just failed is not
 * hammered, but a retry a little later goes out. Readers re-render through `subscribe`.
 */

export type SourceResult =
  { status: 'loading' } | { status: 'done'; foods: OnlineFood[] } | { status: 'failed' };

type Entry = { result: Exclude<SourceResult, { status: 'loading' }>; at: number };

/** An answer is asked again after this. */
export const DONE_TTL_MS = 10 * 60_000;
/** A failure is retried after this. */
export const FAILED_TTL_MS = 30_000;
/** Queries kept; the oldest goes first. */
const MAX_ENTRIES = 60;

export const createSearchCache = (now: () => number = Date.now) => {
  const entries = new Map<string, Entry>();
  const listeners = new Set<() => void>();
  let version = 0;
  return {
    /** What `key` answered last, or loading while nothing has. */
    read: (key: string): SourceResult => entries.get(key)?.result ?? { status: 'loading' },
    /** Whether `key`'s last answer still stands, so nothing need be asked. */
    isFresh: (key: string): boolean => {
      const entry = entries.get(key);
      if (!entry) return false;
      const ttl = entry.result.status === 'done' ? DONE_TTL_MS : FAILED_TTL_MS;
      return now() - entry.at < ttl;
    },
    write: (key: string, result: Entry['result']): void => {
      entries.delete(key);
      if (entries.size >= MAX_ENTRIES) {
        const oldest = entries.keys().next().value;
        if (oldest !== undefined) entries.delete(oldest);
      }
      entries.set(key, { result, at: now() });
      version += 1;
      listeners.forEach((listener) => listener());
    },
    subscribe: (listener: () => void): (() => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    version: (): number => version,
  };
};
