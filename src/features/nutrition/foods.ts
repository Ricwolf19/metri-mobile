import type { CustomFood } from '@/db/schema';
import { fold } from '@/lib/text';
import type { LocaleCode } from '@/lib/storage';

/** Shelf the food sits on. Drives grouping and the knowledge-base pages, so a
 * new one needs an i18n key (`food.category.*`) and a docs entry. */
export type FoodCategory =
  'grains' | 'protein' | 'dairy' | 'legumes' | 'fruit' | 'vegetables' | 'fats' | 'other';

export const FOOD_CATEGORIES: FoodCategory[] = [
  'protein',
  'dairy',
  'legumes',
  'grains',
  'vegetables',
  'fruit',
  'fats',
  'other',
];

/** Nutrients per 100 g — the one unit every food in the app is stored in. */
export type Per100 = {
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
};

/**
 * What a nutrition label adds to `Per100` when the source has it — sugars, saturated fat (g) and
 * sodium (mg), per 100 g. Null is unknown, never 0: the label leaves the row out.
 */
export type LabelExtras = {
  sugarsG: number | null;
  satFatG: number | null;
  sodiumMg: number | null;
};

/**
 * A household measure: USDA's English description ("1 cup", "1 large") and its weight. The
 * Spanish is written by rule at render (`portionText`), and the build ships only portions it can
 * write.
 */
export type Portion = { grams: number; text: string };

/**
 * A shipped food. Values come from USDA FoodData Central at build time
 * (`scripts/build-foods.ts`); the bilingual names and the selection are ours.
 * `id` is a slug (an FNDDS food's is `fndds-<food code>`) and is written into
 * `food_logs.foodId` — never rename one.
 */
export type CatalogFood = Per100 &
  LabelExtras & {
    id: string;
    fdcId: number;
    en: string;
    es: string;
    category: FoodCategory;
    servingG: number;
    /** Household portions, lightest first; empty when USDA lists none metri can write. */
    portions: readonly Portion[];
  };

/** What the search and the amount sheet work with, whatever its origin. A `packaged` food is a
 * product of the bundled Open Food Facts extract, reached by its barcode (`packaged.ts`). */
export type Food = Per100 & {
  id: string;
  name: string;
  servingG: number;
  source: 'catalog' | 'custom' | 'packaged';
  /** The brand a package prints (a packaged food's); shown above the name. */
  brand?: string | null;
  /** A catalogue food's name in the OTHER language, which the search reads second. */
  alt?: string;
  /** Household portions ("1 cup"), when the source has them. */
  portions?: readonly Portion[];
  /** The label's extras, when the source has them. */
  extras?: LabelExtras;
};

export const fromCatalog = (f: CatalogFood, locale: LocaleCode): Food => ({
  id: f.id,
  name: locale === 'es' ? f.es : f.en,
  alt: locale === 'es' ? f.en : f.es,
  servingG: f.servingG,
  source: 'catalog',
  kcal: f.kcal,
  proteinG: f.proteinG,
  carbsG: f.carbsG,
  fatG: f.fatG,
  fiberG: f.fiberG,
  portions: f.portions,
  extras: { sugarsG: f.sugarsG, satFatG: f.satFatG, sodiumMg: f.sodiumMg },
});

export const fromCustom = (f: CustomFood): Food => ({
  id: f.id,
  name: f.name,
  servingG: f.servingG,
  source: 'custom',
  kcal: f.kcal,
  proteinG: f.proteinG,
  carbsG: f.carbsG,
  fatG: f.fatG,
  fiberG: f.fiberG,
});

const WORD_SPLIT = /[\s,()/-]+/;

/** A food's folded name and the words it splits into, and the same for its other-language name. */
type Keys = {
  name: string;
  nameWords: readonly string[];
  alt: string | null;
  altWords: readonly string[] | null;
};

/**
 * Each food's folded names AND their words, worked out once per food object: the catalogue's are
 * built once per language (`catalog.ts`), so a keystroke over five thousand foods folds and splits
 * nothing but the query (2026-12-10: splitting every other-language name on every keystroke was
 * most of a search's time).
 */
const KEYS = new WeakMap<Food, Keys>();
const keysOf = (food: Food): Keys => {
  let k = KEYS.get(food);
  if (!k) {
    const name = fold(food.name);
    const alt = food.alt ? fold(food.alt) : null;
    k = {
      name,
      nameWords: name.split(WORD_SPLIT),
      alt,
      altWords: alt === null ? null : alt.split(WORD_SPLIT),
    };
    KEYS.set(food, k);
  }
  return k;
};

/** Code-point order: on folded names (lower-case, no accents) that is A to Z, and far cheaper
 * than `localeCompare` over the whole catalogue. */
