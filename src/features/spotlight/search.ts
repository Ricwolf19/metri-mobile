import type { Href } from 'expo-router';
import type { ComponentType } from 'react';

import type { IconProps } from '@/components/icons';
import { searchDocs, type DocSection } from '@/features/docs';
import { fold } from '@/lib/text';

/**
 * One search over everything the app can do and open: quick actions first, then
 * screens, the exercise library, the guides and the calculators. Pure — the
 * provider hands in the sources it read at open time and routes the hit it gets
 * back. Matching folds case and accents ("estiramiento" finds "Estiramiento",
 * "arana" finds "Araña") and ranks within a group: the title starting with the
 * query, then a word of it starting with it, then the query anywhere, then every
 * typed word somewhere; ties keep source order. The guides keep their own
 * title > tags > body ranking (`searchDocs`).
 */
export type SpotlightKind = 'action' | 'screen' | 'exercise' | 'guide' | 'calculator';

export type SpotlightHit = {
  id: string;
  kind: SpotlightKind;
  title: string;
  href: Href;
  /** Other words it answers to: its title in the other language, an exercise's stored name. */
  terms?: readonly string[];
  /** Its own glyph; without one it takes its kind's (`SpotlightRow`). */
  icon?: ComponentType<IconProps>;
};

export type SpotlightGroupKey =
  'recent' | 'actions' | 'screens' | 'exercises' | 'guides' | 'calculators';
export type SpotlightGroup = { key: SpotlightGroupKey; hits: SpotlightHit[] };

export type SpotlightSources = {
  actions: readonly SpotlightHit[];
  screens: readonly SpotlightHit[];
  exercises: readonly SpotlightHit[];
  docs: readonly DocSection[];
  /** A guide's app-side words (`GUIDE_TERMS`): a guide one of them names leads its group. */
  guideTerms?: Readonly<Record<string, readonly string[]>>;
  calculators: readonly SpotlightHit[];
};

const PER_GROUP = 5;
/** How many of the last picks the empty palette offers. */
const RECENT_SHOWN = 4;
/** How many picks are remembered. */
const RECENT_KEPT = 8;

/** What a pick is remembered by: its kind and id, never its title (the language changes). */
export const hitKey = (hit: Pick<SpotlightHit, 'kind' | 'id'>): string => `${hit.kind}:${hit.id}`;

const guideHit = (d: DocSection): SpotlightHit => ({
  id: d.id,
  kind: 'guide',
  title: d.title,
  href: { pathname: '/docs/[id]', params: { id: d.id } },
});

/** Word boundaries in a title: spaces and the punctuation names carry. */
const WORD = /[\s\-/(),.&·]+/;

/** 0 best … 3 worst, or null for no match. */
const score = (hit: SpotlightHit, q: string, words: readonly string[]): number | null => {
  let best: number | null = null;
  for (const raw of [hit.title, ...(hit.terms ?? [])]) {
    const key = fold(raw);
    const s = key.startsWith(q)
      ? 0
      : key.split(WORD).some((w) => w.startsWith(q))
        ? 1
        : key.includes(q)
          ? 2
          : words.length > 1 && words.every((w) => key.includes(w))
            ? 3
            : null;
    if (s !== null && (best === null || s < best)) best = s;
  }
  return best;
};

/** Shorter than this, a query names no app word: "a" sits in nearly all of them. */
const TERM_MIN = 3;

type FoldedTerm = { key: string; words: readonly string[] };
type GuideTerms = NonNullable<SpotlightSources['guideTerms']>;

/**
 * Each table of guide terms folded ONCE, the first time it is searched: the table is a
 * module constant (`GUIDE_TERMS`), so every keystroke after the first reads it as it is,
 * never folding each term again.
 */
const foldedTables = new WeakMap<GuideTerms, Readonly<Record<string, readonly FoldedTerm[]>>>();

