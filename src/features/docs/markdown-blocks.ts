/**
 * A markdown body as `DocMarkdown` draws it: prose for the native renderer,
 * and every table pulled out of it for `MarkdownTable`'s cards.
 *
 * The native renderer draws GFM tables as a grid whose columns take their
 * text's width (60–300 dp each) and scroll sideways, so on a phone nearly
 * every table here — three columns of sentences, five of food values — ran
 * off the card. The cards wrap instead. Only top-level pipe tables are taken
 * out (a header row, a delimiter row with as many cells, then rows up to a
 * blank line or a line without a pipe), never one inside a code fence: that
 * is every table the docs, the legal pages and the release notes write.
 *
 * A top-level ```` ```metri-demo ```` fence is lifted too, as a `demo` block:
 * the guide's live example (`demos/`), its id on the fence's first line and
 * `key=value` params on the lines after. The id is kept as written, known or
 * not: `DocDemo` draws nothing for one this build does not have, so an older
 * app never shows the fence as code.
 *
 * Smart quotes are applied here too: the previous renderer's typographer
 * curled them, and md4c has none. Code (fences and spans), link destinations
 * and tags keep theirs.
 */

import { DEMO_FENCE } from './demos/ids';

/** One table cell: its plain text, and where it leads when it holds a link. */
export type TableCell = { text: string; href: string | null };

export type MarkdownBlock =
  | { kind: 'prose'; markdown: string }
  | { kind: 'table'; headers: string[]; rows: TableCell[][] }
  | { kind: 'demo'; id: string; params: Readonly<Record<string, string>> };

const FENCE = /^ {0,3}(`{3,}|~{3,})/;
const DELIMITER_CELL = /^:?-+:?$/;
// What a quote may never be curled inside: an inline code span, a link's
// destination (and title), an HTML tag or an autolink.
const PROTECTED = /(`+)[^`]*?\1|\]\([^)]*\)|<[A-Za-z/][^>]*>/g;
// Letters with their accents (Latin-1 and Latin Extended) and digits.
const WORD = /[A-Za-z0-9\u00C0-\u024F]/;
// The typographic quotes, spelled as code points: in print they are hard to
// tell apart.
const LSQUO = '\u2018';
const RSQUO = '\u2019';
const LDQUO = '\u201C';
const RDQUO = '\u201D';
// A quote after one of these opens (whitespace, an opening bracket, a dash, a
// slash or another opening quote); after anything else it closes.
const OPENS_AFTER = /[\s([{\u2014\u2013\-/\u201C\u2018]/;
// Emphasis markers are transparent: `**"Same weight"**` still opens.
const TRANSPARENT = /[*_~]/;
const REFERENCE_DEFINITION = /^ {0,3}\[[^\]]+\]:/;

/** Curl the straight quotes in a run of text, around its protected spans. */
const curl = (text: string, from: number, to: number, out: string[]) => {
  for (let i = from; i < to; i++) {
    const ch = text[i];
    if (ch !== '"' && ch !== "'") {
      out.push(ch);
      continue;
    }
    let p = i - 1;
    while (p >= 0 && TRANSPARENT.test(text[p])) p--;
    const before = p >= 0 ? text[p] : '';
    const after = text[i + 1] ?? '';
    const opens = before === '' || OPENS_AFTER.test(before);
    if (ch === "'") {
      // you'll, set 1's: an apostrophe between two word characters.
      if (WORD.test(before) && WORD.test(after)) out.push(RSQUO);
      else out.push(opens ? LSQUO : RSQUO);
    } else {
      out.push(opens ? LDQUO : RDQUO);
    }
  }
};

/** One line (or cell) with its straight quotes curled, code and URLs untouched. */
export const smartQuotes = (line: string): string => {
  if (!line.includes('"') && !line.includes("'")) return line;
  const out: string[] = [];
  let last = 0;
  for (const match of line.matchAll(PROTECTED)) {
    const start = match.index ?? 0;
    curl(line, last, start, out);
    out.push(match[0]);
    last = start + match[0].length;
  }
  curl(line, last, line.length, out);
  return out.join('');
};

/** A row's cells: split on unescaped pipes, the outer pipes dropped, trimmed. */
const splitRow = (line: string): string[] => {
  let body = line.trim();
  if (body.startsWith('|')) body = body.slice(1);
  if (body.endsWith('|') && !body.endsWith('\\|')) body = body.slice(0, -1);
  const cells: string[] = [];
  let cell = '';
  for (let i = 0; i < body.length; i++) {
    if (body[i] === '\\' && body[i + 1] === '|') {
      cell += '|';
      i++;
    } else if (body[i] === '|') {
      cells.push(cell.trim());
      cell = '';
    } else {
      cell += body[i];
    }
  }
  cells.push(cell.trim());
  return cells;
};

const isDelimiterRow = (line: string): boolean =>
  line.includes('|') && line.includes('-') && splitRow(line).every((c) => DELIMITER_CELL.test(c));

/** Not indented as code, and holding a pipe: a line that can head or continue a table. */
const isRowLine = (line: string): boolean => /^ {0,3}\S/.test(line) && line.includes('|');

const LINK = /!?\[([^\]]*)\]\(\s*<?([^)\s>]*)>?(?:\s+"[^"]*")?\s*\)/g;
const AUTOLINK = /<((?:https?:\/\/|mailto:)[^>\s]+)>/g;

/**
 * A cell's markdown as plain text and its first link: `[Oats](/food/oats)`
 * reads "Oats" and leads to the food card. Emphasis, code ticks and escapes
 * drop; the words stay.
 */
export const parseCell = (source: string): TableCell => {
  const curled = smartQuotes(source);
  let href: string | null = null;
  const text = curled
    .replace(LINK, (_, label: string, url: string) => {
      href ??= url || null;
      return label;
    })
    .replace(AUTOLINK, (_, url: string) => {
      href ??= url;
      return url;
    })
    .replace(/(`+)([^`]*?)\1/g, (_, __, code: string) => code.trim())
    .replace(/(\*\*|__)(.+?)\1/g, '$2')
    .replace(/~~(.+?)~~/g, '$1')
    .replace(/\*(\S(?:.*?\S)?)\*/g, '$1')
    .replace(/(^|[^A-Za-z0-9])_(\S(?:.*?\S)?)_(?![A-Za-z0-9])/g, '$1$2')
    .replace(/\\([!-/:-@[-`{-~])/g, '$1')
    .trim();
  return { text, href };
};

