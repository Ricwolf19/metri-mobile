import type { LocaleCode } from '@/lib/storage';
import { fold } from '@/lib/text';

import { GRAM_UNIT, tenth } from './amounts';
import { scale } from './diary';
import { foodTitle } from './food-log';
import type { NewEntry } from './food-log.repo';
import type { Food } from './foods';

/**
 * A meal described in words — "2 huevos revueltos, 1 tortilla de maíz y un café con leche",
 * "200 g chicken breast and a cup of rice" — read into DRAFT entries the lifter checks before
 * anything is written. Pure and offline (the keyboard's own microphone gives the voice). The foods
 * come through the add sheet's search and their household measures through `portions`, both
 * handed in (`MealTextCatalog`), so a bigger catalogue reads better with no change here and the
 * tests run on a fixture. Nothing is guessed silently: words that find no food come back
 * `unmatched`, and a match found on part of the words, or an amount its unit could not size, says
 * so (`notes`).
 */

/** A household measure: what a "taza", a "slice" or a bare count ("2 eggs": pieces) is. */
export type Measure =
  'cup' | 'tbsp' | 'tsp' | 'piece' | 'slice' | 'plate' | 'glass' | 'can' | 'scoop';

/** A measure a food is known by and what one weighs ("a cup of cooked rice: 158 g"). */
export type FoodPortion = { measure: Measure; grams: number };

type Metric = 'g' | 'kg' | 'ml' | 'l' | 'oz' | 'lb';

/** A unit said in the text; `serving` is the food's own. */
type SaidUnit = Metric | Measure | 'serving';

/** How much was said: a count (null when none was) and its unit (null for a bare count). */
type Quantity = { count: number | null; unit: SaidUnit | null };

/** What a draft logs, and how it was worked out. */
export type DraftAmount =
  | { by: 'grams'; grams: number }
  | { by: 'serving'; count: number; grams: number }
  | { by: 'measure'; measure: Measure; count: number; grams: number };

/**
 * Why a draft is worth a second look: only part of its words found the food (`partial`), or its
 * unit has no size for that food and the food's serving stood in (`unit`).
 */
export type DraftNote = 'partial' | 'unit';

type ItemBase = {
  /** One per item, from its words and how many items before it read the same. */
  key: string;
  /** The same for the words looked up: a food picked for it survives a changed amount. */
  foodKey: string;
  /** The words as written ("2 huevos revueltos"). */
  text: string;
  /** The words looked up, as written: what a search for it opens on. */
  query: string;
  quantity: Quantity;
};

export type MatchedItem = ItemBase & {
  kind: 'matched';
  food: Food;
  amount: DraftAmount;
  confidence: 'high' | 'low';
  notes: DraftNote[];
  /** The next best foods, at most three. */
  alternatives: Food[];
};

type UnmatchedItem = ItemBase & { kind: 'unmatched' };

export type MealTextItem = MatchedItem | UnmatchedItem;

/** What the parser reads foods through — the add sheet's own search, never the data file. */
export type MealTextCatalog = {
  /** Ranked foods whose names hold every word of the query, best first (`searchFoods`). */
  search: (query: string) => readonly Food[];
  /** The household measures a food is known by; empty when the catalogue has none. */
  portions: (food: Food) => readonly FoodPortion[];
  /**
   * The app's language, for the one call it decides: which end of a phrase names the food when
   * only part of it is known — "huevos revueltos" leads with it, "scrambled eggs" ends on it.
   */
  locale: LocaleCode;
};

/** A food picked for an item, or an amount typed for it, over what the words said. */
export type DraftChoice = { food?: Food; grams?: number };

type Token = { raw: string; key: string };

/** Words of a phrase that can find a food alone; longer runs only narrow it. */
const MAX_WINDOW = 4;
/** The search's best foods the ranking reorders: a draft needs one and three alternatives. */
const RANK_DEPTH = 40;

/** A word list written as one line. */
const wordsOf = (list: string): string[] => list.split(' ');

