import { describe, expect, it } from 'vitest';

import { getLegal } from '@/features/legal/content';

import { en } from './content/en';
import { es } from './content/es';
import { markdownBlocks, parseCell, smartQuotes } from './markdown-blocks';

const TABLE = [
  'Pick the phase that fits.',
  '',
  '| Mode | What you get |',
  '| --- | :---: |',
  '| **Local** | Every feature, on [this phone](/docs/welcome) |',
  '| Premium | Sync |',
  '',
  'After the table.',
].join('\n');

describe('markdownBlocks', () => {
  it('hands a body without a table back as one prose block', () => {
    const body = '## Title\n\nA paragraph\nwrapped at 80 columns.\n\n- one\n- two';
    expect(markdownBlocks(body)).toEqual([{ kind: 'prose', markdown: body }]);
  });

  it('pulls a table out between the prose around it', () => {
    expect(markdownBlocks(TABLE)).toEqual([
      { kind: 'prose', markdown: 'Pick the phase that fits.\n' },
      {
        kind: 'table',
        headers: ['Mode', 'What you get'],
        rows: [
          [
            { text: 'Local', href: null },
            { text: 'Every feature, on this phone', href: '/docs/welcome' },
          ],
          [
            { text: 'Premium', href: null },
            { text: 'Sync', href: null },
          ],
        ],
      },
      { kind: 'prose', markdown: '\nAfter the table.' },
    ]);
  });

  it('fits every row to the header: missing cells are empty, extra ones dropped', () => {
    const [table] = markdownBlocks('| a | b |\n| - | - |\n| 1 |\n| 1 | 2 | 3 |');
    expect(table).toEqual({
      kind: 'table',
      headers: ['a', 'b'],
      rows: [
        [
          { text: '1', href: null },
          { text: '', href: null },
        ],
        [
          { text: '1', href: null },
          { text: '2', href: null },
        ],
      ],
    });
  });

  it('ends a table at a blank line or a line without a pipe', () => {
    const blocks = markdownBlocks('| a |\n| - |\n| 1 |\nNot a row.');
    expect(blocks.map((b) => b.kind)).toEqual(['table', 'prose']);
  });

  it('leaves a table inside a code fence, and the fence itself, verbatim', () => {
    const body = '```\n| a | b |\n| - | - |\n"quoted"\n```\n\nAfter "it".';
    expect(markdownBlocks(body)).toEqual([
      { kind: 'prose', markdown: '```\n| a | b |\n| - | - |\n"quoted"\n```\n\nAfter “it”.' },
    ]);
  });

  it('takes nothing that is not a table: a mismatched delimiter, a rule under a pipe', () => {
    expect(markdownBlocks('| a | b |\n| - |\n| 1 | 2 |').map((b) => b.kind)).toEqual(['prose']);
    expect(markdownBlocks('a | b\n---').map((b) => b.kind)).toEqual(['prose']);
  });

  it('leaves a link reference definition straight, or its title would not parse', () => {
    const body = 'See [the guide][g].\n\n[g]: /docs/x "The guide"';
    expect(markdownBlocks(body)).toEqual([{ kind: 'prose', markdown: body }]);
  });

  it('reads an escaped pipe as a character of its cell', () => {
    const [table] = markdownBlocks('| a |\n| - |\n| x \\| y |');
    expect(table).toMatchObject({ rows: [[{ text: 'x | y' }]] });
  });
});