const byText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/**
 * A query word and the forms that also count as it: a Spanish or English plural reads as its
 * singular ("huevos" finds "Huevo", "tamales" "Tamal", "nueces" "Nuez", "eggs" "Egg").
 */
const formsOf = (word: string): string[] => {
  const out = [word];
  if (word.length > 4 && word.endsWith('ces')) out.push(`${word.slice(0, -3)}z`);
  if (word.length > 4 && word.endsWith('es')) out.push(word.slice(0, -2));
  if (word.length > 3 && word.endsWith('s')) out.push(word.slice(0, -1));
  return out;
};

/** What `/[a-z0-9]/` matches, on one character, without a regex per hit. */
const isWordChar = (ch: string | undefined): boolean =>
  ch !== undefined && ch.length === 1 && ((ch >= 'a' && ch <= 'z') || (ch >= '0' && ch <= '9'));

/** Where a folded name stands against the query: lower is better (`searchFoods`). */
const matchTier = (
  name: string,
  nameWords: readonly string[],
  phrase: string,
  first: string,
): number => {
  if (name === phrase) return 0;
  // Starting with the words WHOLE ("Agua tónica" for "agua", "Water, tonic" for "water") comes
  // before starting with a longer word ("Aguacate", "Watermelon"): a word was typed, not the
  // first letters of another.
  if (name.startsWith(phrase)) return isWordChar(name[phrase.length]) ? 2 : 1;
  if (name.startsWith(first)) return 3;
  // A later word that starts with it: "Brown rice" for "rice", before "Licorice".
  return nameWords.some((w) => w.startsWith(first)) ? 4 : 5;
};

/** A match through the other language's name ranks after every tier in the app's. */
const ALT_TIER = 6;

const mineFirst = (a: Food, b: Food): number =>
  Number(b.source === 'custom') - Number(a.source === 'custom');

/** The query, folded: its words, the forms each also counts as, and whether any has another. */
type Query = {
  words: readonly string[];
  phrase: string;
  forms: readonly (readonly string[])[];
  plural: boolean;
};

// The tier over the query as typed, or as the forms the name holds ("tamal" for "tamales").
const tierOf = (name: string, nameWords: readonly string[], q: Query): number => {
  const typed = matchTier(name, nameWords, q.phrase, q.words[0]);
  if (!q.plural) return typed;
  let changed = false;
  const held = q.forms.map((f, i) => {
    const w = f.find((form) => name.includes(form)) ?? f[0];
    if (w !== q.words[i]) changed = true;
    return w;
  });
  return changed ? Math.min(typed, matchTier(name, nameWords, held.join(' '), held[0])) : typed;
};

/** Every query word (or a form of it) inside the name. */
const inName = (name: string, q: Query): boolean =>
  q.forms.every((f) => f.some((w) => name.includes(w)));

/** Every query word (or a form of it) starting one of the name's words. */
const inWords = (nameWords: readonly string[], q: Query): boolean =>
  q.forms.every((f) => f.some((w) => nameWords.some((p) => p.startsWith(w))));

/**
 * Whether every food `next` finds was also found by `prev`, so `next` may look only through
 * `prev`'s hits (typing on: "hue" → "huev", "pollo" → "pollo asado"). Each word `prev` had must
 * still lead its place, and every form of the longer word must start with a form of the shorter
 * one: "nuec" → "nueces" does NOT narrow, since "nueces" also reads as "nuez".
 */
const narrows = (prev: Query, next: Query): boolean =>
  next.words.length >= prev.words.length &&
  prev.forms.every((was, i) =>
    next.forms[i].every((form) => was.some((before) => form.startsWith(before))),
  );

/**
 * A list's search index, built once per list object (the add sheet's list is memoized, the
 * catalogue the same objects every call): each food's keys, its place in the order a tier lists
 * names in (the lifter's own first, then shorter, then A to Z — by the app's name, and by the
 * other language's for the foods that have one), and the last search's hits.
 */
type Index = {
  foods: readonly Food[];
  keys: readonly Keys[];
  /** Positions in `foods`, in a tier's order by the app-language name. */
  byName: readonly number[];
  /** Positions of the foods with an other-language name, in a tier's order by it. */
  byAlt: readonly number[];
  /** The last search, and its hits (either kind) in both orders: where the next one may look. */
  last: { query: Query; byName: readonly number[]; byAlt: readonly number[] } | null;
};

const INDEX = new WeakMap<readonly Food[], Index>();

