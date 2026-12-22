import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it, vi } from 'vitest';

import { en } from './content/en';
import { es } from './content/es';
import { localSection, parseDocLink } from './doc-link';
import { docOutline } from './doc-sections';

// The calculator registry names its glyphs beside the doc ids; the glyphs draw
// on React Native, which this runner does not load.
vi.mock('@/components/icons', () => ({
  ActivityIcon: null,
  AppleIcon: null,
  BookIcon: null,
  CalculatorIcon: null,
  CameraIcon: null,
  DropletIcon: null,
  DumbbellIcon: null,
  EggIcon: null,
  FlameIcon: null,
  HeartIcon: null,
  PercentIcon: null,
  RulerIcon: null,
  ScaleIcon: null,
  SwapIcon: null,
  TapeIcon: null,
  TrendingDownIcon: null,
  TrophyIcon: null,
  ZapIcon: null,
}));

const { CALC_DOC } = await import('@/features/calculators/registry');
const { PHASE_GUIDES } = await import('@/features/home/guides');
const { PHASE_STEPS, stepGuides } = await import('@/features/body/phase-steps');

/** Every guide the phase setup can suggest, step by step, in every context it reads. */
const phaseStepLinks = () =>
  PHASE_STEPS.flatMap((step) =>
    (['cut', 'maintain', 'recomp', 'bulk'] as const).flatMap((phase) =>
      [true, false].flatMap((hasBodyFat) =>
        [true, false].flatMap((hasTdee) =>
          stepGuides(step, { phase, hasBodyFat, hasTdee }).map((id) => ({
            at: `stepGuides(${step}, ${phase})`,
            id,
          })),
        ),
      ),
    ),
  );

/** `src/`, from this file. */
const SRC = fileURLToPath(new URL('../../', import.meta.url));
/** The knowledge base's own links are `docs.test.ts`'s. */
const CONTENT = join(SRC, 'features', 'docs', 'content');

const appFiles = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return path === CONTENT ? [] : appFiles(path);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });

/** Every shape app code writes a doc link in, the id captured as `id`. */
const LINK_SHAPES = [
  // router.push({ pathname: '/docs/[id]', params: { id: 'app-faq' } })
  /pathname:\s*'\/docs\/\[id\]',\s*params:\s*\{\s*id:\s*'(?<id>[^']+)'/g,
  // router.push('/docs/reading-your-numbers'), href="/docs/…" (never the route's own `[id]`)
  /(?<q>['"])\/docs\/(?!\[id\])(?<id>[^'"/\s]+)\k<q>/g,
  // A markdown link in copy outside the knowledge base: [the guide](/docs/…)
  /\]\((?:\/es)?\/docs\/(?<id>[^)\s]+)\)/g,
  // <TopBar docId="…" />, { docId: '…' }
  /docId(?:=\{?|:\s*)['"](?<id>[^'"]+)['"]/g,
];

/** Each hard-coded link, as `file -> id`. */
const hardCodedLinks = (): { at: string; id: string }[] =>
  appFiles(SRC).flatMap((file) => {
    const text = readFileSync(file, 'utf8');
    return LINK_SHAPES.flatMap((shape) =>
      [...text.matchAll(shape)].map((m) => ({ at: relative(SRC, file), id: m.groups?.id ?? '' })),
    );
  });

const ids = (docs: typeof en) => new Set(docs.map((d) => d.id));

const outlineLength = (docs: typeof en, id: string) =>
  docOutline(docs.find((d) => d.id === id)?.body ?? '').length;

describe('doc links in app code', () => {
  // A screen's "Read the guide" to a doc that is not there opens an empty page.
  it('open docs that exist, in both languages', () => {
    const [enIds, esIds] = [ids(en), ids(es)];
    const links = [
      ...hardCodedLinks(),
      // A calculator's guide (its top bar's book and the "Read the guide" link).
      ...Object.values(CALC_DOC).map((id) => ({ at: 'CALC_DOC', id })),
      // The guides Home's carousel suggests for each phase.
      ...Object.entries(PHASE_GUIDES).flatMap(([phase, ids]) =>
        ids.map((id) => ({ at: `PHASE_GUIDES.${phase}`, id })),
      ),
      // The guides each step of starting a phase suggests.
      ...phaseStepLinks(),
    ];
    for (const { at, id: link } of links) {
      // `'<id>#<section>'` (`DocLink`): the guide, then a section it has in both languages.
      const { id, section } = parseDocLink(link);
      expect(enIds.has(id), `${at} -> /docs/${link}`).toBe(true);
      expect(esIds.has(id), `${at} -> /docs/${link} (es)`).toBe(true);
      if (!section) continue;
      expect(localSection('en', id, section), `${at} -> /docs/${link}`).toBe(section);
      expect(localSection('es', id, section), `${at} -> /docs/${link} (es)`).toBeTruthy();
      // Spanish is found by the English heading's PLACE: both outlines must list as many.
      expect(outlineLength(es, id), `${at} -> /docs/${link} (es outline)`).toBe(
        outlineLength(en, id),
      );
    }
  });

  // Proves the shapes above still find the links: a refactor that moved them
  // out of every pattern would leave the guard above checking nothing.
  it('finds the links the screens hard-code', () => {
    expect(hardCodedLinks().map((l) => l.id)).toEqual(
      expect.arrayContaining([
        'app-faq',
        'records-and-suggestions',
        'training-at-home',
        'when-to-test-rm',
        'reading-your-numbers',
        // An empty state's "How it works" and a manual's guide, at their sections.
        'how-training-programs#finding-a-program',
        'how-the-session#logging-a-set',
      ]),
    );
    expect(Object.keys(CALC_DOC).length).toBeGreaterThan(0);
  });
});
