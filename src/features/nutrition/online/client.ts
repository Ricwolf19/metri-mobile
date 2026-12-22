import { API_URL, APP_VERSION, WEB_URL } from '@/lib/env';
import { isNetworkFailure } from '@/lib/network-errors';
import type { LocaleCode } from '@/lib/storage';

import { offSearchUrl, parseOffSearch } from './off';
import { createCooldown, createRateGate, retryAfterMs } from './rate-gate';
import type { OnlineFood, OnlineFoodDetail } from './types';
import { parseUsdaFood, parseUsdaSearch, usdaFoodPath, usdaSearchPath } from './usda';

/**
 * The online food search's requests, made only while the lifter has it ON (`useOnlineFeature`)
 * and the phone is online. Open Food Facts is asked straight from the phone with the search
 * words and the app's name; USDA FoodData Central through metrifitness.com with the words or a
 * food id alone, for account holders only. Nothing else is sent: no diary, no identity.
 *
 * Every failure here is an ANSWER, never a report: no signal, a refusal (400, 404, 429, 502,
 * 503), a timeout, a 429's cooldown or Open Food Facts' budget spent all throw
 * `OnlineUnavailable` or a network error, which `isQuietFailure` recognises; the section then
 * says the search is unavailable.
 */

/** Open Food Facts asks for an app name and a way to reach its makers: the site, no person. */
const OFF_USER_AGENT = `metri/${APP_VERSION} (${WEB_URL})`;

/** A search that has not answered by now is given up on, as unavailable. */
const TIMEOUT_MS = 10_000;

/** Under Open Food Facts' 10 searches a minute per IP (their API rules). */
const offBudget = createRateGate({ max: 10, windowMs: 60_000 });

/** An expected "not now": a refusal, a timeout, a spent budget. Never reported. */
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

/** An expected failure — shown as "unavailable", never sent to `captureError`. */
export const isQuietFailure = (error: unknown): boolean =>
  error instanceof OnlineUnavailable ||
  isNetworkFailure(error) ||
  (error instanceof Error && error.name === 'AbortError');

/**
 * One GET, given up after `TIMEOUT_MS` and cancelled with `signal` (a newer query): JSON, or a
 * throw. A cancel rethrows as it came (the caller drops it); a timeout is `OnlineUnavailable`.
 */
const getJson = async (
  url: string,
  headers: Record<string, string>,
  signal?: AbortSignal,
): Promise<unknown> => {
  const own = new AbortController();
  const cancel = () => own.abort();
  signal?.addEventListener('abort', cancel);
  // Cancelled before it went out: an abort fires its event once,
  // so the request would otherwise run to its timeout for nothing.
  if (signal?.aborted) cancel();
  const timer = setTimeout(cancel, TIMEOUT_MS);
  try {
    const res = await fetch(url, { headers, signal: own.signal });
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

/** Packaged products from Open Food Facts, straight from the phone. */
export const searchOff = async (
  query: string,
  locale: LocaleCode,
  signal?: AbortSignal,
): Promise<OnlineFood[]> => {
  if (!offBudget.take()) throw new OnlineUnavailable(429);
  const body = await getJson(
    offSearchUrl(query, locale),
    { Accept: 'application/json', 'User-Agent': OFF_USER_AGENT },
    signal,
  );
  return parseOffSearch(body, locale);
};

/**
 * USDA FoodData Central's generic and branded foods, through metrifitness.com (owner's decision,
 * 2026-12-21, replacing FatSecret). The routes are public: nothing but the words (or the food id)
 * and the app's Accept go out — no session, no account data. The CALLER still asks only for an
 * account holder (`OnlineFoodResults`): local lifters never reach metri's server (root
 * AGENTS.md), an owner's call pending (`src/features/nutrition/AGENTS.md`). The proxy allows 100
 * requests an hour per internet address; its 429 shuts it on the phone for its `Retry-After`
 * (`usdaCooldown`; ten minutes at most, a minute when unreadable: `retryAfterMs`).
 */
const usdaCooldown = createCooldown();
const USDA_HEADERS = { Accept: 'application/json' };

const askUsda = async (path: string, signal?: AbortSignal): Promise<unknown> => {
  if (!usdaCooldown.open()) throw new OnlineUnavailable(429);
  try {
    return await getJson(`${API_URL}${path}`, USDA_HEADERS, signal);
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
