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
    // No cookie jar either: a local lifter's ask (and an account holder's) carries no session.
    expect(init?.credentials).toBe('omit');
  });

  it('reads a picked food with its number alone, never a session', async () => {
    const { fetchUsdaFood } = await load();
    fetchMock.mockResolvedValueOnce(answer(200, food));
    await fetchUsdaFood('170903');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://metrifitness.test/api/foods/170903');
    expect(init?.headers).toEqual({ Accept: 'application/json' });
    expect(init?.credentials).toBe('omit');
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

  it.each([400, 404, 429, 502, 503])(
    'answers a %i as unavailable, never a report',
    async (status) => {
      const { isQuietFailure, searchUsda } = await load();
      fetchMock.mockResolvedValueOnce(answer(status, { error: 'x' }));
      expect(isQuietFailure(await searchUsda('arroz').catch((e: unknown) => e))).toBe(true);
    },
  );

  it('answers no signal as unavailable, never a report', async () => {
    const { isQuietFailure, searchUsda } = await load();
    fetchMock.mockRejectedValueOnce(new TypeError('Network request failed'));
    expect(isQuietFailure(await searchUsda('frijol').catch((e: unknown) => e))).toBe(true);
  });

  // Our own proxy answering outside its contract is a defect on our side: a 5xx still reports.
  it.each([500, 401, 403, 418])('takes a %i from the proxy as a surprise', async (status) => {
    const { isQuietFailure, searchUsda, fetchUsdaFood } = await load();
    fetchMock.mockResolvedValueOnce(answer(status, { error: 'x' }));
    expect(isQuietFailure(await searchUsda('lenteja').catch((e: unknown) => e))).toBe(false);
    fetchMock.mockResolvedValueOnce(answer(status, { error: 'x' }));
    expect(isQuietFailure(await fetchUsdaFood('170903').catch((e: unknown) => e))).toBe(false);
  });
});

describe('the food library', () => {
  const answered = {
    q: 'huevo',
    foods: [
      { id: 'egg-whole', name: 'Huevo entero', kcal: 143, proteinG: 12.6, carbsG: 0.7, fatG: 9.5 },
      { id: 'junk', name: 'No energy' },
    ],
    packaged: [
      { code: '7502261272279', name: 'Huevo', brand: 'Cresta Roja', kcal: 140, proteinG: null },
    ],
  };

  it('asks with the words and the language alone, never a session', async () => {
    const { searchLibrary } = await load();
    fetchMock.mockResolvedValue(answer(200, answered));
    const foods = await searchLibrary('huevo entero', 'es');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://metrifitness.test/api/foods/catalog?q=huevo%20entero&locale=es');
    expect(init?.headers).toEqual({ Accept: 'application/json' });
    expect(init?.credentials).toBe('omit');
    // The ids are the phone's own; an unknown macro stays unknown and leaves nothing to save by.
    expect(foods.map((f) => [f.source, f.phoneId, f.macros.proteinG, f.per100?.kcal])).toEqual([
      ['usda', 'egg-whole', 12.6, 143],
      ['off', 'off:7502261272279', null, undefined],
    ]);
  });

  // The library has no hourly allowance: USDA's 429 never shuts it.
  it('is still asked while USDA waits out its limit', async () => {
    const { searchLibrary, searchUsda } = await load();
    fetchMock.mockResolvedValueOnce(answer(429, {}, { 'Retry-After': '600' }));
    await searchUsda('huevo').catch(() => null);
    fetchMock.mockResolvedValueOnce(answer(200, answered));
    expect(await searchLibrary('huevo', 'es')).toHaveLength(2);
  });

  it('reads junk as nothing', async () => {
    const { searchLibrary } = await load();
    for (const body of [null, [], { foods: 'no' }, { packaged: [1, null] }]) {
      fetchMock.mockResolvedValueOnce(answer(200, body));
      expect(await searchLibrary('x', 'en')).toEqual([]);
    }
  });
});

describe('a picked result', () => {
  const per100 = { kcal: 118, proteinG: 10, carbsG: 6, fatG: 6, fiberG: 0 };
  const hit = {
    ref: '7502209113275',
    name: 'Yogur Griego natural',
    brand: null,
    restaurant: false,
    amount: { grams: 150, text: null },
    kcal: 177,
    macros: { proteinG: 15, carbsG: 9, fatG: 9 },
    servingG: 150,
  };

  it('keeps the per 100 g it carries, asking nothing', async () => {
    const { pickedDetail } = await load();
    expect(await pickedDetail({ ...hit, source: 'off', per100 })).toEqual({
      per100,
      servingG: 150,
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('reads a USDA hit’s through the proxy', async () => {
    const { pickedDetail } = await load();
    fetchMock.mockResolvedValueOnce(answer(200, food));
    expect(
      await pickedDetail({ ...hit, source: 'usda', ref: '170903', per100: null }),
    ).toMatchObject({ servingG: 200 });
    expect(fetchMock.mock.calls[0][0]).toBe('https://metrifitness.test/api/foods/170903');
  });

  // Hardening: the food route reads USDA's numbers only.
  it('never asks for a food by an id that is not USDA’s', async () => {
    const { pickedDetail } = await load();
    expect(await pickedDetail({ ...hit, source: 'off', per100: null })).toBeNull();
    const library = { ...hit, source: 'usda' as const, ref: 'fndds-1', phoneId: 'fndds-1' };
    expect(await pickedDetail({ ...library, per100: null })).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
