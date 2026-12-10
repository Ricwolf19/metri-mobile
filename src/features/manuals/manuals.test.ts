import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { en } from '@/i18n/en';
import { es } from '@/i18n/es';
import { en as enDocs } from '@/features/docs/content/en';
import { es as esDocs } from '@/features/docs/content/es';
import { METRICS_JUMPS } from '@/features/metrics/jumps';
import { METRICS_MANUALS } from '@/features/metrics/manuals';
import { NUTRITION_JUMPS } from '@/features/nutrition/jumps';
import { NUTRITION_MANUALS } from '@/features/nutrition/manuals';
import { trainingJumps } from '@/features/training/jumps';
import { TRAINING_MANUALS } from '@/features/training/manuals';

import type { Manual } from './types';

const MANUALS: Record<string, Record<string, Manual>> = {
  metrics: METRICS_MANUALS,
  nutrition: NUTRITION_MANUALS,
  training: TRAINING_MANUALS,
};

const all = Object.entries(MANUALS).flatMap(([feature, manuals]) =>
  Object.entries(manuals).map(([id, manual]) => ({ id: `${feature}.${id}`, manual })),
);

const keysOf = (m: Manual) => [m.title, m.what, ...(m.how ? [m.how] : []), ...m.read, m.act];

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
      for (const key of manual.read) expect(en[key].length, `${id} -> ${key}`).toBeLessThan(220);
    }
  });

  it('link guides that exist in both languages', () => {
    const [enIds, esIds] = [new Set(enDocs.map((d) => d.id)), new Set(esDocs.map((d) => d.id))];
    for (const { id, manual } of all) {
      if (!manual.docId) continue;
      expect(enIds.has(manual.docId), `${id} -> /docs/${manual.docId}`).toBe(true);
      expect(esIds.has(manual.docId), `${id} -> /docs/${manual.docId} (es)`).toBe(true);
    }
  });
});

describe("the tabs' jump rows", () => {
  const rows = {
    metrics: METRICS_JUMPS,
    nutrition: NUTRITION_JUMPS,
    training: trainingJumps({ program: true, recommended: true, atHome: true }),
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

  it('list only the Train sections on the page', () => {
    const ids = trainingJumps({ program: false, recommended: true, atHome: false }).map(
      (i) => i.id,
    );
    expect(ids).toEqual(['recommended', 'yourPrograms', 'warmups', 'injuries', 'trainingData']);
  });
});
