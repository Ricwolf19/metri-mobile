import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import food from './fixtures/app-food.json';
import notFound from './fixtures/app-not-found.json';
import search from './fixtures/app-search.json';

vi.mock('@/lib/env', () => ({
  API_URL: 'https://metrifitness.test',
  APP_VERSION: '1.0.0',
  WEB_URL: 'https://metrifitness.com',
}));

const fetchMock = vi.fn<typeof fetch>();

const answer = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers });

/** The client keeps its cooldown for the app's run: each test loads it afresh. */
const load = async () => {
  vi.resetModules();
  return import('./client');
};

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  vi.useFakeTimers();
  vi.setSystemTime(Date.parse('2026-12-21T12:00:00Z'));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('the USDA proxy', () => {
  // The routes are public: the words alone, no session, no account data.
  it('asks with the words alone, never a session', async () => {
    const { searchUsda } = await load();
    fetchMock.mockResolvedValue(answer(200, search));
    const foods = await searchUsda('greek yogurt');
    expect(foods).toHaveLength(6);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://metrifitness.test/api/foods/search?q=greek%20yogurt');
    expect(init?.headers).toEqual({ Accept: 'application/json' });
  });

  // The proxy answers 404 for a food missing its energy or a macro: nothing to save.
  it('reads a picked food, and a 404 as nothing to save', async () => {
    const { fetchUsdaFood } = await load();
    fetchMock.mockResolvedValueOnce(answer(200, food));
    expect(await fetchUsdaFood('170903')).toMatchObject({ servingG: 200 });
    fetchMock.mockResolvedValueOnce(answer(404, notFound));
    expect(await fetchUsdaFood('171477')).toBeNull();
  });

  // A 429 is honoured on the phone: nothing goes out until its Retry-After has passed.
  it('waits out a 429’s Retry-After, quietly', async () => {
    const { isQuietFailure, searchUsda } = await load();
    fetchMock.mockResolvedValueOnce(
      answer(429, { error: 'rate_limited' }, { 'Retry-After': '30' }),
    );
    const refused = await searchUsda('avena').catch((e: unknown) => e);
    expect(isQuietFailure(refused)).toBe(true);

    vi.advanceTimersByTime(29_000);
    const held = await searchUsda('avena').catch((e: unknown) => e);
    expect(isQuietFailure(held)).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(1_000);
    fetchMock.mockResolvedValueOnce(answer(200, search));
    expect(await searchUsda('avena')).toHaveLength(6);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  // 100 requests an hour per address: a Retry-After of up to an hour, held for ten minutes at most.
  it('holds an hour-long Retry-After for ten minutes at most', async () => {
    const { searchUsda } = await load();
    fetchMock.mockResolvedValueOnce(
      answer(429, { error: 'rate_limited' }, { 'Retry-After': '3600' }),
    );
    await searchUsda('arroz integral').catch(() => null);
    vi.advanceTimersByTime(599_000);
    await searchUsda('arroz integral').catch(() => null);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1_000);
    fetchMock.mockResolvedValueOnce(answer(200, search));
    expect(await searchUsda('arroz integral')).toHaveLength(6);
  });

  it.each([400, 502, 503])('answers a %i as unavailable, never a report', async (status) => {
    const { isQuietFailure, searchUsda } = await load();
    fetchMock.mockResolvedValueOnce(answer(status, { error: 'x' }));
    expect(isQuietFailure(await searchUsda('arroz').catch((e: unknown) => e))).toBe(true);
  });
});