/**
 * Split a body into prose and tables, in order. Prose keeps its lines as
 * written (soft breaks stay soft: the renderer reads them as spaces) with
 * quotes curled outside code; a body without a table comes back as ONE prose
 * block.
 */
export const markdownBlocks = (source: string): MarkdownBlock[] => {
  const lines = source.split('\n');
  const blocks: MarkdownBlock[] = [];
  let prose: string[] = [];
  let fence: string | null = null;

  const flush = () => {
    const markdown = prose.join('\n');
    if (markdown.trim()) blocks.push({ kind: 'prose', markdown });
    prose = [];
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const marker = FENCE.exec(line)?.[1];
    if (fence !== null) {
      // Inside a fence: verbatim until a closing run of the same character, as long.
      if (
        marker &&
        marker[0] === fence[0] &&
        marker.length >= fence.length &&
        !line.trim().slice(marker.length).trim()
      ) {
        fence = null;
      }
      prose.push(line);
      continue;
    }
    if (marker && line.trim().slice(marker.length).trim() === DEMO_FENCE) {
      const body: string[] = [];
      let j = i + 1;
      for (; j < lines.length; j++) {
        // The same closing rule as any fence: the marker's run, as long, and nothing after it.
        const close = FENCE.exec(lines[j])?.[1];
        if (
          close &&
          close[0] === marker[0] &&
          close.length >= marker.length &&
          !lines[j].trim().slice(close.length).trim()
        )
          break;
        body.push(lines[j].trim());
      }
      // Never closed: CommonMark runs it to the end; it is still only the demo.
      const [id = '', ...rest] = body.filter(Boolean);
      const params: Record<string, string> = {};
      for (const param of rest) {
        const eq = param.indexOf('=');
        if (eq > 0) params[param.slice(0, eq).trim()] = param.slice(eq + 1).trim();
      }
      flush();
      blocks.push({ kind: 'demo', id, params });
      i = j;
      continue;
    }
    if (marker) {
      fence = marker;
      prose.push(line);
      continue;
    }

    const next = lines[i + 1];
    if (isRowLine(line) && next !== undefined && isDelimiterRow(next)) {
      const headers = splitRow(line);
      if (splitRow(next).length === headers.length) {
        flush();
        const rows: TableCell[][] = [];
        let j = i + 2;
        for (; j < lines.length && lines[j].trim() && isRowLine(lines[j]); j++) {
          const cells = splitRow(lines[j]);
          rows.push(headers.map((_, c) => parseCell(cells[c] ?? '')));
        }
        blocks.push({ kind: 'table', headers: headers.map((h) => parseCell(h).text), rows });
        i = j - 1;
        continue;
      }
    }
    // A link reference definition's title must keep its straight quotes to parse.
    prose.push(REFERENCE_DEFINITION.test(line) ? line : smartQuotes(line));
  }
  flush();
  return blocks;
};
