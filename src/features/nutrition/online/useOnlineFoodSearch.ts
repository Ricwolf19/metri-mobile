import { useEffect, useSyncExternalStore } from 'react';

import type { LocaleCode } from '@/lib/storage';
import { captureError } from '@/lib/telemetry';

import { isQuietFailure, searchFatSecret, searchOff } from './client';
import { createSearchCache, type SourceResult } from './search-cache';
import type { OnlineFood } from './types';

/** Fewer letters than this search nothing online: two letters match half of every catalogue. */
export const MIN_ONLINE_QUERY = 3;

/**
 * The online search waits for this much more stillness than the list's own (`FoodPicker`'s
 * 150 ms): a word being typed is not asked for, and each source is asked once per query.
 */
const ONLINE_PAUSE_MS = 500;

const cache = createSearchCache();
/**
 * Queries being asked right now, by the signal that cancels each, so two readers never ask
 * twice. A cancelled one no longer counts: it writes nothing, so a reader back on its query asks
 * again instead of waiting on an answer that never lands.
 */
const asking = new Map<string, AbortSignal>();

/** Ask `key` once, unless its answer stands or it is being asked; a cancel writes nothing. */
const ask = (
  key: string,
  run: (signal: AbortSignal) => Promise<OnlineFood[]>,
  signal: AbortSignal,
): void => {
  if (cache.isFresh(key) || asking.get(key)?.aborted === false) return;
  asking.set(key, signal);
  run(signal)
    .then((foods) => {
      if (!signal.aborted) cache.write(key, { status: 'done', foods });
    })
    .catch((error: unknown) => {
      if (signal.aborted) return;
      // An offline phone, a refusal, a timeout: answers, never reports (root AGENTS.md).
      if (!isQuietFailure(error)) captureError(error);
      cache.write(key, { status: 'failed' });
    })
    .finally(() => {
      // A newer ask of the same query may hold the entry by now.
      if (asking.get(key) === signal) asking.delete(key);
    });
};

type Options = {
  /** The list's settled query. */
  query: string;
  locale: LocaleCode;
  /** On, online and worth asking: the caller's gate (`OnlineFoodResults`). */
  active: boolean;
  /** An account holder's search also asks FatSecret through metrifitness.com. */
  withFatSecret: boolean;
};

/**
 * The online results for `query`, per source: loading until a source answers, then its foods or
 * a quiet failure; null for a source not asked (inactive, or FatSecret without an account). A
 * newer query cancels the older one's requests (`AbortController`), so a slow answer for "pizz"
 * never lands under "pizza".
 */
export const useOnlineFoodSearch = ({ query, locale, active, withFatSecret }: Options) => {
  useSyncExternalStore(cache.subscribe, cache.version);
  const words = query.trim().toLowerCase();
  const offKey = `off|${locale}|${words}`;
  const fsKey = `fatsecret|${words}`;
  const asked = active && words.length >= MIN_ONLINE_QUERY;

  useEffect(() => {
    if (!asked) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      ask(offKey, (signal) => searchOff(words, locale, signal), controller.signal);
      if (withFatSecret) {
        ask(fsKey, (signal) => searchFatSecret(words, signal), controller.signal);
      }
    }, ONLINE_PAUSE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [asked, words, locale, withFatSecret, offKey, fsKey]);

  const off: SourceResult | null = asked ? cache.read(offKey) : null;
  const fatsecret: SourceResult | null = asked && withFatSecret ? cache.read(fsKey) : null;
  return { asked, off, fatsecret };
};
