import { describe, expect, it } from 'vitest';

import { isCalcId } from '@/features/calculators/types';
import { isNearbyPlace } from '@/features/nearby/nearby';
import { SYNC_PAUSED } from '@/features/sync/paused';
import { en as enDict } from '@/i18n/en';
import { es as esDict } from '@/i18n/es';
import { fold } from '@/lib/text';

import { docNeighbours } from './catalog';
import { docOutline, findHeading } from './doc-sections';
import { en } from './content/en';
import { appGlossaryTerms as enAppTerms, appOnly as enAppOnly } from './content/en/app-only';
import { glossaryTerms as enWebTerms } from './content/en/glossary';
import { es } from './content/es';
import { appGlossaryTerms as esAppTerms, appOnly as esAppOnly } from './content/es/app-only';
import { glossaryTerms as esWebTerms } from './content/es/glossary';
import { searchDocs } from './index';
import { DOC_CATEGORIES } from './types';

describe('knowledge base parity', () => {
  it('keeps the same id sequence in both languages', () => {
    expect(es.map((d) => d.id)).toEqual(en.map((d) => d.id));
  });

  it('has unique ids, non-empty bodies and descriptions, and lowercase tags', () => {
    for (const docs of [en, es]) {
      const ids = docs.map((d) => d.id);
      expect(new Set(ids).size).toBe(ids.length);
      for (const d of docs) {
        expect(d.body.trim().length, d.id).toBeGreaterThan(40);
        expect(d.description.trim().length, d.id).toBeGreaterThan(10);
        expect(d.tags.length, d.id).toBeGreaterThan(0);
        for (const tag of d.tags) expect(tag, d.id).toBe(tag.toLowerCase());
      }
    }
  });

  // metrifitness.com's sections, in its order: the app adds none of its own.
  it("reads in the web's sections, each guide in its place", () => {
    for (const docs of [en, es]) {
      const sections = docs.map((d) => DOC_CATEGORIES.indexOf(d.category));
      expect(sections.every((i) => i >= 0)).toBe(true);
      expect(sections).toEqual([...sections].sort((a, b) => a - b));
    }
    expect([...new Set(en.map((d) => d.category))]).toEqual([...DOC_CATEGORIES]);
  });

  // The app's manual is metrifitness.com's (owner's call, 2026-12-01): its guides in the web's
  // order, and only the icons guide, which the web has no use for, written here.
  it("reads getting started in the web's order, the app's own guide last", () => {
    for (const docs of [en, es])
      expect(docs.filter((d) => d.category === 'getting-started').map((d) => d.id)).toEqual([
        'welcome',
        'metri-web',
        'metri-app',
        'app-guide',
        'body-and-nutrition',
        'app-faq',
        // "How metri works" (2026-12-21): a guide per module, by the web's order.
        'how-training-programs',
        'how-the-session',
        'how-sets-load-effort',
        'how-progression',
        'how-free-session',
        'how-swaps-warmups',
        'how-food-diary',
        'how-logging-food',
        'how-recipes-meals-water',
        'how-body-photos',
        'how-metrics-reports',
        'how-your-data',
        'app-conventions',
      ]);
    expect(enAppOnly.map((d) => d.id)).toEqual(['app-conventions']);
  });

  it("keeps the app's own guides after the web's in their section", () => {
    for (const d of [...enAppOnly, ...esAppOnly]) expect(d.order, d.id).toBeGreaterThanOrEqual(100);
    expect(esAppOnly.map((d) => d.id)).toEqual(enAppOnly.map((d) => d.id));
  });

  // Reading on from a guide stays inside its section.
  it('pages within a section', () => {
    expect(docNeighbours(en, 'welcome').prev).toBeNull();
    expect(docNeighbours(en, 'welcome').next?.id).toBe('metri-web');
    const last = en.filter((d) => d.category === 'getting-started').at(-1);
    expect(docNeighbours(en, last?.id ?? '').next).toBeNull();
  });

  // A `#section` too: the guide opens there, and a section it lacks opens at the top.
  it('only links to docs that exist, and to sections they have', () => {
    for (const docs of [en, es]) {
      const byId = new Map(docs.map((d) => [d.id, d]));
      for (const d of docs) {
        for (const m of d.body.matchAll(/\]\((?:\/es)?\/docs\/([a-z0-9-]+)(?:#([^)\s]+))?\)/g)) {
          const target = byId.get(m[1]);
          expect(target, `${d.id} -> ${m[1]}`).toBeDefined();
          if (m[2] && target)
            expect(findHeading(docOutline(target.body), m[2]), `${d.id} -> ${m[0]}`).toBeDefined();
        }
      }
    }
  });

  // sync-docs writes a web guide's calculator links as the app's routes; a
  // hand-written guide must too, or the link leaves the app for the site.
  it("links calculators only by the app's own route, to ones it has", () => {
    for (const docs of [en, es]) {
      for (const d of docs) {
        for (const m of d.body.matchAll(/\]\(\/calculators\/([^)\s]*)\)/g))
          expect(isCalcId(m[1]), `${d.id} -> ${m[1]}`).toBe(true);
      }
    }
    for (const d of [...enAppOnly, ...esAppOnly])
      expect(d.body, d.id).not.toMatch(/\]\((?:\/es)?\/(?:tools|herramientas)\//);
  });

  it('leaves no web component in a body', () => {
    for (const d of [...en, ...es]) expect(d.body, d.id).not.toMatch(/<\/?[A-Z][A-Za-z]*[\s>/]/);
  });

  // The light/dark picker was removed on 2026-10-20; the app guide went on offering it.
  it('never sends anyone to the removed appearance setting', () => {
    for (const d of [...en, ...es]) expect(d.body, d.id).not.toMatch(/Appearance|Apariencia/);
  });

  // Starting a program asks for training days only since 2026-11-16 (the hour is the
  // lifter's, the reminder's time is set in Notifications); the guides went on promising one.
  it('never promises a time per split', () => {
    for (const d of [...en, ...es])
      expect(d.body, d.id).not.toMatch(
        /weekday\s+(and|or)\s+time|time per split|una hora por split|el día [yo]\s+la hora/,
      );
  });

  // Settings and notifications sit behind the gear of a tab's header (the avatar
  // that once opened the sync panel left the row on 2026-12-02, its sync ring now
  // the line over the tab bar), and the guides went on sending people to the avatar.
  it('never sends anyone to the avatar for settings', () => {
    for (const d of [...en, ...es])
      expect(d.body, d.id).not.toMatch(
        /behind your avatar|your avatar\. Here|profile from the avatar|detrás de tu avatar|tu avatar\. Aquí|perfil desde el avatar/,
      );
  });

  // The app guide walked a "Progress" tab the app no longer has and left Nutrition out.
  // It comes from metrifitness.com now (`app-guide`), so the web's copy is what this holds. The
  // web names a tab "the Metrics tab" / "la pestaña Métricas"; the "(Metrics tab)" the
  // hand-written guides used matches nothing there, so the matcher must find some.
  it('walks the tabs the app has, and names no other', () => {
    for (const [docs, dict, inTab] of [
      [en, enDict, /(?:\bthe|'s) (\p{Lu}\p{L}*) tab\b/gu],
      [es, esDict, /\bpestaña (\p{Lu}\p{L}*)/gu],
    ] as const) {
      const tabs = [
        dict['tab.home'],
        dict['tab.train'],
        dict['tab.metrics'],
        dict['tab.nutrition'],
      ];
      const guide = docs.find((d) => d.id === 'app-guide')?.body ?? '';
      const headings = [...guide.matchAll(/^## (.+)$/gm)].map((m) => m[1]);
      expect(headings).toEqual(expect.arrayContaining(tabs));
      const named = docs.flatMap((d) => [...d.body.matchAll(inTab)].map((m) => ({ d, m })));
      expect(named.length).toBeGreaterThan(0);
      for (const { d, m } of named) expect(tabs, `${d.id}: ${m[0]}`).toContain(m[1]);
    }
  });

  // Sync is paused for maintenance (`features/sync/paused.ts`): the guides that explain it
  // say so, as the legal page does, and never read out ring colours that cannot show. The
  // icons guide is the app's own and follows the switch; the manual comes from metrifitness.com,
  // whose guides say "paused for now", so flipping the switch fails here until the web's
  // guides are rewritten and generated again.
  it('says sync is paused while it is, and never what it does when running', () => {
    // `\s+`, not a space: a soft break inside the MDX's wrapped prose reads as one.
    const paused =
      /paused\s+for\s+(?:maintenance|now)|Premium\s+sync\s+is\s+paused|en\s+pausa\s+por\s+(?:mantenimiento|ahora)|sincronización\s+Premium\s+está\s+en\s+pausa/;
    const colours = /\*\*green\*\*|Green is backed up|\*\*verde\*\*|Verde es respaldado/;
    for (const d of [...en, ...es].filter((g) =>
      ['app-conventions', 'app-faq', 'metri-app'].includes(g.id),
    )) {
      if (SYNC_PAUSED) {
        expect(d.body, d.id).toMatch(paused);
        expect(d.body, d.id).not.toMatch(colours);
      } else {
        expect(d.body, d.id).not.toMatch(paused);
      }
    }
  });

  // A `/nearby/<place>` link opens a Maps search; an unknown place opens nothing
  // (there is no web page to fall back to), and the two languages point to the
  // same places, as the web's guides do.
  it('links only to places near you that it knows, the same in both languages', () => {
    const places = (docs: typeof en) =>
      Object.fromEntries(
        docs.map((d) => [
          d.id,
          [...d.body.matchAll(/\]\((?:\/es)?\/nearby\/([^)\s]*)\)/g)].map((m) => m[1]),
        ]),
      );
    const [enPlaces, esPlaces] = [places(en), places(es)];
    for (const [id, list] of [...Object.entries(enPlaces), ...Object.entries(esPlaces)])
      for (const place of list) expect(isNearbyPlace(place), `${id} -> ${place}`).toBe(true);
    expect(esPlaces).toEqual(enPlaces);
    // Also proves the matcher still finds them. Every guide is the web's now, and its
    // places are the web's: the app's own `sporting-goods` is no guide's to link.
    expect(Object.values(enPlaces).flat()).toEqual(expect.arrayContaining(['gym', 'supplements']));
  });
});

describe('searchDocs', () => {
  it('ranks a title hit above a body hit and is accent-insensitive', () => {
    const [first] = searchDocs(es, 'maximo');
    expect(first.id).toBe('when-to-test-rm');
  });

  it('returns the same ranking from the folded cache as from a fresh array', () => {
    const fresh = searchDocs([...en], 'protein').map((d) => d.id);
    expect(searchDocs(en, 'protein').map((d) => d.id)).toEqual(fresh);
    expect(searchDocs(en, 'protein').map((d) => d.id)).toEqual(fresh);
  });
});

describe('glossary', () => {
  const terms = (docs: typeof en): string[] =>
    [...(docs.find((d) => d.id === 'glossary')?.body ?? '').matchAll(/^\| \*\*(.+?)\*\*/gm)].map(
      (m) => m[1],
    );

  it('lists its terms alphabetically in both languages', () => {
    for (const docs of [en, es]) {
      const folded = terms(docs).map(fold);
      expect(folded).toEqual([...folded].sort());
    }
  });

  // A term the web defines is the web's: the app adds only the ones it lacks.
  it('never defines a web term twice', () => {
    for (const [web, app] of [
      [enWebTerms, enAppTerms],
      [esWebTerms, esAppTerms],
    ] as const) {
      const webTerms = new Set(web.map((t) => fold(t.term)));
      for (const t of app) expect(webTerms.has(fold(t.term)), t.term).toBe(false);
    }
  });

  // The session's blue tag names "Unilateral"; the weight sheet's number is per hand.
  it('defines what a unilateral lift and a per-hand weight are', () => {
    expect(terms(en)).toEqual(expect.arrayContaining(['Unilateral', 'Per hand']));
    expect(terms(es)).toEqual(expect.arrayContaining(['Unilateral', 'Por mano']));
  });
});
