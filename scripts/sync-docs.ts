/**
 * Generates the app's knowledge base from metrifitness.com's guides, so the two read
 * the same guides under the same sections, titles, descriptions, tags and
 * headings (owner's call, 2026-12-01: one source, never two copies drifting).
 *
 *   bun scripts/sync-docs.ts                                  # ../metri-web/content/docs, beside this repo
 *   bun scripts/sync-docs.ts --source /path/to/metri-web/content/docs
 *   METRI_DOCS_SOURCE=/path/to/content/docs bun scripts/sync-docs.ts
 *
 * Writes `src/features/docs/content/{en,es}/<section>.ts`, one module per web
 * section, and formats them. Commit the output: CI has no web repo. Besides the
 * MDX it reads, from the same checkout, the glossary (`lib/glossary/data.ts`),
 * each guide's citations (`lib/docs/sources.ts`), the calculator routes
 * (`lib/i18n/routes.ts`) and the labels its components print (`lib/i18n`), so
 * a guide converted here says what it says on the web. `convert.ts` holds the
 * conversion and its table. What only the app carries lives in
 * `content/{en,es}/app-only.ts` and is never written here.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import prettier from 'prettier';

import { isCalcId } from '../src/features/calculators/types';
import { appOnly as enAppOnly } from '../src/features/docs/content/en/app-only';
import { appOnly as esAppOnly } from '../src/features/docs/content/es/app-only';
import { DOC_CATEGORIES, type DocCategory } from '../src/features/docs/types';

import {
  appBrand,
  exportName,
  mdxToMarkdown,
  parseFrontmatter,
  sourcesSection,
  templateLiteral,
  type ConvertContext,
  type Locale,
} from './sync-docs/convert';

const LOCALES: Locale[] = ['en', 'es'];

/** An `<AppCallout>`'s label in the app, which is the app itself. */
const APP_LABEL: Record<Locale, string> = { en: 'In the app', es: 'En la app' };

const flag = process.argv.indexOf('--source');
const given = flag > -1 ? process.argv[flag + 1] : process.env.METRI_DOCS_SOURCE;
if (flag > -1 && (!given || given.startsWith('--'))) {
  console.error('✖ --source needs a path: --source <metri-web>/content/docs');
  process.exit(1);
}
// The default sits beside this repo, wherever the script is run from.
const source = given ? resolve(given) : resolve(import.meta.dir, '../../metri-web/content/docs');
if (!existsSync(join(source, 'en'))) {
  console.error(`✖ no guides at ${source}/en — pass --source <metri-web>/content/docs`);
  process.exit(1);
}
const webRoot = resolve(source, '../..');
const OUT = resolve(import.meta.dir, '../src/features/docs/content');

type Dictionary = Record<string, string>;
type Citation = { text: string; url?: string };
type WebTerm = { term: Record<Locale, string>; def: Record<Locale, string> };

const web = {
  routes: (await import(join(webRoot, 'lib/i18n/routes.ts'))) as {
    CALC_IDS: readonly string[];
    ROUTES: Record<string, Record<Locale, string>>;
  },
  dict: {
    en: ((await import(join(webRoot, 'lib/i18n/en.ts'))) as { en: Dictionary }).en,
    es: ((await import(join(webRoot, 'lib/i18n/es.ts'))) as { es: Dictionary }).es,
  },
  sources: (
    (await import(join(webRoot, 'lib/docs/sources.ts'))) as {
      DOC_SOURCES: Record<string, Citation[]>;
    }
  ).DOC_SOURCES,
  glossary: ((await import(join(webRoot, 'lib/glossary/data.ts'))) as { GLOSSARY: WebTerm[] })
    .GLOSSARY,
};

// Every web calculator the app also has, by both of its paths.
const calcPaths = new Map<string, string>();
for (const id of web.routes.CALC_IDS) {
  if (!isCalcId(id)) continue;
  for (const locale of LOCALES) calcPaths.set(web.routes.ROUTES[id][locale], id);
}

const label = (locale: Locale, key: string): string => {
  const value = web.dict[locale][key];
  if (typeof value !== 'string') throw new Error(`metrifitness.com has no "${key}" in ${locale}`);
  return value;
};

const contextFor = (locale: Locale): ConvertContext => ({
  callout: {
    tip: label(locale, 'docs.callout.tip'),
    info: label(locale, 'docs.callout.info'),
    warning: label(locale, 'docs.callout.warning'),
  },
  appLabel: APP_LABEL[locale],
  appFeature: (feature) => label(locale, `app.feature.${feature}`),
  nearby: {
    title: label(locale, 'nearby.title'),
    note: label(locale, 'nearby.note'),
    label: (place) => label(locale, `nearby.${place}`),
  },
  calcForPath: (path) => calcPaths.get(path),
});

type Doc = {
  id: string;
  category: DocCategory;
  order: number;
  title: string;
  description: string;
  tags: string[];
  body: string;
};

const isCategory = (value: string): value is DocCategory =>
  (DOC_CATEGORIES as readonly string[]).includes(value);

