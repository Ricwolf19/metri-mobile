import type { Food } from './foods';

/**
 * Where a food in the search comes from (owner's request, 2026-12-21: "make the sources
 * explicit and quick to filter"). Three, each tagged on its rows with a glyph AND a word:
 *
 * - catalog: metri's built-in catalogue — the USDA rows and the bundled packaged extract a
 *   barcode finds, all shipped with the app, read-only.
 * - mine: what the lifter made or brought in — their own foods (created, copied, imported, saved
 *   from the online search or a label), their recipes and their saved meals. A favourite is no
 *   source: a starred catalogue food is still the catalogue's (History lists the stars).
 * - online: the opt-in online search's answers, not saved yet (a pick saves one as the lifter's
 *   own, so it reads as mine from then on).
 */
export type ResultSource = 'catalog' | 'mine' | 'online';

/** The Search tab's filter: every source, or one. */
export type SourceFilter = 'all' | ResultSource;

/** The filters worth offering: the catalogue's only while it is listed (`built-in.ts`). */
export const sourceFilters = (builtIn: boolean): SourceFilter[] =>
  builtIn ? ['all', 'catalog', 'mine', 'online'] : ['all', 'mine', 'online'];

/** A listed food's source: the lifter's own, else the built-in catalogue. */
export const resultSource = (food: Pick<Food, 'source'>): ResultSource =>
  food.source === 'custom' ? 'mine' : 'catalog';

/** The catalogue's foods of a list, in its order, kept per list object like the search's index:
 * a keystroke on the Catalogue filter never re-filters five thousand foods. */
const CATALOG_ONLY = new WeakMap<readonly Food[], Food[]>();
export const catalogOnly = (list: readonly Food[]): Food[] => {
  let kept = CATALOG_ONLY.get(list);
  if (!kept) {
    kept = list.filter((f) => resultSource(f) === 'catalog');
    CATALOG_ONLY.set(list, kept);
  }
  return kept;
};