const lexicon = <T>(entries: readonly (readonly [T, string])[]): Map<string, T> =>
  new Map(entries.flatMap(([value, list]) => wordsOf(list).map((w) => [w, value] as const)));

// Keys are folded (lower case, no accents), as every token is. Maps, never object lookups: a
// word reading "constructor" finds nothing.
const UNITS = lexicon<SaidUnit>([
  ['g', 'g gr grs gm gms gramo gramos gram grams gramme grammes'],
  ['kg', 'kg kgs kilo kilos kilogramo kilogramos kilogram kilograms'],
  ['ml', 'ml mililitro mililitros milliliter milliliters millilitre millilitres'],
  ['l', 'l lt lts litro litros liter liters litre litres'],
  ['oz', 'oz onza onzas ounce ounces'],
  ['lb', 'lb lbs libra libras pound pounds'],
  ['cup', 'taza tazas tz cup cups'],
  ['tbsp', 'cucharada cucharadas cda cdas cuchara cucharas tbsp tbsps tablespoon tablespoons'],
  ['tsp', 'cucharadita cucharaditas cdita cditas tsp tsps teaspoon teaspoons'],
  ['piece', 'pieza piezas pz pzs pza pzas unidad unidades piece pieces pc pcs'],
  ['slice', 'rebanada rebanadas rodaja rodajas slice slices'],
  ['plate', 'plato platos tazon tazones plate plates bowl bowls'],
  ['glass', 'vaso vasos glass glasses'],
  ['can', 'lata latas can cans'],
  ['scoop', 'scoop scoops'],
  ['serving', 'porcion porciones racion raciones serving servings portion portions'],
]);

const GRAMS_PER = new Map<SaidUnit, number>([
  ['g', 1],
  ['kg', 1000],
  // A millilitre weighs a gram: true of water, close for milk, juice and drinks.
  ['ml', 1],
  ['l', 1000],
  ['oz', 28.35],
  ['lb', 453.59],
]);

/** A household measure, not a weight, a volume or the food's own serving. */
const isMeasure = (unit: SaidUnit): unit is Measure => !GRAMS_PER.has(unit) && unit !== 'serving';

/** Words that are amounts; in a row they multiply ("media docena" 6, "half a" 0.5, "un par" 2). */
const NUMBER_WORDS = lexicon<number>([
  [1, 'un una uno a an one'],
  [2, 'dos two par couple'],
  [3, 'tres three'],
  [4, 'cuatro four'],
  [5, 'cinco five'],
  [6, 'seis six'],
  [7, 'siete seven'],
  [8, 'ocho eight'],
  [9, 'nueve nine'],
  [10, 'diez ten'],
  [11, 'once eleven'],
  [12, 'doce twelve docena dozen'],
  [15, 'quince fifteen'],
  [20, 'veinte twenty'],
  [0.5, 'medio media half'],
  [0.25, 'cuarto cuartos quarter quarters'],
]);

/** Articles count only where an item starts: "pollo a la plancha" is one food. */
const ARTICLES = new Set(['a', 'an']);

/** Joins between foods — unless the catalogue names the whole phrase ("café con leche"). */
const CONJUNCTIONS = new Set(wordsOf('y e and con with plus'));
/** Joins that may add a fraction to an amount ("dos y medio", "a cup and a half"). */
const AND = new Set(wordsOf('y e and'));
/** The "of" between an amount and its food ("taza de arroz", "cup of rice"). */
const LINKS = new Set(wordsOf('de del of'));

/** Words that are no food: dropped from the looking up, kept in the text. */
const STOP = new Set(
  wordsOf(
    'de del la el los las lo al en a unos unas mi mis su sus poco poquito tantito algo ' +
      'of the an some my little bit x to in on',
  ),
);

/** Said before the food, and skipped there: "Comí 2 huevos", "For breakfast I had…". */
const FILLER = new Set(
  wordsOf(
    'comi desayune almorce cene merende tome bebi me yo hoy tambien ademas luego despues ya ' +
      'para desayuno almuerzo comida cena merienda colacion ' +
      'i ate had drank eaten also then just today for breakfast lunch dinner snack',
  ),
);

