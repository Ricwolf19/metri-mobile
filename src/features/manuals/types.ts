import type { DocLink } from '@/features/docs/doc-link';
import type { TranslationKey } from '@/i18n';

/**
 * A bullet of the reading: a sentence, or a term and what it means ("Under 10"
 * and "Maintenance, or a deload."), drawn with the term as the bullet's title
 * rather than run into the sentence with a colon.
 */
export type ManualLine = TranslationKey | { term: TranslationKey; text: TranslationKey };

/**
 * A section's manual, in the shape of metrifitness.com's explainers (the ⓘ on its
 * analytics cards: what it shows, how it is worked out, how to read it), cut
 * for a phone's half sheet: every part is a dictionary key, a line or two,
 * and the reading is short bullets. Content lives beside the feature it
 * explains (`<feature>/manuals.ts`); `ManualSheet` draws any of them.
 */
export type Manual = {
  /** The sheet's title: the section's own name, so the "?" and its sheet say the same. */
  title: TranslationKey;
  /** What the section shows. */
  what: TranslationKey;
  /** Where its numbers come from, when that is worth knowing to read them. */
  how?: TranslationKey;
  /** How to read it, a bullet each. */
  read: readonly ManualLine[];
  /** What to do with it. */
  act: TranslationKey;
  /**
   * The guide that goes deeper, in both languages: `'<id>'` or `'<id>#<section>'`, the
   * section by its English slug (`DocLink`, `features/docs/doc-link.ts`), opened there.
   */
  docId?: DocLink;
};
