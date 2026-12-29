/**
 * The knowledge base's sections, in metrifitness.com's order (`lib/docs/categories.ts`
 * there): the app reads the same guides under the same names. What only the app
 * carries (`content/{en,es}/app-only.ts`) sits inside these sections, never in one
 * of its own. @see docs/guides.md "Knowledge base"
 */
export const DOC_CATEGORIES = [
  'getting-started',
  'calculators',
  'nutrition',
  'training',
  'recovery',
  'supplements',
  'progress',
  'glossary',
] as const;

export type DocCategory = (typeof DOC_CATEGORIES)[number];

export type DocSection = {
  id: string;
  category: DocCategory;
  /**
   * Place inside its section: the web's frontmatter `order`. The app's own
   * guides follow the web's from 100.
   */
  order: number;
  title: string;
  /** One line for the index and the guide's lead (the web's `description`). */
  description: string;
  /** Lowercase search tags (without '#'). */
  tags: string[];
  /** Markdown body, rendered by `DocMarkdown`; `## ` headings are its sections. */
  body: string;
};

/** One row of the glossary: the web's terms, then the app's own. */
export type GlossaryTerm = { term: string; meaning: string };