/** A food as bought rather than as eaten: a described meal means the cooked one unless it says. */
const RAW = /\b(raw|dry|uncooked|crud[oa]s?|en seco)\b/;
const SAID_RAW = new Set(wordsOf('raw dry uncooked crudo cruda crudos crudas seco seca'));

/** Sizes a catalogue's household portion is named by when it names no measure ("1 large"). */
const SIZES = new Set(
  wordsOf(
    'small medium large extra jumbo whole chico chica pequeno pequena mediano mediana grande ' +
      'entero entera',
  ),
);

const NUMERIC = /^\d+(?:[.,]\d+)?$/;
const THOUSANDS = /^[1-9]\d{0,2}[.,]\d{3}$/;
const FRACTION = /^(\d+)\/(\d+)$/;
const TIMES = /^[x×](\d+)$/;
const LETTERS = 'A-Za-zÀ-ÖØ-öø-ÿĀ-ž';
const TOKEN = new RegExp(
  `\\d+(?:[.,]\\d+)?(?:/\\d+)?%?|[xX×]\\d+|[${LETTERS}]+(?:['’-][${LETTERS}]+)*%?`,
  'g',
);
const GLYPH_FRACTIONS = new Map(
  Object.entries({ '½': '1/2', '¼': '1/4', '¾': '3/4', '⅓': '1/3', '⅔': '2/3', '⅛': '1/8' }),
);

const tokenize = (text: string): Token[] =>
  (text.replace(/[½¼¾⅓⅔⅛]/g, (c) => ` ${GLYPH_FRACTIONS.get(c)}`).match(TOKEN) ?? []).map(
    (raw) => ({ raw, key: fold(raw) }),
  );

/**
 * The text cut where one food surely ends: a comma or full stop (never one inside "1,5"), a
 * semicolon, a colon, a new line, "+", "&". The words "y", "and", "con" cut later, unless the
 * catalogue names the phrase whole.
 */
const chunks = (text: string): string[] => {
  const out: string[] = [];
  let current = '';
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    const decimal =
      (c === ',' || c === '.') && /\d/.test(text[i - 1] ?? '') && /\d/.test(text[i + 1] ?? '');
    if (!decimal && /[,.;:\n+&•]/.test(c)) {
      out.push(current);
      current = '';
    } else current += c;
  }
  out.push(current);
  return out;
};

/** A plural down to the stem every form of the word holds: "huevos" finds "Huevo entero". */
const stem = (word: string): string => {
  if (/\d/.test(word)) return word;
  if (word.length > 4 && word.endsWith('es')) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith('s') && !word.endsWith('ss')) return word.slice(0, -1);
  return word;
};

const numberOf = (token: Token | undefined): number | null => {
  if (!token) return null;
  if (NUMERIC.test(token.key)) {
    // Three digits after the mark group thousands ("1,500 ml" in Mexico, "1.500" in Spain); any
    // other count is a decimal ("1,5", "0.25").
    const n = THOUSANDS.test(token.key)
      ? Number(token.key.replace(/[.,]/, ''))
      : Number(token.key.replace(',', '.'));
    return Number.isFinite(n) && n > 0 ? n : null;
  }
  const f = FRACTION.exec(token.key);
  if (!f) return null;
  const n = Number(f[1]) / Number(f[2]);
  return Number.isFinite(n) && n > 0 ? n : null;
};

/** An amount at `i`: digits ("2", "1,5", "1/2", "1 1/2") or words, multiplied ("media docena"). */
const readCount = (tokens: Token[], i: number): { value: number; next: number } | null => {
  const n = numberOf(tokens[i]);
  if (n != null) {
    const mixed = !FRACTION.test(tokens[i].key) && FRACTION.test(tokens[i + 1]?.key ?? '');
    const part = mixed ? numberOf(tokens[i + 1]) : null;
    return part != null ? { value: n + part, next: i + 2 } : { value: n, next: i + 1 };
  }
  let value = 1;
  let next = i;
  for (; next < tokens.length; next++) {
    const word = NUMBER_WORDS.get(tokens[next].key);
    if (word == null) break;
    value *= word;
  }
  return next > i ? { value, next } : null;
};

