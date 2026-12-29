import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

/**
 * The docs point at code and at each other instead of restating either, so a pointer that leads
 * nowhere is the way they rot: nine comments once cited sections that no longer existed. This holds
 * every link, every repo path in backticks and every section cited in quotes, in the docs and in the
 * code's comments, and the layout the root guide describes (AGENTS.md "Where a fact lives").
 * metri-web has the same test. A path introduced as the web's ("the web's `lib/x.ts`", "metri-web's")
 * is in that repo and is left alone.
 */
const ROOT = fileURLToPath(new URL('../..', import.meta.url));

const tracked = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], {
  cwd: ROOT,
  encoding: 'utf8',
  maxBuffer: 1e8,
})
  .split('\n')
  .filter((file) => file && existsSync(join(ROOT, file)));

const read = (file: string) => readFileSync(join(ROOT, file), 'utf8');

/** Generated, or another project's words. */
const FOREIGN = /CHANGELOG\.md$|ATTRIBUTION\.md$/;
const DOCS = tracked.filter((file) => file.endsWith('.md') && !FOREIGN.test(file));
const RECORDS = DOCS.filter((file) => file.startsWith('docs/adr/'));
const AREAS = DOCS.filter((file) => /^docs\/[\w-]+\.md$/.test(file));
const TOPICS = DOCS.filter((file) => /^docs\/(?!adr\/|agents\/)[\w-]+\/[\w-]+\.md$/.test(file));
/** The guides are lifter-facing content with links of their own (`docs.test.ts` holds those). */
const CODE = tracked.filter(
  (file) => /\.(ts|tsx|js|cjs|mts|sh|yml)$/.test(file) && !file.includes('features/docs/content/'),
);

const flat = (text: string) => text.replace(/\s+/g, ' ');
const withoutFences = (text: string) => text.replace(/^```[\s\S]*?^```/gm, '');
/** A comment's text as one line, so a pointer that wraps still reads whole. */
const comments = (text: string) => flat(text.replace(/\n\s*(?:\*(?!\/)|\/\/|#)\s?/g, ' '));

const WEB = String.raw`(\b(?:web|metri-web|web repo|metrifitness\.com|there)(?:'s|’s)? \(?)?`;

const brokenLinks = (file: string) =>
  [...withoutFences(read(file)).matchAll(/(?:\]\(|(?:src|href)=")([^)\s"]+)/g)]
    .map((m) => m[1]!)
    .filter((target) => !/^(?:[a-z]+:|#)/.test(target))
    .filter((target) => !existsSync(join(ROOT, dirname(file), target.split('#')[0]!)));

const REPO_PATH = new RegExp(
  WEB + '`((?:\\.github|assets|docs|patches|plugins|scripts|src)/[^`\\s]*)`',
  'g',
);

const missingPaths = (file: string) =>
  [...flat(withoutFences(read(file))).matchAll(REPO_PATH)]
    .filter((m) => !m[1] && !/[*{<…]/.test(m[2]!))
    .map((m) => m[2]!)
    .filter((path) => !existsSync(join(ROOT, path)));

/** `docs/ui.md "Motion"`, `docs/sync.md`, "The pause", `docs/ui.md` ("Forms"): the words must be there. */
const CITED = new RegExp(
  WEB + '`?\\b((?:docs/(?:[\\w-]+/)?[\\w-]+|AGENTS|GLOSSARY)\\.md)`?(?:,? \\(?"([^"]{3,80})")?',
  'g',
);

const brokenCitations = (text: string) =>
  [...text.matchAll(CITED)]
    .filter((m) => !m[1])
    .filter(([, , doc, words]) => {
      if (!existsSync(join(ROOT, doc!))) return true;
      const cited = words?.replace(/[.,]$/, '').toLowerCase();
      return cited !== undefined && !flat(read(doc!)).toLowerCase().includes(cited);
    })
    .map((m) => m[0].trim());

describe('the agent docs', () => {
  it.each(DOCS)('%s points only at what exists', (file) => {
    expect({
      links: brokenLinks(file),
      paths: missingPaths(file),
      sections: brokenCitations(flat(withoutFences(read(file)))),
    }).toEqual({ links: [], paths: [], sections: [] });
  });

  it('are where the code’s comments say, down to the section', () => {
    const broken = CODE.filter((file) => basename(file) !== 'agent-docs.test.ts').flatMap((file) =>
      brokenCitations(comments(read(file))).map((pointer) => `${file}: ${pointer}`),
    );
    expect(broken).toEqual([]);
  });

  it('load in Claude Code from the root', () => {
    expect(read('CLAUDE.md').trim()).toBe('@AGENTS.md');
  });

  it('live in docs/, never beside the code', () => {
    expect(DOCS.filter((file) => /\/(AGENTS|CLAUDE)\.md$/.test(file))).toEqual([]);
  });

  it('are all reachable: an area from the root, a topic from its area', () => {
    const root = read('AGENTS.md');
    const lost = [
      ...[...AREAS, 'GLOSSARY.md'].filter((file) => !root.includes(`](${file})`)),
      ...TOPICS.filter((file) => {
        const area = `${dirname(file)}.md`;
        return !existsSync(join(ROOT, area)) || !read(area).includes(file);
      }),
    ];
    expect(lost).toEqual([]);
  });

  it('cite every decision record, each with its own number', () => {
    const rules = flat(['AGENTS.md', ...AREAS, ...TOPICS].map(read).join(' '));
    const numbers = RECORDS.map((file) => basename(file).slice(0, 4));
    expect(numbers.every((n) => /^\d{4}$/.test(n))).toBe(true);
    expect(new Set(numbers).size).toBe(numbers.length);
    expect(numbers.filter((n) => !rules.includes(`ADR ${n}`))).toEqual([]);
  });
});