const readGuides = (locale: Locale): Doc[] => {
  const ctx = contextFor(locale);
  const sourcesTitle = label(locale, 'docs.sourcesTitle');
  return readdirSync(join(source, locale))
    .filter((f) => f.endsWith('.mdx'))
    .sort()
    .map((f) => {
      const file = `${locale}/${f}`;
      const id = f.replace(/\.mdx$/, '');
      const { meta, content } = parseFrontmatter(
        readFileSync(join(source, locale, f), 'utf8'),
        file,
      );
      if (!isCategory(meta.category))
        throw new Error(`${file}: section "${meta.category}" is not in the app's DOC_CATEGORIES`);
      const body = [
        mdxToMarkdown(content, ctx, file),
        sourcesSection(sourcesTitle, web.sources[id] ?? []),
      ]
        .filter(Boolean)
        .join('\n\n');
      return {
        id,
        category: meta.category,
        order: meta.order,
        title: appBrand(meta.title),
        description: appBrand(meta.description),
        tags: meta.tags,
        body,
      };
    });
};

const docLiteral = (d: Omit<Doc, 'body'>, body: string | null): string =>
  [
    '{',
    `id: ${JSON.stringify(d.id)},`,
    `category: ${JSON.stringify(d.category)},`,
    `order: ${d.order},`,
    `title: ${JSON.stringify(d.title)},`,
    `description: ${JSON.stringify(d.description)},`,
    `tags: ${JSON.stringify(d.tags)},`,
    body === null ? '' : `body: ${templateLiteral(body)},`,
    '}',
  ].join('\n');

const header = (locale: Locale, category: DocCategory): string =>
  [
    '/**',
    ` * GENERATED by \`bun scripts/sync-docs.ts\` from metrifitness.com's content/docs/${locale}`,
    ` * (section "${category}"). Edit the guide there and run the script again: an`,
    ' * edit made here is lost on the next run. @see docs/guides.md "The knowledge base"',
    ' */',
  ].join('\n');

const glossaryModule = (locale: Locale, meta: Doc): string => {
  const terms = web.glossary.map((entry) => ({
    term: appBrand(entry.term[locale]),
    meaning: appBrand(entry.def[locale]),
  }));
  return [
    header(locale, 'glossary'),
    "import type { DocSection, GlossaryTerm } from '../../types';",
    '',
    "/** The glossary's page; its body is the table `glossaryDoc` builds from the terms. */",
    `export const glossaryMeta: Omit<DocSection, 'body'> = ${docLiteral(meta, null)};`,
    '',
    "/** metrifitness.com's terms (`lib/glossary/data.ts`), in the web's order. */",
    `export const glossaryTerms: GlossaryTerm[] = ${JSON.stringify(terms, null, 2)};`,
    '',
  ].join('\n');
};

const sectionModule = (locale: Locale, category: DocCategory, docs: Doc[]): string =>
  [
    header(locale, category),
    "import type { DocSection } from '../../types';",
    '',
    `export const ${exportName(category)}: DocSection[] = [`,
    ...docs.map((d) => `${docLiteral(d, d.body)},`),
    '];',
    '',
  ].join('\n');

const byLocale = Object.fromEntries(LOCALES.map((l) => [l, readGuides(l)])) as Record<
  Locale,
  Doc[]
>;

// Both languages must carry the same guides in the same places, or the app's
// parity test fails later with less to go on.
const shape = (docs: Doc[]) =>
  docs
    .map((d) => `${d.id}:${d.category}:${d.order}`)
    .sort()
    .join('\n');
if (shape(byLocale.en) !== shape(byLocale.es)) {
  console.error('✖ metrifitness.com EN and ES differ in guides, sections or order:');
  const es = new Set(shape(byLocale.es).split('\n'));
  for (const line of shape(byLocale.en).split('\n')) if (!es.has(line)) console.error(`  ${line}`);
  process.exit(1);
}

// A web guide under an id the app writes by hand would ship twice: one of the
// two copies has to go (the app-only one, once the web carries it) first.
const handWritten = new Set([...enAppOnly, ...esAppOnly].map((d) => d.id));
const taken = byLocale.en.filter((d) => handWritten.has(d.id)).map((d) => d.id);
if (taken.length) {
  console.error(
    `✖ metrifitness.com now carries guides app-only.ts also writes: ${taken.join(', ')}`,
  );
  console.error('  Drop them from content/{en,es}/app-only.ts, then run this again.');
  process.exit(1);
}

const prettierConfig = (await prettier.resolveConfig(join(OUT, 'en.ts'))) ?? {};
const write = async (file: string, text: string) => {
  writeFileSync(file, await prettier.format(text, { ...prettierConfig, filepath: file }));
};

for (const locale of LOCALES) {
  for (const category of DOC_CATEGORIES) {
    const docs = byLocale[locale]
      .filter((d) => d.category === category)
      .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
    const file = join(OUT, locale, `${category}.ts`);
    if (category === 'glossary') {
      if (docs.length !== 1) throw new Error(`expected one glossary guide in ${locale}`);
      await write(file, glossaryModule(locale, docs[0]));
    } else {
      await write(file, sectionModule(locale, category, docs));
    }
  }
  console.log(
    `✔ ${locale}: ${byLocale[locale].length} guides → src/features/docs/content/${locale}/`,
  );
}
