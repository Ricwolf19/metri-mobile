import { describe, expect, it } from 'vitest';

import { docOutline, docSections, findHeading, headingSlug } from './doc-sections';
import { en } from './content/en';
import { es } from './content/es';

describe('docSections', () => {
  it('keeps a live example inside the ## piece it follows', () => {
    const body = '## Log a set\n\nType it.\n\n```metri-demo\nset-row\n```\n\n## Rest\n\nWait.';
    const pieces = docSections(body);
    expect(pieces).toHaveLength(2);
    expect(pieces[0]).toContain('```metri-demo\nset-row\n```');
  });

  it('cuts before every second-level heading and loses nothing', () => {
    const body = 'Intro line.\n\n## One\nText\n\n### Sub\nMore\n## Two\nEnd';
    const parts = docSections(body);
    expect(parts).toEqual(['Intro line.\n', '## One\nText\n\n### Sub\nMore', '## Two\nEnd']);
    expect(parts.join('\n')).toBe(body);
  });

  it('keeps a body without headings whole', () => {
    expect(docSections('Just a paragraph.')).toEqual(['Just a paragraph.']);
  });

  it('never cuts inside a code fence', () => {
    const body = 'Intro\n\n```\n## not a heading\n```\n\n## Real\nText';
    expect(docSections(body)).toEqual(['Intro\n\n```\n## not a heading\n```\n', '## Real\nText']);
  });

  // A body may open on a table (the glossary); a later piece never does.
  it('never cuts inside a table of a shipped doc', () => {
    for (const doc of [...en, ...es]) {
      for (const part of docSections(doc.body).slice(1)) {
        expect(part.trimStart().startsWith('|'), doc.id).toBe(false);
      }
    }
  });
});

describe('docOutline', () => {
  it('lists each section with a slug and the piece it opens', () => {
    const body = 'Intro\n\n## What **RIR** is\nA\n## [Sources](/x)\nB\n## What RIR is\nC';
    expect(docOutline(body)).toEqual([
      { title: 'What RIR is', slug: 'what-rir-is', index: 1 },
      { title: 'Sources', slug: 'sources', index: 2 },
      { title: 'What RIR is', slug: 'what-rir-is-1', index: 3 },
    ]);
  });

  it('folds accents and punctuation out of a slug', () => {
    expect(headingSlug('¿Qué es el TDEE?')).toBe('que-es-el-tdee');
  });

  // metrifitness.com writes a guide's anchors with github-slugger, which keeps accents and
  // drops punctuation: a `#` link from a web guide must still land on its section.
  it("finds a section by the app's slug or the web's", () => {
    const outline = docOutline('## ¿Qué es el TDEE?\nA\n## Sets × reps\nB\n## Sets × reps\nC');
    expect(findHeading(outline, 'que-es-el-tdee')?.index).toBe(0);
    expect(findHeading(outline, 'qué-es-el-tdee')?.index).toBe(0);
    expect(findHeading(outline, 'qu%C3%A9-es-el-tdee')?.index).toBe(0);
    expect(findHeading(outline, 'sets--reps')?.index).toBe(1);
    expect(findHeading(outline, 'sets--reps-1')?.index).toBe(2);
    expect(findHeading(outline, 'nowhere')).toBeUndefined();
    expect(findHeading(outline, '%')).toBeUndefined();
  });

  // The topic browser and "On this page" jump by slug; two alike in one guide
  // would land on the first.
  it('gives every section of a shipped guide its own slug', () => {
    for (const doc of [...en, ...es]) {
      const slugs = docOutline(doc.body).map((h) => h.slug);
      expect(new Set(slugs).size, doc.id).toBe(slugs.length);
    }
  });
});