const foldedTerms = (terms: GuideTerms): Readonly<Record<string, readonly FoldedTerm[]>> => {
  const cached = foldedTables.get(terms);
  if (cached) return cached;
  const folded = Object.fromEntries(
    Object.entries(terms).map(([id, list]) => [
      id,
      list.map((term) => {
        const key = fold(term);
        return { key, words: key.split(WORD) };
      }),
    ]),
  );
  foldedTables.set(terms, folded);
  return folded;
};

/**
 * The guides: those an app word names first (the query starting one of its
 * words, or every typed word in it), then the knowledge base's own ranking,
 * each guide once.
 */
const guides = (sources: SpotlightSources, q: string): DocSection[] => {
  const words = q.split(/\s+/).filter(Boolean);
  const terms = q.length >= TERM_MIN && sources.guideTerms ? foldedTerms(sources.guideTerms) : null;
  const named = terms
    ? sources.docs.filter((d) =>
        (terms[d.id] ?? []).some(
          ({ key, words: termWords }) =>
            termWords.some((w) => w.startsWith(q)) ||
            key.startsWith(q) ||
            (words.length > 1 && words.every((w) => key.includes(w))),
        ),
      )
    : [];
  const seen = new Set(named.map((d) => d.id));
  return [...named, ...searchDocs(sources.docs, q).filter((d) => !seen.has(d.id))];
};

const rank = (items: readonly SpotlightHit[], q: string): SpotlightHit[] => {
  const words = q.split(/\s+/).filter(Boolean);
  return items
    .map((hit, i) => ({ hit, i, s: score(hit, q, words) }))
    .filter((x): x is { hit: SpotlightHit; i: number; s: number } => x.s !== null)
    .sort((a, b) => a.s - b.s || a.i - b.i)
    .map((x) => x.hit);
};

/** Typed: every group that matched, in the palette's order, each capped. */
export const spotlightSearch = (
  query: string,
  sources: SpotlightSources,
  perGroup = PER_GROUP,
): SpotlightGroup[] => {
  const q = fold(query.trim()).replace(/\s+/g, ' ');
  if (!q) return [];
  const groups: SpotlightGroup[] = [
    { key: 'actions', hits: rank(sources.actions, q).slice(0, perGroup) },
    { key: 'screens', hits: rank(sources.screens, q).slice(0, perGroup) },
    { key: 'exercises', hits: rank(sources.exercises, q).slice(0, perGroup) },
    { key: 'guides', hits: guides(sources, q).slice(0, perGroup).map(guideHit) },
    { key: 'calculators', hits: rank(sources.calculators, q).slice(0, perGroup) },
  ];
  return groups.filter((g) => g.hits.length > 0);
};

/**
 * Nothing typed: the last picks that still exist (an exercise deleted since is
 * dropped), then the quick actions not already among them.
 */
export const spotlightSuggestions = (
  sources: SpotlightSources,
  recent: readonly string[],
): SpotlightGroup[] => {
  const known = new Map<string, SpotlightHit>();
  for (const hit of [
    ...sources.actions,
    ...sources.screens,
    ...sources.exercises,
    ...sources.calculators,
  ]) {
    known.set(hitKey(hit), hit);
  }
  const guide = (key: string) => {
    const id = key.startsWith('guide:') ? key.slice('guide:'.length) : null;
    const doc = id ? sources.docs.find((d) => d.id === id) : undefined;
    return doc ? guideHit(doc) : undefined;
  };
  const recentHits = recent
    .map((key) => known.get(key) ?? guide(key))
    .filter((hit): hit is SpotlightHit => !!hit)
    .slice(0, RECENT_SHOWN);
  const shown = new Set(recentHits.map(hitKey));
  const groups: SpotlightGroup[] = [
    { key: 'recent', hits: recentHits },
    { key: 'actions', hits: sources.actions.filter((a) => !shown.has(hitKey(a))) },
  ];
  return groups.filter((g) => g.hits.length > 0);
};

/** The remembered picks after `key`: it first, no repeats, the oldest dropped. */
export const pushRecent = (recent: readonly string[], key: string): string[] =>
  [key, ...recent.filter((k) => k !== key)].slice(0, RECENT_KEPT);
