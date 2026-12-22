import { describe, expect, it } from 'vitest';

import type { DocSection } from '@/features/docs';
import { en as enDocs } from '@/features/docs/content/en';
import { es as esDocs } from '@/features/docs/content/es';

import { GUIDE_TERMS } from './guide-terms';

import {
  hitKey,
  pushRecent,
  spotlightSearch,
  spotlightSuggestions,
  type SpotlightHit,
  type SpotlightSources,
} from './search';

const doc = (id: string, title: string, tags: string[] = []): DocSection => ({
  id,
  category: 'training',
  order: 1,
  title,
  description: `What ${title} covers.`,
  tags,
  body: `${title} body text long enough to count as a real section of the knowledge base.`,
});

const action = (id: string, title: string, terms?: string[]): SpotlightHit => ({
  id,
  kind: 'action',
  title,
  terms,
  href: '/food/add',
});

const sources: SpotlightSources = {
  actions: [
    action('train', 'Today’s training', ['Entrenamiento de hoy']),
    action('food', 'Log food', ['Registrar comida']),
    action('water', 'Log water', ['Registrar agua']),
  ],
  screens: [
    { id: 'train', kind: 'screen', title: 'Train', href: '/(tabs)/training' },
    { id: 'metrics', kind: 'screen', title: 'Metrics', href: '/(tabs)/metrics' },
  ],
  exercises: [
    {
      id: 'press',
      kind: 'exercise',
      title: 'Press banca',
      terms: ['Bench Press'],
      href: '/training/exercises',
    },
    { id: 'curl', kind: 'exercise', title: 'Curl Araña', href: '/training/exercises' },
    { id: 'incline', kind: 'exercise', title: 'Incline Bench Press', href: '/training/exercises' },
    {
      id: 'stretch',
      kind: 'exercise',
      title: 'Estiramiento de isquios',
      href: '/training/exercises',
    },
  ],
  docs: [
    doc('progressive-overload', 'Progressive overload', ['hypertrophy']),
    doc('rm', 'When to test a max', ['1rm']),
  ],
  calculators: [{ id: 'onerm', kind: 'calculator', title: '1RM', href: '/calculators/onerm' }],
};

const ids = (query: string, key: string) =>
  spotlightSearch(query, sources)
    .find((g) => g.key === key)
    ?.hits.map((h) => h.id);

describe('spotlightSearch', () => {
  it('returns nothing for an empty query and only the groups that matched', () => {
    expect(spotlightSearch('   ', sources)).toEqual([]);
    expect(spotlightSearch('metr', sources).map((g) => g.key)).toEqual(['screens']);
  });

  // Quick actions come first: the palette is for doing, then for finding.
  it('lists actions before screens, exercises, guides and calculators', () => {
    expect(spotlightSearch('train', sources).map((g) => g.key)).toEqual(['actions', 'screens']);
  });

  it('matches exercises in either language, accent-insensitive, prefix first', () => {
    expect(ids('bench', 'exercises')).toEqual(['press', 'incline']);
    expect(ids('arana', 'exercises')).toEqual(['curl']);
    // Folded both ways: an accent typed, or a capital, finds the plain name too.
    expect(ids('ESTIRAMIENTO', 'exercises')).toEqual(['stretch']);
    expect(ids('estiramiento', 'exercises')).toEqual(['stretch']);
  });

  it('ranks a word that starts with the query over the query inside a word', () => {
    // "press": "Press banca" starts with it; "Incline Bench Press" has it as a word.
    expect(ids('press', 'exercises')).toEqual(['press', 'incline']);
    // "ench" only inside a word: still found, after nothing better.
    expect(ids('ench', 'exercises')).toEqual(['press', 'incline']);
  });

  it('finds a name by every word typed, in any order', () => {
    expect(ids('press incline', 'exercises')).toEqual(['incline']);
    expect(ids('banca   press', 'exercises')).toEqual(['press']);
  });

  it('finds an action by its name in the other language', () => {
    expect(ids('agua', 'actions')).toEqual(['water']);
  });

  it('routes a guide hit to its doc and a calculator hit to its screen', () => {
    const groups = spotlightSearch('1rm', sources);
    const guides = groups.find((g) => g.key === 'guides');
    const calcs = groups.find((g) => g.key === 'calculators');
    expect(guides?.hits[0]).toMatchObject({
      kind: 'guide',
      href: { pathname: '/docs/[id]', params: { id: 'rm' } },
    });
    expect(calcs?.hits[0].href).toBe('/calculators/onerm');
  });

  it('caps every group', () => {
    const many = {
      ...sources,
      screens: Array.from({ length: 9 }, (_, i) => ({
        id: `s${i}`,
        kind: 'screen' as const,
        title: `Screen ${i}`,
        href: '/(tabs)/training' as const,
      })),
    };
    expect(spotlightSearch('screen', many, 3)[0].hits).toHaveLength(3);
  });
});