/** "… y medio", "… and a half": a fraction added to the amount before it. */
const readHalf = (tokens: Token[], i: number): { value: number; next: number } | null => {
  if (!AND.has(tokens[i]?.key ?? '')) return null;
  const c = readCount(tokens, i + 1);
  return c && c.value < 1 ? c : null;
};

/** Part of an amount: a number, a number word, a unit, an "x". */
const amountWord = (t: Token): boolean =>
  numberOf(t) != null ||
  NUMBER_WORDS.has(t.key) ||
  UNITS.has(t.key) ||
  t.key === 'x' ||
  t.key === '×';

/** "y" in "dos y medio", "and" in "a cup and a half": part of the amount, never a join. */
const addsFraction = (tokens: Token[], k: number): boolean =>
  k > 0 && amountWord(tokens[k - 1]) && readHalf(tokens, k) != null;

/** A new item's amount at `k`, mid-phrase: digits or a number word, never an article. */
const opensAmount = (tokens: Token[], k: number): boolean =>
  numberOf(tokens[k]) != null || (NUMBER_WORDS.has(tokens[k].key) && !ARTICLES.has(tokens[k].key));

const contentOf = (tokens: readonly Token[]): Token[] =>
  tokens.filter(
    (t) => t.key.length > 1 && !STOP.has(t.key) && !CONJUNCTIONS.has(t.key) && !FILLER.has(t.key),
  );

type Parsed = { tokens: Token[]; quantity: Quantity; food: Token[] };

/** One item's words: its amount (before the food, or after it: "pollo 200 g") and the food. */
const parseItem = (said: Token[]): Parsed => {
  let start = 0;
  while (
    start < said.length &&
    (FILLER.has(said[start].key) ||
      CONJUNCTIONS.has(said[start].key) ||
      (STOP.has(said[start].key) && !NUMBER_WORDS.has(said[start].key)))
  )
    start++;
  const tokens = said.slice(start);
  let at = 0;
  let count: number | null = null;
  let unit: SaidUnit | null = null;

  const head = readCount(tokens, 0);
  if (head) {
    count = head.value;
    at = head.next;
    const half = readHalf(tokens, at);
    if (half) {
      count += half.value;
      at = half.next;
    }
    // "un cuarto de kilo", "a quarter of a pound": the "of" sits before the unit.
    if (LINKS.has(tokens[at]?.key ?? '')) {
      const article = ARTICLES.has(tokens[at + 1]?.key ?? '') ? 1 : 0;
      if (UNITS.has(tokens[at + 1 + article]?.key ?? '')) at += 1 + article;
    }
  }
  const named = UNITS.get(tokens[at]?.key ?? '');
  if (named) {
    unit = named;
    at++;
    const half = readHalf(tokens, at);
    if (half) {
      count = (count ?? 1) + half.value;
      at = half.next;
    }
  }
  if ((count != null || unit != null) && LINKS.has(tokens[at]?.key ?? '')) at++;
  let food = tokens.slice(at);

  if (count == null && unit == null && food.length > 1) {
    const last = food[food.length - 1];
    const before = food[food.length - 2];
    const times = TIMES.exec(last.key);
    const n = numberOf(before);
    if (times) {
      count = Number(times[1]) || null;
      food = food.slice(0, -1);
    } else if (food.length > 2 && (before.key === 'x' || before.key === '×') && numberOf(last)) {
      count = numberOf(last);
      food = food.slice(0, -2);
    } else if (food.length > 2 && n != null && UNITS.has(last.key)) {
      count = n;
      unit = UNITS.get(last.key) ?? null;
      food = food.slice(0, -2);
    }
  }
  return { tokens, quantity: { count, unit }, food };
};

/** The words as the search takes them: stemmed, so a plural finds the singular. */
const queryOf = (tokens: readonly Token[]): string => tokens.map((t) => stem(t.key)).join(' ');

