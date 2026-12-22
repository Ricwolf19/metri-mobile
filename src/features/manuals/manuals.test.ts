import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { en } from '@/i18n/en';
import { es } from '@/i18n/es';
import { en as enDocs } from '@/features/docs/content/en';
import { localSection, parseDocLink } from '@/features/docs/doc-link';
import { es as esDocs } from '@/features/docs/content/es';
import { BODY_MANUALS } from '@/features/body/manuals';
import { HIGHLIGHTS_MANUALS } from '@/features/highlights/manuals';
import { HOME_MANUALS } from '@/features/home/manuals';
import { METRICS_JUMPS } from '@/features/metrics/jumps';
import { METRICS_MANUALS } from '@/features/metrics/manuals';
import { NUTRITION_JUMPS } from '@/features/nutrition/jumps';
import { NUTRITION_MANUALS } from '@/features/nutrition/manuals';
import { PHOTOS_MANUALS } from '@/features/photos/manuals';
import { trainingJumps } from '@/features/training/jumps';
import { TRAINING_MANUALS } from '@/features/training/manuals';

import type { Manual, ManualLine } from './types';

const lineKeys = (line: ManualLine) => (typeof line === 'string' ? [line] : [line.term, line.text]);

const MANUALS: Record<string, Record<string, Manual>> = {
  body: BODY_MANUALS,
  highlights: HIGHLIGHTS_MANUALS,
  home: HOME_MANUALS,
  metrics: METRICS_MANUALS,
  nutrition: NUTRITION_MANUALS,
  photos: PHOTOS_MANUALS,
  training: TRAINING_MANUALS,
};

const all = Object.entries(MANUALS).flatMap(([feature, manuals]) =>
  Object.entries(manuals).map(([id, manual]) => ({ id: `${feature}.${id}`, manual })),
);

const keysOf = (m: Manual) => [
  m.title,
  m.what,
  ...(m.how ? [m.how] : []),
  ...m.read.flatMap(lineKeys),
  m.act,
];

/** Every `.ts`/`.tsx` under `src/`, tests left out. */
const SRC = fileURLToPath(new URL('../../', import.meta.url));
const sources = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });

describe('section manuals', () => {
  // A key missing from one dictionary would show its raw id in the sheet.
  it('have every line in English and in Spanish', () => {
    for (const { id, manual } of all) {
      for (const key of keysOf(manual)) {
        expect(en[key]?.trim(), `${id} -> ${key} (en)`).toBeTruthy();
        expect(es[key]?.trim(), `${id} -> ${key} (es)`).toBeTruthy();
      }
    }
  });

  // Short bullets on a phone: a manual is read in a half sheet.
  it('keep the reading to a few short bullets', () => {
    for (const { id, manual } of all) {
      expect(manual.read.length, id).toBeGreaterThanOrEqual(2);
      expect(manual.read.length, id).toBeLessThanOrEqual(4);
      for (const line of manual.read) {
        const text = lineKeys(line)
          .map((key) => en[key])
          .join(' ');
        expect(text.length, `${id} -> ${lineKeys(line).join(' + ')}`).toBeLessThan(220);
      }
    }
  });

  it('link guides that exist in both languages', () => {
    const [enIds, esIds] = [new Set(enDocs.map((d) => d.id)), new Set(esDocs.map((d) => d.id))];
    for (const { id, manual } of all) {
      if (!manual.docId) continue;
      const doc = parseDocLink(manual.docId).id;
      expect(enIds.has(doc), `${id} -> /docs/${manual.docId}`).toBe(true);
      expect(esIds.has(doc), `${id} -> /docs/${manual.docId} (es)`).toBe(true);
    }
  });

  // A "Read the guide" opens the guide at the manual's section, in either language.
  it('open the guide at a section it has, in both languages', () => {
    for (const { id, manual } of all) {
      const link = manual.docId && parseDocLink(manual.docId);
      if (!link || !link.section) continue;
      expect(localSection('en', link.id, link.section), `${id} -> ${manual.docId}`).toBe(
        link.section,
      );
      expect(
        localSection('es', link.id, link.section),
        `${id} -> ${manual.docId} (es)`,
      ).toBeTruthy();
    }
  });

  // The session, the logger, the check-in, photos, Home and the highlights read too (2026-12-21).
  it('point every manual at a guide', () => {
    for (const { id, manual } of all) expect(manual.docId, id).toBeTruthy();
  });
});

describe("the tabs' jump rows", () => {
  const rows = {
    metrics: METRICS_JUMPS,
    nutrition: NUTRITION_JUMPS,
    training: trainingJumps({ program: true, resume: false }),
  };
  // Every place a jump lands: each section, then the subsections its sheet lists.
  const stops = Object.entries(rows).map(
    ([tab, items]) => [tab, items.flatMap((i) => [i, ...(i.subsections ?? [])])] as const,
  );

  it('name each stop in both languages, once per tab', () => {
    for (const [tab, items] of stops) {
      expect(new Set(items.map((i) => i.id)).size, tab).toBe(items.length);
      for (const { label } of items) {
        expect(en[label]?.trim(), `${tab} -> ${label}`).toBeTruthy();
        expect(es[label]?.trim(), `${tab} -> ${label} (es)`).toBeTruthy();
      }
    }
  });

  // A chip whose heading carries no anchor would scroll nowhere.
  it('stop at headings that carry their anchor', () => {
    const code = sources(SRC)
      .map((f) => readFileSync(f, 'utf8'))
      .join('\n');
    for (const [tab, items] of stops) {
      for (const { id } of items)
        expect(code, `${tab} -> anchor="${id}"`).toContain(`anchor="${id}"`);
    }
  });

  // The catalogue is a screen of its own (owner's request, 2026-12-21): the tab is the daily work.
  it('list only the Train sections on the page, in its order', () => {
    const ids = (shown: Parameters<typeof trainingJumps>[0]) =>
      trainingJumps(shown).map((i) => i.id);
    expect(ids({ program: true, resume: true })).toEqual([
      'program',
      'free',
      'programs',
      'warmups',
      'injuries',
      'trainingData',
    ]);
    // Nothing running: the program to continue, then the programs before the free session.
    expect(ids({ program: false, resume: true })).toEqual([
      'program',
      'programs',
      'free',
      'warmups',
      'injuries',
      'trainingData',
    ]);
    expect(trainingJumps({ program: false, resume: true })[0].label).toBe('resume.title');
    expect(ids({ program: false, resume: false })).toEqual([
      'programs',
      'free',
      'warmups',
      'injuries',
      'trainingData',
    ]);
  });
});
