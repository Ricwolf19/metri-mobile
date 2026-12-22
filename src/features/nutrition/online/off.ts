import type { LocaleCode } from '@/lib/storage';

import type { Per100 } from '../foods';
import { finite, isObject, MAX_NAME, round1, text, type Json, type OnlineFood } from './types';

/**
 * Open Food Facts' product search (search-a-licious), asked straight from the phone with no key
 * — only when the lifter turned online food search on. Pure: the URL to ask and the answer read
 * into `OnlineFood`s; `client.ts` does the asking.
 *
 * Their rules: a User-Agent naming the app (`OFF_USER_AGENT`, no person in it), and searches are
 * rate-limited per IP (10 a minute on their search API, "never search-as-you-type"), so the
 * search waits for a pause in the typing and `client.ts` keeps its own budget.
 */

export const OFF_SEARCH_URL = 'https://search.openfoodfacts.org/search';

/** Results per search: a screenful, not an inventory. */
const PAGE_SIZE = 20;

const FIELDS = [
  'code',
  'product_name',
  'product_name_es',
  'product_name_en',
  'brands',
  'nutriments',
  'serving_quantity',
].join(',');

/** Lucene's operators: the query is the lifter's words, never syntax. */
const LUCENE = /[+\-&|!(){}[\]^"~*?:\\/]/g;

/** The search URL for `query`, its words only (lower case, so AND/OR/NOT stay words). */
export const offSearchUrl = (query: string, locale: LocaleCode): string => {
  const q = query.toLowerCase().replace(LUCENE, ' ').replace(/\s+/g, ' ').trim();
  const params: [string, string][] = [
    ['q', q],
    ['langs', locale === 'es' ? 'es,en' : 'en,es'],
    ['page_size', String(PAGE_SIZE)],
    ['boost_phrase', 'true'],
    ['fields', FIELDS],
  ];
  // Built by hand: React Native's URLSearchParams has no `toString` it can be trusted with.
  return `${OFF_SEARCH_URL}?${params.map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&')}`;
};

/** "xx:Paseo" → "Paseo": the search index keeps a brand as a taxonomy tag. */
const brandOf = (value: unknown): string | null => {
  const first = Array.isArray(value)
    ? value.map(text).find(Boolean)
    : text(value)
        ?.split(',')
        .map((b) => b.trim())
        .find(Boolean);
  const brand = first?.replace(/^[a-z]{2}:/, '').trim();
  return brand ? brand : null;
};

/** kJ per kcal: a label that states only kJ still reads. */
const KJ_PER_KCAL = 4.184;

const divide = (value: number | null, by: number): number | null =>
  value == null ? null : value / by;

/** A package's serving past this is the package, not a serving (a 5 kg bag). */
const MAX_SERVING_G = 1000;

/**
 * Per 100 g as the label states it, or null when it is not a label metri can log: the energy
 * and the three macros must be stated (as the barcode scan's `isProduct`), each in range, and
 * the macros must not claim far more energy than the label (a data error, like 20 g of fat in a
 * 43 kcal cola). More energy than the macros explain passes: alcohol and polyols carry it.
 */
const per100Of = (n: Json): Per100 | null => {
  const kcal = finite(n['energy-kcal_100g']) ?? divide(finite(n.energy_100g), KJ_PER_KCAL);
  const proteinG = finite(n.proteins_100g);
  const carbsG = finite(n.carbohydrates_100g);
  const fatG = finite(n.fat_100g);
  if (kcal == null || proteinG == null || carbsG == null || fatG == null) return null;
  const fiberG = finite(n.fiber_100g) ?? 0;
  const grams = [proteinG, carbsG, fatG, fiberG];
  if (kcal < 0 || kcal > 900 || grams.some((g) => g < 0 || g > 100)) return null;
  if (proteinG + carbsG + fatG > 105) return null;
  const atwater = 4 * proteinG + 4 * carbsG + 9 * fatG;
  if (atwater > kcal * 1.5 + 25) return null;
  return {
    kcal: round1(kcal),
    proteinG: round1(proteinG),
    carbsG: round1(carbsG),
    fatG: round1(fatG),
    fiberG: round1(fiberG),
  };
};

/** The product's name in the app's language, else as it was entered, else in English. */
const nameOf = (hit: Json, locale: LocaleCode): string | null =>
  text(hit[`product_name_${locale}`]) ?? text(hit.product_name) ?? text(hit.product_name_en);

/**
 * A search's answer, read: one `OnlineFood` per product with a name, a barcode and a loggable
 * label, the energy shown for its serving (else 100 g). A hit that is not a product, or a label
 * that cannot be logged, is left out — never guessed.
 */
export const parseOffSearch = (body: unknown, locale: LocaleCode): OnlineFood[] => {
  const hits = isObject(body) && Array.isArray(body.hits) ? body.hits : [];
  return hits.flatMap((hit): OnlineFood[] => {
    if (!isObject(hit)) return [];
    const ref = text(hit.code);
    const name = nameOf(hit, locale);
    const per100 = isObject(hit.nutriments) ? per100Of(hit.nutriments) : null;
    if (!ref || !/^\d{6,14}$/.test(ref) || !name || !per100) return [];
    const serving = finite(hit.serving_quantity);
    const servingG = serving != null && serving > 0 && serving <= MAX_SERVING_G ? serving : null;
    const grams = servingG ?? 100;
    return [
      {
        source: 'off',
        ref,
        name: name.slice(0, MAX_NAME),
        brand: brandOf(hit.brands),
        restaurant: false,
        amount: { grams, text: null },
        kcal: Math.round((per100.kcal * grams) / 100),
        macros: {
          proteinG: round1((per100.proteinG * grams) / 100),
          carbsG: round1((per100.carbsG * grams) / 100),
          fatG: round1((per100.fatG * grams) / 100),
        },
        per100,
        servingG,
      },
    ];
  });
};
