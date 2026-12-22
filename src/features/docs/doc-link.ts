import type { Locale } from '@/i18n';

import { docOutline, findHeading } from './doc-sections';
import { getDocById } from './index';

/**
 * A link the app's own code writes to a guide: `'<id>'` or `'<id>#<section>'`,
 * the section named by its ENGLISH slug (`how-the-session#logging-a-set`).
 * `app-links.test.ts` holds every one to a guide and a heading that exist.
 */
export type DocLink = string;

export const parseDocLink = (link: DocLink): { id: string; section?: string } => {
  const [id, section] = link.split('#');
  return section ? { id, section } : { id };
};

/**
 * The section in the reader's language. The guides are written once on
 * metrifitness.com in both languages, section for section, so the English
 * heading's place in its outline is the same section's place in Spanish; a
 * section the guide lacks opens the guide at its top.
 */
export const localSection = (locale: Locale, id: string, section: string): string | undefined => {
  const english = getDocById('en', id);
  const local = getDocById(locale, id);
  if (!english || !local) return undefined;
  const outline = docOutline(english.body);
  const heading = findHeading(outline, section);
  if (!heading) return undefined;
  return docOutline(local.body)[outline.indexOf(heading)]?.slug;
};

/** The `/docs/[id]` route a link opens, at its section in the reader's language. */
export const docRoute = (locale: Locale, link: DocLink) => {
  const { id, section } = parseDocLink(link);
  const local = section ? localSection(locale, id, section) : undefined;
  return {
    pathname: '/docs/[id]' as const,
    params: local ? { id, section: local } : { id },
  };
};
