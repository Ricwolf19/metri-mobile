import { API_URL } from '@/lib/env';
import { isNetworkFailure } from '@/lib/network-errors';
import type { LocaleCode } from '@/lib/storage';

import { librarySearchPath, parseLibrary } from './library';
import { createCooldown, retryAfterMs } from './rate-gate';
import type { OnlineFood, OnlineFoodDetail } from './types';
import { parseUsdaFood, parseUsdaSearch, usdaFoodPath, usdaSearchPath } from './usda';

/**
 * The online food search's requests, made only while the lifter has it ON (`useOnlineFeature`)
 * and the phone is online. ONE service is asked, metrifitness.com (owner), so a word finds here
 * what it finds on the site: its food library, and USDA FoodData Central through it. The words, the
 * app's language and a picked USDA food's id go out, for every lifter, local ones included (the
 * exception in the root AGENTS.md, "What this is"): no diary, no identity, no session.
 *
 * A failure is an ANSWER, never a report: no signal, a timeout, a 429's cooldown and the routes'
 * contracted refusals (`CONTRACT`) all throw `OnlineUnavailable` or a network error, which
 * `isQuietFailure` recognises; the section then says the search is unavailable. Any OTHER status
 * (a plain 500, a 401…) is a surprise: `UnexpectedStatus`, which is not quiet, so the caller
 * reports it (root AGENTS.md, "Telemetry is for surprises only").
 */

/** A search that has not answered by now is given up on, as unavailable. */
const TIMEOUT_MS = 10_000;

/** An expected "not now": a refusal, a timeout, a cooldown. Never reported. */
class OnlineUnavailable extends Error {
  constructor(
    readonly status: number | null,
    /** A refusal's `Retry-After`, as sent. */
    readonly retryAfter: string | null = null,
  ) {
    super(`online food search unavailable${status == null ? '' : ` (${status})`}`);
    this.name = 'OnlineUnavailable';
  }
}

/** metrifitness.com answered a status outside its contract: a defect on our side, reported. */
class UnexpectedStatus extends Error {
  constructor(readonly status: number) {
    super(`food proxy answered an unexpected ${status}`);
    this.name = 'UnexpectedStatus';
  }
}

/** The statuses metrifitness.com's food routes may refuse with (the web repo's contract). */
const CONTRACT: ReadonlySet<number> = new Set([400, 404, 429, 502, 503]);

/** An expected failure — shown as "unavailable", never sent to `captureError`. */
export const isQuietFailure = (error: unknown): boolean =>
  error instanceof OnlineUnavailable ||
  isNetworkFailure(error) ||
  (error instanceof Error && error.name === 'AbortError');

/**
 * One GET, given up after `TIMEOUT_MS` and cancelled with `signal` (a newer query): JSON, or a
 * throw. A cancel rethrows as it came (the caller drops it); a timeout is `OnlineUnavailable`.
 */
const getJson = async (url: string, signal?: AbortSignal): Promise<unknown> => {
  const own = new AbortController();
  const cancel = () => own.abort();
  signal?.addEventListener('abort', cancel);
  // Cancelled before it went out: an abort fires its event once,
  // so the request would otherwise run to its timeout for nothing.
  if (signal?.aborted) cancel();
  const timer = setTimeout(cancel, TIMEOUT_MS);
  try {
    // `omit`: no cookie the platform may hold rides along, so nothing gets a session.
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      credentials: 'omit',
      signal: own.signal,
    });
    if (!res.ok) throw new OnlineUnavailable(res.status, res.headers.get('Retry-After'));
    return await res.json();
  } catch (error) {
    if (signal?.aborted || error instanceof OnlineUnavailable) throw error;
    if (own.signal.aborted) throw new OnlineUnavailable(null);
    throw error;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', cancel);
  }
};

const askMetri = async (path: string, signal?: AbortSignal): Promise<unknown> => {
  try {
    return await getJson(`${API_URL}${path}`, signal);
  } catch (error) {
    // A status our own routes should never answer: a surprise, not an answer.
    if (error instanceof OnlineUnavailable && error.status != null && !CONTRACT.has(error.status)) {
      throw new UnexpectedStatus(error.status);
    }
    throw error;
  }
};

/** metrifitness.com's food library: USDA's foods in the app's language and Mexico's packages. */
export const searchLibrary = async (
  query: string,
  locale: LocaleCode,
  signal?: AbortSignal,
): Promise<OnlineFood[]> => parseLibrary(await askMetri(librarySearchPath(query, locale), signal));

/**
 * The USDA routes allow 100 requests an hour per internet address; a 429 shuts them on the phone
 * for its `Retry-After` (ten minutes at most, a minute when unreadable: `retryAfterMs`). The
 * library has no such limit and is asked on.
 */
const usdaCooldown = createCooldown();

const askUsda = async (path: string, signal?: AbortSignal): Promise<unknown> => {
  if (!usdaCooldown.open()) throw new OnlineUnavailable(429);
  try {
    return await askMetri(path, signal);
  } catch (error) {
    if (error instanceof OnlineUnavailable && error.status === 429) {
      usdaCooldown.hold(retryAfterMs(error.retryAfter));
    }
    throw error;
  }
};

/** Generic and branded foods from USDA FoodData Central, through metrifitness.com. */
export const searchUsda = async (query: string, signal?: AbortSignal): Promise<OnlineFood[]> =>
  parseUsdaSearch(await askUsda(usdaSearchPath(query), signal));

/**
 * One USDA food per 100 g, read when it is picked; null when the proxy answers 404 (no such food,
 * or one missing its energy or a macro), so there is nothing per 100 g to save.
 */
export const fetchUsdaFood = async (id: string): Promise<OnlineFoodDetail | null> => {
  try {
    return parseUsdaFood(await askUsda(usdaFoodPath(id)));
  } catch (error) {
    if (error instanceof OnlineUnavailable && error.status === 404) return null;
    throw error;
  }
};

/**
 * A picked result's per 100 g, to save it with: its own when it carries one (the library's), else
 * read through metrifitness.com — for a hit of its USDA search ONLY, whose ids its food route
 * knows. Null when there is nothing per 100 g to save.
 */
export const pickedDetail = async (food: OnlineFood): Promise<OnlineFoodDetail | null> => {
  if (food.per100) return { per100: food.per100, servingG: food.servingG };
  return food.source === 'usda' && !food.phoneId ? fetchUsdaFood(food.ref) : null;
};