const escape = (s: string): string => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');

/**
 * A food word as a name holds it: the word or its plural, whole ("huevo" in "Huevos", "tomates" in
 * "Tomate"), never the start of a longer word ("agua" is not "Aguacate", "té" not "Tempeh").
 */
const wordPattern = (t: Token): string => `${escape(stem(t.key))}(?:e|s|es)?(?![a-z])`;

/** The phrase in the order it was said, word after word, as a name must hold it to be "named". */
const phraseIn = (tokens: readonly Token[]): RegExp =>
  new RegExp(
    `(^|[^a-z0-9])${tokens
      .map((t) => (STOP.has(t.key) || CONJUNCTIONS.has(t.key) ? escape(t.key) : wordPattern(t)))
      .join('[^a-z0-9]+')}`,
  );

/**
 * Whether a food's name — or its name in the other language, which the search reads too — holds
 * every food word said, each whole, in any order. A match that does not ("sal" finding "Salsa")
 * is only the closest the search had, and the draft says so.
 */
const holdsWords = (food: Food, words: readonly Token[]): boolean =>
  [food.name, food.alt ?? ''].some((name) => {
    const folded = fold(name);
    return words.every((t) => new RegExp(`(^|[^a-z0-9])${wordPattern(t)}`).test(folded));
  });

const isRaw = (food: Food): boolean => RAW.test(fold(food.name));

/**
 * The foods as eaten first: "arroz" is the cooked rice, "pasta" the cooked pasta, unless the words
 * say raw or dry. Only a cooked twin of the same food moves up ("Arroz blanco, cocido" over
 * "Arroz blanco, crudo"); "Salmón, crudo" keeps its place over "Salmón ahumado".
 */
const asEaten = (hits: readonly Food[]): Food[] => {
  const out = [...hits];
  const title = (f: Food) => fold(foodTitle(f.name).name);
  for (let i = 0; i < out.length; i++) {
    if (!isRaw(out[i])) continue;
    const base = title(out[i]);
    const j = out.findIndex((f, k) => k > i && !isRaw(f) && title(f) === base);
    if (j > i) out.splice(i, 0, ...out.splice(j, 1));
  }
  return out;
};

/** A name's words before its variant ("Egg" of "Egg, whole"), as the search takes them. */
const titleOf = (food: Food): string =>
  fold(foodTitle(food.name).name)
    .split(/[^a-z0-9%]+/)
    .filter((w) => w && !STOP.has(w))
    .map(stem)
    .join(' ');

/** A name holding a join is a dish ("Arroz con leche", "Macaroni and cheese"). */
const DISH = /(^|[^a-z])(con|with|and|y)([^a-z]|$)/;

/**
 * The best food first: the name that holds the words in the order said ("café con leche"), then
 * the one that IS them ("Egg, whole" for "eggs", before "Egg white"), a dish last when no join
 * was said ("arroz" is rice, not "Arroz con leche"), then as eaten — each step keeping the
 * search's own order within it.
 */
const rank = (hits: readonly Food[], words: readonly Token[], rawSaid: boolean): Food[] => {
  const phrase = phraseIn(words);
  const said = queryOf(contentOf(words));
  const joinSaid = words.some((t) => CONJUNCTIONS.has(t.key));
  const score = (food: Food): number => {
    const name = fold(food.name);
    return (
      (phrase.test(name) ? 0 : 4) +
      (titleOf(food) === said ? 0 : 2) +
      (!joinSaid && DISH.test(name) ? 1 : 0)
    );
  };
  const ordered = hits
    .slice(0, RANK_DEPTH)
    .map((food, i) => ({ food, i, score: score(food) }))
    .sort((a, b) => a.score - b.score || a.i - b.i)
    .map(({ food }) => food);
  return rawSaid ? ordered : asEaten(ordered);
};

type Found = { hits: Food[]; words: Token[]; partial: boolean; others: Food[] };

