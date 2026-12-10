import { API_URL, APP_VERSION, WEB_URL } from '@/lib/env';
import { isNetworkFailure } from '@/lib/network-errors';
import type { LocaleCode } from '@/lib/storage';

import { fsFoodPath, fsSearchPath, parseFsFood, parseFsSearch } from './fatsecret';
import { offSearchUrl, parseOffSearch } from './off';
import { createRateGate } from './rate-gate';
import type { OnlineFood, OnlineFoodDetail } from './types';

/**
 * The online food search's requests, made only while the lifter has it ON (`useOnlineFeature`)
 * and the phone is online. Open Food Facts is asked straight from the phone with the search
 * words and the app's name; FatSecret through metrifitness.com with the words and the account's
 * session cookie (the one the profile and sync calls send), for account holders only. Nothing
 * else is sent: no diary, no identity beyond that session.
 *
 * Every failure here is an ANSWER, never a report: no signal, a refusal (401, 429, 503), a
 * timeout or Open Food Facts' budget spent all throw `OnlineUnavailable` or a network error,
 * which `isQuietFailure` recognises; the section then says the search is unavailable.
 */

/** Open Food Facts asks for an app name and a way to reach its makers: the site, no person. */
const OFF_USER_AGENT = `metri/${APP_VERSION} (${WEB_URL})`;

/** A search that has not answered by now is given up on, as unavailable. */
const TIMEOUT_MS = 10_000;

/** Under Open Food Facts' 10 searches a minute per IP (their API rules). */
const offBudget = createRateGate({ max: 10, windowMs: 60_000 });

/** An expected "not now": a refusal, a timeout, a spent budget, no session. Never reported. */
class OnlineUnavailable extends Error {
  constructor(readonly status: number | null) {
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
  // Cancelled before it went out (while the session was read): an abort fires its event once,
  // so the request would otherwise run to its timeout for nothing.
  if (signal?.aborted) cancel();
  const timer = setTimeout(cancel, TIMEOUT_MS);
  try {
    const res = await fetch(url, { headers, signal: own.signal });
    if (!res.ok) throw new OnlineUnavailable(res.status);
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
 * The account's session, as the profile and sync calls send it; none means no FatSecret. The auth
 * client is loaded on the first FatSecret request rather than imported: every screen that logs
 * food reaches this module, and none of them needs the auth client's native storage bound until
 * an account holder searches (nor do their component tests).
 */
const sessionHeaders = async (): Promise<Record<string, string>> => {
  const { authClient } = await import('@/features/auth/auth-client');
  const cookie = authClient.getCookie();
  if (!cookie) throw new OnlineUnavailable(401);
  return { Accept: 'application/json', Cookie: cookie };
};

/** Generic, branded and restaurant foods from FatSecret, through metrifitness.com. */
export const searchFatSecret = async (query: string, signal?: AbortSignal): Promise<OnlineFood[]> =>
  parseFsSearch(await getJson(`${API_URL}${fsSearchPath(query)}`, await sessionHeaders(), signal));

/**
 * One FatSecret food per 100 g, read when it is picked; null when FatSecret gives it no weight
 * (the proxy's 404), so there is nothing per 100 g to save.
 */
export const fetchFatSecretFood = async (id: string): Promise<OnlineFoodDetail | null> => {
  try {
    return parseFsFood(await getJson(`${API_URL}${fsFoodPath(id)}`, await sessionHeaders()));
  } catch (error) {
    if (error instanceof OnlineUnavailable && error.status === 404) return null;
    throw error;
  }
};
