/**
 * The pure half of `scripts/sync-docs.ts`: one metrifitness.com guide (MDX) into the
 * plain markdown the app renders. `DocMarkdown` reads CommonMark and GFM
 * tables, never JSX, so every component the web's guides use becomes markdown
 * here, and anything this file does not know fails the run instead of shipping
 * a raw tag to a phone.
 *
 * | MDX                              | App markdown                                     |
 * | -------------------------------- | ------------------------------------------------ |
 * | `<Callout type="tip">…`          | `> **Tip:** …` (the web's own label per type)     |
 * | `<AppCallout feature="x" />`     | `> **In the app:** ` + the web's `app.feature.x` |
 * | `<NearbyLinks place="x" />`      | `> **Near you:** [Gyms](/nearby/x). <note>`      |
 * | `<Term id="x">word</Term>`       | `[word](/docs/glossary)`                         |
 * | `<MuscleBadge>word</MuscleBadge>`| `**word**`                                       |
 * | `/es/docs/x`                     | `/docs/x` (the app shows the reader's language)  |
 * | `/tools/…`, `/es/herramientas/…` | `/calculators/<id>` when the app has it          |
 * | "Metri"                          | "metri", the app's spelling ("Metri Home" stays) |
 * | `<AppDemo id="set-row" />`       | a ```` ```metri-demo ```` fence: the id, then `key=value` lines |
 */

import { DEMO_FENCE, DEMO_IDS, isDemoId } from '../../src/features/docs/demos/ids';

export type Locale = 'en' | 'es';

export type Frontmatter = {
  title: string;
  description: string;
  category: string;
  tags: string[];
  order: number;
};

/** What a guide needs from the web's dictionaries and routes, per locale. */
export type ConvertContext = {
  callout: Record<CalloutType, string>;
  /** The label of an `<AppCallout>`: the app's own words, it IS the app. */
  appLabel: string;
  /** The web's sentence for an app feature; throws on an unknown one. */
  appFeature: (feature: string) => string;
  nearby: {
    title: string;
    note: string;
    /** A place's link text; throws on an unknown one. */
    label: (place: string) => string;
  };
  /** A web calculator path (either language) → the app's calculator id. */
  calcForPath: (path: string) => string | undefined;
};

type CalloutType = 'tip' | 'info' | 'warning';

const FRONTMATTER = /^---\n([\s\S]*?)\n---\n?/;

/** The web's frontmatter is a flat map of JSON-shaped values: quoted strings,
 * string arrays and numbers. Anything else is a shape this reader was never
 * taught, so it says which line instead of guessing. */
export const parseFrontmatter = (
  source: string,
  file: string,
): { meta: Frontmatter; content: string } => {
  const match = FRONTMATTER.exec(source);
  if (!match) throw new Error(`${file}: no frontmatter`);
  const fields: Record<string, unknown> = {};
  for (const line of match[1].split('\n')) {
    if (!line.trim()) continue;
    const kv = /^([A-Za-z]+):\s*(.*)$/.exec(line);
    if (!kv) throw new Error(`${file}: unreadable frontmatter line "${line}"`);
    try {
      fields[kv[1]] = JSON.parse(kv[2]);
    } catch {
      throw new Error(`${file}: frontmatter "${kv[1]}" is not a quoted string, a list or a number`);
    }
  }
  const { title, description, category, tags, order } = fields;
  const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;
  if (!isText(title) || !isText(description) || !isText(category))
    throw new Error(`${file}: title, description and category are required`);
  if (!Array.isArray(tags) || !tags.every(isText)) throw new Error(`${file}: tags must be a list`);
  if (typeof order !== 'number') throw new Error(`${file}: order must be a number`);
  return {
    meta: { title, description, category, tags: tags.map((t) => t.toLowerCase()), order },
    content: source.slice(match[0].length),
  };
};

/** The app writes its name in lowercase; the presets' "Metri Home" is a name. */
export const appBrand = (text: string): string => text.replace(/\bMetri\b(?! Home)/g, 'metri');

/** A markdown link's path as the app routes it (`openContentLink`). */
const appPath = (path: string, ctx: ConvertContext): string => {
  const calc = ctx.calcForPath(path);
  if (calc) return `/calculators/${calc}`;
  // The app renders the reader's language, so a guide link needs no prefix.
  const doc = /^\/es(\/docs\/.*)$/.exec(path);
  return doc ? doc[1] : path;
};

/** Everything inline: terms, badges, links, the brand. */
const inline = (text: string, ctx: ConvertContext): string =>
  appBrand(
    text
      .replace(/<Term\s+id="[^"]+"\s*>([\s\S]*?)<\/Term>/g, '[$1](/docs/glossary)')
      .replace(/<MuscleBadge>([\s\S]*?)<\/MuscleBadge>/g, '**$1**')
      .replace(/\]\((\/[^)\s]*)\)/g, (_, path: string) => `](${appPath(path, ctx)})`),
  );

/**
 * Lines as a blockquote whose first line opens on a bold label, and a blank
 * line after it: a paragraph written right under the tag would otherwise join
 * the quote (CommonMark's lazy continuation).
 */
const quote = (label: string, lines: string[], file: string): string[] => {
  const indent = Math.min(
    ...lines.filter((l) => l.trim()).map((l) => l.length - l.trimStart().length),
  );
  const body = lines.map((l) => l.slice(indent).trimEnd());
  while (body.length && !body[0]) body.shift();
  while (body.length && !body[body.length - 1]) body.pop();
  if (!body.length) throw new Error(`${file}: an empty "${label}" box`);
  body[0] = `**${label}:** ${body[0]}`;
  return [...body.map((l) => (l ? `> ${l}` : '>')), ''];
};