// The app's words for its screens find the "How metri works" guide that walks through them.
describe('the guides an app word names', () => {
  const guidesFor = (query: string, docs: readonly DocSection[]) =>
    spotlightSearch(query, { ...sources, docs, guideTerms: GUIDE_TERMS })
      .find((g) => g.key === 'guides')
      ?.hits.map((h) => h.id) ?? [];

  it('name guides that exist in both languages', () => {
    for (const id of Object.keys(GUIDE_TERMS)) {
      expect(
        enDocs.some((d) => d.id === id),
        id,
      ).toBe(true);
      expect(
        esDocs.some((d) => d.id === id),
        `${id} (es)`,
      ).toBe(true);
    }
  });

  it.each([
    ['log a set', 'how-the-session'],
    ['plates', 'how-sets-load-effort'],
    ['RIR', 'how-sets-load-effort'],
    ['free session', 'how-free-session'],
    ['injury', 'how-free-session'],
    ['scan', 'how-logging-food'],
    ['scan', 'how-training-programs'],
    ['recipe', 'how-recipes-meals-water'],
    ['water', 'how-recipes-meals-water'],
    ['unknown day', 'how-food-diary'],
    ['export', 'how-your-data'],
    ['highlights', 'how-metrics-reports'],
    ['registrar una serie', 'how-the-session'],
    ['lesion', 'how-free-session'],
  ])('finds %s -> %s', (query, id) => {
    expect(guidesFor(query, enDocs)).toContain(id);
    expect(guidesFor(query, esDocs)).toContain(id);
  });
});

describe('spotlightSuggestions', () => {
  it('offers every quick action when nothing was picked yet', () => {
    const groups = spotlightSuggestions(sources, []);
    expect(groups.map((g) => g.key)).toEqual(['actions']);
    expect(groups[0].hits.map((h) => h.id)).toEqual(['train', 'food', 'water']);
  });

  // Recent picks first — a guide and an exercise among them — and a pick that is
  // gone (an exercise deleted since) never shows; the actions do not repeat them.
  it('puts the last picks that still exist first, then the other actions', () => {
    const recent = ['guide:rm', 'exercise:gone', 'action:food', 'exercise:curl'];
    const [first, second] = spotlightSuggestions(sources, recent);
    expect(first.key).toBe('recent');
    expect(first.hits.map(hitKey)).toEqual(['guide:rm', 'action:food', 'exercise:curl']);
    expect(second.hits.map((h) => h.id)).toEqual(['train', 'water']);
  });

  it('remembers a pick first, once, and only the last few', () => {
    expect(pushRecent(['a', 'b', 'c'], 'b')).toEqual(['b', 'a', 'c']);
    const long = Array.from({ length: 12 }, (_, i) => `k${i}`);
    expect(pushRecent(long, 'new')).toHaveLength(8);
    expect(pushRecent(long, 'new')[0]).toBe('new');
  });
});