const indexOf = (foods: readonly Food[]): Index => {
  let index = INDEX.get(foods);
  if (!index) {
    const keys = foods.map(keysOf);
    type Ranked = { at: number; mine: number; name: string };
    const order = (nameOf: (k: Keys) => string | null): number[] => {
      const ranked: Ranked[] = [];
      keys.forEach((k, at) => {
        const name = nameOf(k);
        if (name !== null) ranked.push({ at, mine: foods[at].source === 'custom' ? 0 : 1, name });
      });
      return ranked
        .sort((a, b) => a.mine - b.mine || a.name.length - b.name.length || byText(a.name, b.name))
        .map((r) => r.at);
    };
    index = {
      foods,
      keys,
      byName: order((k) => k.name),
      byAlt: order((k) => k.alt),
      last: null,
    };
    INDEX.set(foods, index);
  }
  return index;
};

/** Builds a list's search index ahead of its first search (the add sheet, once it has risen). */
export const prepareSearch = (foods: readonly Food[]): void => {
  indexOf(foods);
};

/**
 * Every query word must appear in the name, folded (lower-case, accents stripped: "plátano" finds
 * "platano" and the reverse), a plural reading as its singular too. The name that IS the query
 * comes first, then names starting with it as whole words ("Agua tónica" for "agua"), then names
 * starting with it inside a longer word ("Aguacate"), then names with a word starting with its
 * first word ("Brown rice" for "rice"), then the rest; within a tier the lifter's own foods lead, then
 * shorter names, then A to Z. A catalogue food also answers in the OTHER language (`Food.alt`),
 * after every match in the app's: "egg" finds "Huevo" in Spanish and "huevos" finds "Egg" in
 * English — there each word must start a word of the name, so "pan" does not bring "Spanish rice".
 *
 * Fast on every keystroke (2026-12-10, the owner's "not optimised"): the names are folded and
 * split once per food, the list is put in a tier's order once (`indexOf`), so a search only drops
 * each hit into its tier's bucket — no sort per keystroke — and a query that types on from the
 * last one looks only through that one's hits (`narrows`).
 */
export const searchFoods = (foods: readonly Food[], query: string): Food[] => {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const forms = words.map(formsOf);
  const q: Query = {
    words,
    phrase: words.join(' '),
    forms,
    plural: forms.some((f) => f.length > 1),
  };
  const index = indexOf(foods);
  const from = index.last && narrows(index.last.query, q) ? index.last : index;
  const buckets: Food[][] = Array.from({ length: 2 * ALT_TIER }, () => []);
  const hit = new Uint8Array(foods.length);
  for (const at of from.byName) {
    const k = index.keys[at];
    if (inName(k.name, q)) {
      hit[at] = 1;
      buckets[tierOf(k.name, k.nameWords, q)].push(foods[at]);
    }
  }
  for (const at of from.byAlt) {
    const k = index.keys[at];
    if (!hit[at] && k.alt !== null && k.altWords !== null && inWords(k.altWords, q)) {
      hit[at] = 1;
      buckets[ALT_TIER + tierOf(k.alt, k.altWords, q)].push(foods[at]);
    }
  }
  index.last = {
    query: q,
    byName: from.byName.filter((at) => hit[at] === 1),
    byAlt: from.byAlt.filter((at) => hit[at] === 1),
  };
  const out: Food[] = [];
  for (const bucket of buckets) for (const food of bucket) out.push(food);
  return out;
};

const SORTED = new WeakMap<readonly Food[], readonly Food[]>();

/**
 * Every food A to Z by its folded name, the lifter's own first: the Search tab before a word is
 * typed. Sorted once per list object and kept, so going back to the empty search sorts nothing.
 */
export const sortFoods = (foods: readonly Food[]): readonly Food[] => {
  let sorted = SORTED.get(foods);
  if (!sorted) {
    sorted = foods
      .map((food) => ({ food, name: keysOf(food).name }))
      .sort((a, b) => mineFirst(a.food, b.food) || byText(a.name, b.name))
      .map(({ food }) => food);
    SORTED.set(foods, sorted);
  }
  return sorted;
};

/** Finds a catalogue food by id: a list to search, or a lookup (`catalog.ts`). */
export type CatalogLookup = readonly CatalogFood[] | ((id: string) => CatalogFood | undefined);

/** The label for a logged entry: the catalogue's name in the CURRENT language
 * when the food is still known, else the name as it was logged. */
export const entryLabel = (
  entry: { foodId: string | null; name: string },
  catalog: CatalogLookup,
  locale: LocaleCode,
): string => {
  const id = entry.foodId;
  const known = !id
    ? undefined
    : typeof catalog === 'function'
      ? catalog(id)
      : catalog.find((f) => f.id === id);
  return known ? (locale === 'es' ? known.es : known.en) : entry.name;
};
