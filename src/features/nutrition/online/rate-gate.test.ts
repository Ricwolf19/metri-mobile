import { describe, expect, it } from 'vitest';

import { createCooldown, createRateGate, retryAfterMs } from './rate-gate';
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

describe('retryAfterMs', () => {
  it('reads seconds or an HTTP date, capped at ten minutes', () => {
    expect(retryAfterMs('30')).toBe(30_000);
    const now = Date.parse('2026-12-21T12:00:00Z');
    expect(retryAfterMs('Mon, 21 Dec 2026 12:02:00 GMT', now)).toBe(120_000);
    expect(retryAfterMs('86400')).toBe(600_000);
  });

  it('waits a minute when the header is missing or junk, never a negative time', () => {
    expect(retryAfterMs(null)).toBe(60_000);
    expect(retryAfterMs('soon')).toBe(60_000);
    const now = Date.parse('2026-12-21T12:00:00Z');
    expect(retryAfterMs('Mon, 21 Dec 2026 11:00:00 GMT', now)).toBe(0);
  });
});

describe('createCooldown', () => {
  it('stays shut for as long as the server asked, the longest ask winning', () => {
    let now = 0;
    const cooldown = createCooldown(() => now);
    expect(cooldown.open()).toBe(true);
    cooldown.hold(30_000);
    cooldown.hold(5_000);
    now = 29_999;
    expect(cooldown.open()).toBe(false);
    now = 30_000;
    expect(cooldown.open()).toBe(true);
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