const CALLOUT_OPEN = /^\s*<Callout\s+type="([a-z]+)"\s*>(.*)$/;
const APP_CALLOUT = /^\s*<AppCallout\s+feature="([^"]*)"\s*\/>\s*$/;
const NEARBY = /^\s*<NearbyLinks\s+place="([^"]*)"\s*\/>\s*$/;
const CALLOUT_TYPES: readonly string[] = ['tip', 'info', 'warning'];
const APP_DEMO = /^\s*<AppDemo((?:\s+[a-z][\w-]*="[^"]*")+)\s*\/>\s*$/;
const ATTRIBUTE = /([a-z][\w-]*)="([^"]*)"/g;

/**
 * `<AppDemo id="set-row" />`, alone on its line, as the fenced block the app
 * draws its live example from (`markdown-blocks.ts`): the id, then each other
 * attribute as a `key=value` line. An id outside `DEMO_IDS` fails the run: an
 * app that does not know it would draw nothing where the guide says "try it".
 */
const demoFence = (attributes: string, file: string): string[] => {
  const params = [...attributes.matchAll(ATTRIBUTE)].map(([, key, value]) => ({ key, value }));
  const id = params.find((p) => p.key === 'id')?.value;
  if (!id) throw new Error(`${file}: <AppDemo> needs an id`);
  if (!isDemoId(id))
    throw new Error(`${file}: unknown AppDemo id "${id}" (one of ${DEMO_IDS.join(', ')})`);
  const rest = params.filter((p) => p.key !== 'id').map((p) => `${p.key}=${p.value}`);
  return ['', '```' + DEMO_FENCE, id, ...rest, '```', ''];
};

/**
 * A guide's MDX body (frontmatter already cut) as app markdown. Fenced code is
 * left exactly as written. Throws, naming the file, on any component or
 * expression it does not convert.
 */
export const mdxToMarkdown = (content: string, ctx: ConvertContext, file: string): string => {
  const lines = content.split('\n');
  const out: string[] = [];
  let fenced = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.trimStart().startsWith('```')) {
      fenced = !fenced;
      out.push(line);
      continue;
    }
    if (fenced) {
      out.push(line);
      continue;
    }

    const open = CALLOUT_OPEN.exec(line);
    if (open) {
      const type = open[1];
      if (!CALLOUT_TYPES.includes(type)) throw new Error(`${file}: unknown Callout type "${type}"`);
      const inner: string[] = [];
      let rest = open[2];
      // Up to the closing tag, which may share a line with the text.
      for (;;) {
        const close = rest.indexOf('</Callout>');
        if (close >= 0) {
          inner.push(rest.slice(0, close));
          if (rest.slice(close + '</Callout>'.length).trim())
            throw new Error(`${file}: text after </Callout> on line ${i + 1}`);
          break;
        }
        inner.push(rest);
        i += 1;
        if (i >= lines.length) throw new Error(`${file}: <Callout> never closed`);
        rest = lines[i];
      }
      out.push(
        ...quote(
          ctx.callout[type as CalloutType],
          inner.map((l) => inline(l, ctx)),
          file,
        ),
      );
      continue;
    }

    const app = APP_CALLOUT.exec(line);
    if (app) {
      out.push(...quote(ctx.appLabel, [appBrand(ctx.appFeature(app[1]))], file));
      continue;
    }

    const demo = APP_DEMO.exec(line);
    if (demo) {
      out.push(...demoFence(demo[1], file));
      continue;
    }

    const nearby = NEARBY.exec(line);
    if (nearby) {
      const place = nearby[1];
      out.push(
        ...quote(
          ctx.nearby.title,
          [`[${ctx.nearby.label(place)}](/nearby/${place}). ${appBrand(ctx.nearby.note)}`],
          file,
        ),
      );
      continue;
    }

    out.push(inline(line, ctx));
  }
  if (fenced) throw new Error(`${file}: a code fence never closed`);

  const markdown = out
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  // Whatever JSX or MDX expression is left was never converted: fail here,
  // not as a raw tag on a phone. A lowercase tag is JSX in MDX too (`<br />`,
  // `<sup>`), and the app's renderer draws no HTML. Fences may hold anything;
  // an autolink (`<https://…>`) is markdown.
  const prose = markdown.replace(/```[\s\S]*?```/g, '');
  const stray = /<\/?[A-Za-z][\w.-]*(?=[\s/>])|[{}]/.exec(prose);
  if (stray) throw new Error(`${file}: "${stray[0]}" has no app equivalent; teach convert.ts`);
  return markdown;
};

/** The web's citations, as the guide's last section. */
export const sourcesSection = (
  title: string,
  citations: readonly { text: string; url?: string }[],
): string =>
  citations.length
    ? [
        `## ${title}`,
        '',
        ...citations.map((c) => (c.url ? `- [${c.text}](${c.url})` : `- ${c.text}`)),
      ].join('\n')
    : '';

/** `getting-started` → `gettingStarted`: a section's export name. */
export const exportName = (category: string): string =>
  category.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());

/** A body as a template literal that prints exactly its text. */
export const templateLiteral = (text: string): string =>
  `\`${text.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${')}\``;
