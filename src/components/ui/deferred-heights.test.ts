import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  createHeightStore,
  HEIGHT_CAP,
  heightKey,
  parseHeights,
  withHeight,
} from './deferred-heights';

describe('heightKey', () => {
  it('names the block, the window width and the font scale', () => {
    expect(heightKey('metrics.body', 411.43, 1)).toBe('metrics.body@411x1');
    expect(heightKey('metrics.body', 411, 1.299999)).toBe('metrics.body@411x1.3');
  });

  it('never shares a height across a rotation or a font change', () => {
    const portrait = heightKey('a', 411, 1);
    expect(heightKey('a', 914, 1)).not.toBe(portrait);
    expect(heightKey('a', 411, 1.3)).not.toBe(portrait);
  });
});

describe('parseHeights', () => {
  it('reads nothing from a missing, broken or wrongly shaped value', () => {
    expect(parseHeights(undefined)).toEqual({});
    expect(parseHeights('{not json')).toEqual({});
    expect(parseHeights('[1,2]')).toEqual({});
    expect(parseHeights('42')).toEqual({});
    expect(parseHeights('null')).toEqual({});
  });

  it('keeps only positive, finite heights', () => {
    expect(parseHeights(JSON.stringify({ a: 120, b: -3, c: 'tall', d: 0, e: null }))).toEqual({
      a: 120,
    });
  });

  it('holds a stored map to the cap, the newest kept', () => {
    const big = Object.fromEntries(
      Array.from({ length: HEIGHT_CAP + 10 }, (_, i) => [`k${i}`, i + 1]),
    );
    const read = parseHeights(JSON.stringify(big));
    expect(Object.keys(read)).toHaveLength(HEIGHT_CAP);
    expect(read.k0).toBeUndefined();
    expect(read[`k${HEIGHT_CAP + 9}`]).toBe(HEIGHT_CAP + 10);
  });
});

describe('withHeight', () => {
  it('rounds, moves the key to the newest end and drops the oldest past the cap', () => {
    const map = withHeight({ a: 1, b: 2, c: 3 }, 'a', 10.6, 3);
    expect(Object.keys(map)).toEqual(['b', 'c', 'a']);
    expect(map.a).toBe(11);
    const next = withHeight(map, 'd', 4, 3);
    expect(Object.keys(next)).toEqual(['c', 'a', 'd']);
  });
});

describe('createHeightStore', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('reads storage once, and writes one map a beat after the last change', () => {
    const load = vi.fn(() => JSON.stringify({ a: 100 }));
    const save = vi.fn();
    const store = createHeightStore({ load, save });
    expect(store.get('a')).toBe(100);
    store.set('b', 200);
    store.set('b', 240);
    expect(store.get('b')).toBe(240);
    expect(load).toHaveBeenCalledTimes(1);
    expect(save).not.toHaveBeenCalled();
    vi.advanceTimersByTime(600);
    expect(save).toHaveBeenCalledTimes(1);
    expect(JSON.parse(save.mock.calls[0][0] as string)).toEqual({ a: 100, b: 240 });
  });

  it('writes nothing for a height it already holds or one that is not a height', () => {
    const save = vi.fn();
    const store = createHeightStore({ load: () => JSON.stringify({ a: 100 }), save });
    store.set('a', 100.4);
    store.set('b', 0);
    store.set('c', Number.NaN);
    vi.advanceTimersByTime(600);
    expect(save).not.toHaveBeenCalled();
  });

  it('starts empty over a corrupt stored value', () => {
    const store = createHeightStore({ load: () => '{"a":', save: vi.fn() });
    expect(store.get('a')).toBeUndefined();
  });
});
