import { describe, expect, it } from 'vitest';

import { createRateGate } from './rate-gate';
import { createSearchCache, DONE_TTL_MS, FAILED_TTL_MS } from './search-cache';

describe('createRateGate', () => {
  it('spends its budget, then waits out the window', () => {
    let now = 0;
    const gate = createRateGate({ max: 2, windowMs: 60_000, now: () => now });
    expect([gate.take(), gate.take(), gate.take()]).toEqual([true, true, false]);
    now = 59_999;
    expect(gate.take()).toBe(false);
    now = 60_000;
    expect(gate.take()).toBe(true);
  });
});

describe('createSearchCache', () => {
  it('reads loading until a source answers, then its answer', () => {
    const cache = createSearchCache(() => 0);
    expect(cache.read('off|es|pan')).toEqual({ status: 'loading' });
    cache.write('off|es|pan', { status: 'done', foods: [] });
    expect(cache.read('off|es|pan')).toEqual({ status: 'done', foods: [] });
  });

  it('keeps an answer ten minutes and a failure thirty seconds', () => {
    let now = 0;
    const cache = createSearchCache(() => now);
    cache.write('ok', { status: 'done', foods: [] });
    cache.write('ko', { status: 'failed' });
    now = FAILED_TTL_MS;
    expect([cache.isFresh('ok'), cache.isFresh('ko')]).toEqual([true, false]);
    now = DONE_TTL_MS;
    expect(cache.isFresh('ok')).toBe(false);
    // Stale is still shown until the new answer lands.
    expect(cache.read('ok')).toEqual({ status: 'done', foods: [] });
  });

  it('tells its readers of every answer', () => {
    const cache = createSearchCache();
    let heard = 0;
    const stop = cache.subscribe(() => (heard += 1));
    cache.write('a', { status: 'failed' });
    stop();
    cache.write('b', { status: 'failed' });
    expect(heard).toBe(1);
    expect(cache.version()).toBe(2);
  });
});
