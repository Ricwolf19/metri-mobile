/**
 * A budget of `max` requests per `windowMs`, sliding: `take` spends one if any is left. Open Food
 * Facts allows 10 searches a minute per IP and bans past it, so the phone keeps under that on its
 * own (`client.ts`); a search over budget is answered as unavailable, quietly, and the next one
 * after the window goes out. The clock is passed in for the tests.
 */
export const createRateGate = ({
  max,
  windowMs,
  now = Date.now,
}: {
  max: number;
  windowMs: number;
  now?: () => number;
}) => {
  let spent: number[] = [];
  return {
    take: (): boolean => {
      const at = now();
      spent = spent.filter((t) => at - t < windowMs);
      if (spent.length >= max) return false;
      spent.push(at);
      return true;
    },
  };
};

/** The longest a server's `Retry-After` is honoured, so a bad header never shuts it for good. */
const MAX_RETRY_MS = 10 * 60_000;
/** A 429 with no readable `Retry-After` waits this long. */
const DEFAULT_RETRY_MS = 60_000;

/**
 * A server's `Retry-After` (seconds, or an HTTP date) as milliseconds from `now`, capped at ten
 * minutes; a missing or unreadable one is a minute.
 */
export const retryAfterMs = (header: string | null, now: number = Date.now()): number => {
  const value = header?.trim() ?? '';
  const ms = /^\d+$/.test(value)
    ? Number(value) * 1000
    : value
      ? Date.parse(value) - now
      : Number.NaN;
  if (!Number.isFinite(ms)) return DEFAULT_RETRY_MS;
  return Math.min(Math.max(ms, 0), MAX_RETRY_MS);
};

/**
 * A server that said "not now" (a 429 and its `Retry-After`, metrifitness.com's food proxy):
 * `hold` shuts it for that long, `open` says whether a request may go out. Every request in the
 * meantime is answered as unavailable on the phone, quietly, so the limit is never hit again. The
 * clock is passed in for the tests.
 */
export const createCooldown = (now: () => number = Date.now) => {
  let until = 0;
  return {
    open: (): boolean => now() >= until,
    hold: (ms: number): void => {
      until = Math.max(until, now() + ms);
    },
  };
};