describe('a live example fence', () => {
  it('is lifted as a demo block with its id and params, between the prose around it', () => {
    const body = 'Log a set.\n\n```metri-demo\nset-row\nunit=lb\nbad\n```\n\nThen rest.';
    expect(markdownBlocks(body)).toEqual([
      { kind: 'prose', markdown: 'Log a set.\n' },
      { kind: 'demo', id: 'set-row', params: { unit: 'lb' } },
      { kind: 'prose', markdown: '\nThen rest.' },
    ]);
  });

  // An id this build does not know is still a demo block: DocDemo draws nothing, never the fence.
  it('keeps an unknown id as a demo block, and a fence never closed ends the body', () => {
    expect(markdownBlocks('```metri-demo\nnext-year\n')).toEqual([
      { kind: 'demo', id: 'next-year', params: {} },
    ]);
  });

  // CommonMark's closing rule: a run with an info string after it closes nothing.
  it('closes a demo only on a bare fence, as any other fence', () => {
    expect(markdownBlocks('```metri-demo\nrest\n```ts\n```\n\nAfter.')).toEqual([
      { kind: 'demo', id: 'rest', params: {} },
      { kind: 'prose', markdown: '\nAfter.' },
    ]);
  });

  it('leaves any other fence, and a demo fence inside one, as prose', () => {
    const body = '````md\n```metri-demo\nrest\n```\n````';
    expect(markdownBlocks(body)).toEqual([{ kind: 'prose', markdown: body }]);
    expect(markdownBlocks('```ts\nrest\n```')).toEqual([
      { kind: 'prose', markdown: '```ts\nrest\n```' },
    ]);
  });
});

describe('parseCell', () => {
  it('reads a linked food as its name and its card', () => {
    expect(parseCell('[Rice, white (cooked)](/food/rice-white-cooked)')).toEqual({
      text: 'Rice, white (cooked)',
      href: '/food/rice-white-cooked',
    });
  });

  it('drops the marks and keeps the words', () => {
    expect(parseCell('**Bold**, *em*, _under_, `code`, ~~gone~~ and snake_case_word \\*')).toEqual({
      text: 'Bold, em, under, code, gone and snake_case_word *',
      href: null,
    });
  });

  it('keeps a lone tilde: "~10%" is an approximation, not a strikethrough', () => {
    expect(parseCell('Cut calories by ~10%').text).toBe('Cut calories by ~10%');
  });
});

describe('smartQuotes', () => {
  it('curls quotes and apostrophes as the old typographer did', () => {
    expect(smartQuotes('It turns into "Rest over".')).toBe('It turns into “Rest over”.');
    expect(smartQuotes("you'll keep set 1's weight")).toBe('you’ll keep set 1’s weight');
    expect(smartQuotes('**"Same weight"** cue')).toBe('**“Same weight”** cue');
    expect(smartQuotes('Read more after "…"')).toBe('Read more after “…”');
  });

  it('never touches code, a link destination or a tag', () => {
    const line = 'Run `say "hi"` or [the "guide"](/docs/x "Title") <a href="y">';
    expect(smartQuotes(line)).toBe('Run `say "hi"` or [the “guide”](/docs/x "Title") <a href="y">');
  });
});

describe('every shipped body', () => {
  const bodies = [
    ...en.map((d) => [d.id, d.body] as const),
    ...es.map((d) => [d.id, d.body] as const),
    ['legal-en', getLegal('en')] as const,
    ['legal-es', getLegal('es')] as const,
  ];

  it('hands no table to the native renderer, which would print its pipes', () => {
    for (const [id, body] of bodies) {
      for (const block of markdownBlocks(body)) {
        if (block.kind !== 'prose') continue;
        const outsideFences = block.markdown.replace(/```[\s\S]*?```/g, '');
        expect(outsideFences, id).not.toMatch(/^\s*\|.*\|\s*$/m);
      }
    }
  });

  it('gives every table rows, and every linked cell a destination', () => {
    for (const [id, body] of bodies) {
      for (const block of markdownBlocks(body)) {
        if (block.kind !== 'table') continue;
        expect(block.rows.length, id).toBeGreaterThan(0);
        for (const cell of block.rows.flat()) {
          expect(cell.text, id).not.toMatch(/\]\(|\*\*/);
          if (cell.href !== null) expect(cell.href, id).toMatch(/^(\/|https?:\/\/)/);
        }
      }
    }
  });
});