const lookUp = (
  food: readonly Token[],
  search: (q: string) => readonly Food[],
  locale: LocaleCode,
): Found | null => {
  const content = contentOf(food);
  if (!content.length) return null;
  const rawSaid = food.some((t) => SAID_RAW.has(t.key));
  // Every word, the small ones too ("tortilla de maíz" IS a name), then the food words alone.
  const whole = search(queryOf(food));
  const hits = whole.length ? whole : search(queryOf(content));
  if (hits.length) {
    const ranked = rank(hits, food, rawSaid);
    // Words found only inside longer ones ("agua" in "Aguacate") are a closest match: said so.
    return { hits: ranked, words: content, partial: !holdsWords(ranked[0], content), others: [] };
  }
  // Part of it: the longest run of words that names a food ("huevos" of "huevos revueltos").
  for (let len = Math.min(content.length - 1, MAX_WINDOW); len >= 1; len--) {
    const found: { words: Token[]; hits: readonly Food[] }[] = [];
    for (let s = 0; s + len <= content.length; s++) {
      const words = content.slice(s, s + len);
      const run = search(queryOf(words));
      if (run.length) found.push({ words, hits: run });
    }
    if (!found.length) continue;
    // Spanish names the food first, English last.
    const pick = locale === 'en' ? found[found.length - 1] : found[0];
    return {
      hits: rank(pick.hits, pick.words, rawSaid),
      words: pick.words,
      partial: true,
      others: found.filter((f) => f !== pick).map((f) => f.hits[0]),
    };
  }
  return null;
};

/** Whether the catalogue names these words whole, in this order ("café con leche"). */
const namesPhrase = (words: Token[], search: (q: string) => readonly Food[]): boolean => {
  const { food } = parseItem(words);
  if (!contentOf(food).length) return false;
  const phrase = phraseIn(food);
  return search(queryOf(food)).some((f) => phrase.test(fold(f.name)));
};

/** Mid-phrase, a new amount opens a new item: dictation drops commas ("2 huevos una tortilla"). */
const splitAtAmounts = (tokens: Token[]): Token[][] => {
  const out: Token[][] = [];
  let start = 0;
  for (let k = 1; k < tokens.length; k++) {
    if (!opensAmount(tokens, k) || amountWord(tokens[k - 1]) || addsFraction(tokens, k - 1))
      continue;
    // "pollo 200 g": an amount with no food after it closes the item instead.
    if (!contentOf(parseItem(tokens.slice(k)).food).length) continue;
    out.push(tokens.slice(start, k));
    start = k;
  }
  out.push(tokens.slice(start));
  return out;
};

/** One chunk's items: cut at the joins, joined back where the catalogue names the phrase. */
const itemsOf = (tokens: Token[], search: (q: string) => readonly Food[]): Token[][] => {
  const parts: Token[][] = [[]];
  const joins: Token[] = [];
  tokens.forEach((t, k) => {
    const part = parts[parts.length - 1];
    if (CONJUNCTIONS.has(t.key) && part.length && !addsFraction(tokens, k)) {
      joins.push(t);
      parts.push([]);
    } else part.push(t);
  });
  const opens = (p: Token[]) => !p.length || opensAmount(p, 0) || ARTICLES.has(p[0].key);
  const span = (i: number, j: number): Token[] =>
    parts.slice(i, j + 1).flatMap((p, n) => (n === 0 ? p : [joins[i + n - 1], ...p]));
  const out: Token[][] = [];
  for (let i = 0; i < parts.length;) {
    let j = parts.length - 1;
    // The longest run the catalogue names; a part with its own amount is its own food.
    for (; j > i; j--) {
      if (parts.slice(i + 1, j + 1).some(opens)) continue;
      if (namesPhrase(span(i, j), search)) break;
    }
    out.push(span(i, j));
    i = j + 1;
  }
  return out.flatMap(splitAtAmounts);
};

/**
 * What an amount said means for a food: grams as said (kilos, ml as grams, ounces, pounds); a
 * measure of the food's own ("una taza" of rice); a bare count as its pieces, else its servings; a
 * measure the food has no size for, its serving — `guessed`, so the draft says so.
 */
