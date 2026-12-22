/** Anything past 7-bit ASCII: without it, NFD leaves a string as it is and there is no accent to drop. */
const NON_ASCII = /[\u0080-\uffff]/;

/**
 * "Curl Araña" → "curl arana": lowercase, accents stripped (NFD, combining marks dropped) — the
 * one matching key for every search in the app. A plain ASCII string skips the normalisation,
 * which leaves it unchanged anyway: the food search folds five thousand names when it opens, and
 * `normalize` is the slow part on the phone.
 */
export const fold = (s: string): string =>
  NON_ASCII.test(s) ? s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase() : s.toLowerCase();

/** Two names that read the same: folded, their inner spaces collapsed (a stored name keeps the ones
 * it was typed with). For telling whether a name IS another, where `fold` alone serves a search. */
export const nameKey = (name: string): string => fold(name).trim().replace(/\s+/g, ' ');