const resolveAmount = (
  food: Food,
  quantity: Quantity,
  portions: readonly FoodPortion[],
): { amount: DraftAmount; guessed: boolean } => {
  const count = quantity.count ?? 1;
  const serving = food.servingG > 0 ? food.servingG : 100;
  const unit = quantity.unit;
  const perUnit = unit ? GRAMS_PER.get(unit) : undefined;
  if (perUnit != null) {
    return { amount: { by: 'grams', grams: tenth(count * perUnit) }, guessed: false };
  }
  // No unit: so many of the food, a piece of it when it comes in pieces ("2 huevos", "aguacate").
  const measure: Measure | null = unit == null ? 'piece' : isMeasure(unit) ? unit : null;
  const portion = measure ? portions.find((p) => p.measure === measure && p.grams > 0) : undefined;
  if (measure && portion) {
    return {
      amount: { by: 'measure', measure, count, grams: tenth(count * portion.grams) },
      guessed: false,
    };
  }
  return {
    amount: { by: 'serving', count, grams: tenth(count * serving) },
    guessed: unit != null && unit !== 'serving',
  };
};

const matched = (
  base: ItemBase,
  food: Food,
  portions: readonly FoodPortion[],
  partial: boolean,
  alternatives: Food[],
): MatchedItem => {
  const { amount, guessed } = resolveAmount(food, base.quantity, portions);
  const notes: DraftNote[] = [
    ...(partial ? ['partial' as const] : []),
    ...(guessed ? ['unit' as const] : []),
  ];
  return {
    ...base,
    kind: 'matched',
    food,
    amount,
    notes,
    confidence: notes.length ? 'low' : 'high',
    alternatives,
  };
};

const occurrence = (seen: Map<string, number>, key: string): string => {
  const n = seen.get(key) ?? 0;
  seen.set(key, n + 1);
  return `${key}#${n}`;
};

/** The meal described in `text`, one draft per food, in the order said. */
export const parseMealText = (text: string, catalog: MealTextCatalog): MealTextItem[] => {
  const cache = new Map<string, readonly Food[]>();
  const search = (q: string): readonly Food[] => {
    let hits = cache.get(q);
    if (!hits) {
      hits = catalog.search(q);
      cache.set(q, hits);
    }
    return hits;
  };

  const parsed: Parsed[] = [];
  for (const chunk of chunks(text)) {
    for (const words of itemsOf(tokenize(chunk), search)) {
      const item = parseItem(words);
      const prev = parsed[parsed.length - 1];
      if (contentOf(item.food).length) parsed.push(item);
      // "pollo, 200 g": an amount on its own is the food's before it, when that one had none.
      else if (
        prev &&
        prev.quantity.count == null &&
        prev.quantity.unit == null &&
        (item.quantity.count != null || item.quantity.unit != null)
      ) {
        parsed[parsed.length - 1] = {
          ...prev,
          tokens: [...prev.tokens, ...item.tokens],
          quantity: item.quantity,
        };
      }
    }
  }

  const keys = new Map<string, number>();
  const foodKeys = new Map<string, number>();
  return parsed.map(({ tokens, quantity, food }) => {
    const found = lookUp(food, search, catalog.locale);
    const words = found?.words ?? contentOf(food);
    const query = words.map((t) => t.raw).join(' ');
    const base: ItemBase = {
      key: occurrence(keys, tokens.map((t) => t.key).join(' ')),
      foodKey: occurrence(
        foodKeys,
        contentOf(food)
          .map((t) => t.key)
          .join(' '),
      ),
      text: tokens.map((t) => t.raw).join(' '),
      query,
      quantity,
    };
    if (!found) return { ...base, kind: 'unmatched' };
    const [best, ...rest] = found.hits;
    const alternatives = [...rest, ...found.others]
      .filter((f, i, all) => f.id !== best.id && all.findIndex((g) => g.id === f.id) === i)
      .slice(0, 3);
    return matched(base, best, catalog.portions(best), found.partial, alternatives);
  });
};

/**
 * An item as the lifter left it: a food they picked (its amount worked out again from the words,
 * the match no longer partial) and an amount they typed (grams, no longer a guess).
 */
export const applyChoice = (
  item: MealTextItem,
  choice: DraftChoice | undefined,
  portions: (food: Food) => readonly FoodPortion[],
): MealTextItem => {
  if (!choice) return item;
  let next = item;
  const picked = choice.food;
  if (picked) {
    const before = item.kind === 'matched' ? [item.food, ...item.alternatives] : [];
    next = matched(
      item,
      picked,
      portions(picked),
      false,
      before.filter((f) => f.id !== picked.id).slice(0, 3),
    );
  }
  if (next.kind === 'matched' && choice.grams != null && choice.grams > 0) {
    const notes = next.notes.filter((n) => n !== 'unit');
    next = {
      ...next,
      amount: { by: 'grams', grams: tenth(choice.grams) },
      notes,
      confidence: notes.length ? 'low' : 'high',
    };
  }
  return next;
};

/** What the matched drafts write: one diary entry each, a snapshot of its food at its grams. */
export const draftEntries = (items: readonly MealTextItem[]): Omit<NewEntry, 'date' | 'meal'>[] =>
  items.flatMap((item) =>
    item.kind === 'matched' && item.amount.grams > 0
      ? [
          {
            foodId: item.food.id,
            name: item.food.name,
            grams: item.amount.grams,
            unitG: unitSaid(item.food, item.amount),
            ...scale(item.food, item.amount.grams),
          },
        ]
      : [],
  );

/**
 * The unit a draft's amount was said in (`amounts.ts`), so "2 huevos" joins the eggs a + logged
 * one at a time: grams for a weight; for a count, the food's own unit that many of make the
 * grams — a household portion for a measure, else its serving — never a weight worked out.
 */
const unitSaid = (food: Food, amount: DraftAmount): number => {
  if (amount.by === 'grams') return GRAM_UNIT;
  const portions = amount.by === 'measure' ? (food.portions ?? []).map((p) => p.grams) : [];
  const unit = [...portions, food.servingG].find(
    (g) => g > 0 && tenth(amount.count * g) === amount.grams,
  );
  return unit ?? GRAM_UNIT;
};

/** Typed words as the search takes them (stemmed): the swap sheet's search, plurals and all. */
export const lookupQuery = (text: string): string => queryOf(tokenize(text));

/**
 * The measure a household portion's words name ("1 cup", "1 taza", "2 slices", "1 large"), for
 * the catalogue's portions to reach `portions`: a size alone ("1 large", "1 mediano") is a piece.
 */
export const measureOf = (label: string): Measure | null => {
  const tokens = tokenize(label);
  for (const t of tokens) {
    const unit = UNITS.get(t.key);
    if (unit && isMeasure(unit)) return unit;
  }
  return tokens.some((t) => SIZES.has(t.key)) ? 'piece' : null;
};

/** How many of a measure a portion's words weigh: "1/2 cup" 0.5, "2 slices" 2, "1 large" 1. */
const portionCount = (text: string): number => {
  const m = /^\s*(?:(\d+)\s*\/\s*(\d+)|(\d+(?:[.,]\d+)?))/.exec(text);
  if (!m) return 1;
  const n = m[1] ? Number(m[1]) / Number(m[2]) : Number((m[3] ?? '1').replace(',', '.'));
  return n > 0 ? n : 1;
};

/**
 * A food's household portions as the parser reads them: one measure each, in grams for ONE of
 * it ("2 slices (56 g)" is a slice of 28 g), lightest first as the catalogue lists them. A
 * portion whose words name no measure ("1 serving") is left out: a count falls back to it.
 */
export const portionsOfFood = (food: Pick<Food, 'portions'>): readonly FoodPortion[] =>
  (food.portions ?? []).flatMap((p) => {
    const measure = measureOf(p.text);
    return measure && p.grams > 0 ? [{ measure, grams: p.grams / portionCount(p.text) }] : [];
  });
