import type { CustomFood, DayMarkKind, DayMarkStatus, Meal } from '@/db/schema';
import { validateImport } from '@/features/plan/validate-import';
import { listSeparator, type NumberStyle } from '@/lib/number-format';
import { fold, nameKey } from '@/lib/text';

import { GRAM_UNIT, sameWeight } from './amounts';
import { canonicalCode } from './barcode';
import { catalogFoodNamed, isCatalogId } from './catalog';
import { copyBounds } from './copy-days';
import { canMark } from './day-marks';
import { scale } from './diary';
import {
  columnOf,
  headerKey,
  readCsv,
  REQUIRED_COLUMNS,
  WATER_COLUMNS,
  type FoodCsvColumn,
} from './food-csv';
import type { Per100 } from './foods';
import { packagedProductById } from './packaged';
import { RECIPE_LIMIT } from './recipe';
import { MAX_WATER_ML } from './water';

/**
 * A food history file, from its text to what an import would write — pure, so the
 * Nutrition tab (and anything that later helps a lifter fill one) reads every file
 * the same way. Three shapes come in: the CSV (`food-csv.ts`), a plain JSON list of
 * entries with the CSV's keys (what an assistant writes most easily), and a metri
 * export (any version `validateImport` accepts: a full backup or the diary's own
 * file), of which only the food tables are read.
 *
 * Every row is untrusted: a real day no later than a copy may land (a month ahead,
 * `copyBounds`: one's own planned days come back), a known meal, a name, and
 * finite numbers under caps no real diary reaches. A row that fails is named by
 * its number, never imported, never fatal to the rest.
 *
 * Water comes in the same files: a row whose `water_ml` holds an amount and that names no
 * food (or names water itself) and no energy is one drink; a row that fills both a food's
 * calories and `water_ml` cannot be read, since it would be one or the other by a guess.
 *
 * A fourth shape brings the lifter's own foods and recipes (2026-12-02, `FOODS_FILE_VERSION`):
 * `{ "metri": "foods", "version": 1, "foods": [...], "recipes": [...] }`, what the "foods and
 * recipes" prompt (`foods-prompt.ts`) has an assistant write from a recipe or a list of
 * products. A food is per 100 g with its serving (`kcal_100g`, `protein_100g`, `carbs_100g`,
 * `fat_100g`, `fiber_100g`, `serving_g`); a recipe is its `name`, `servings`, an optional
 * `cooked_g` and its `ingredients`. An ingredient is a `food` and ONE amount — `grams`, or a
 * `count` of a unit weighing `unit_g` ("5 tortillas of 30 g") — and its values, per 100 g like a
 * food's, as totals of that amount (the CSV's keys), or left out when the file's own `foods` or
 * the catalogue has that name. This shape UPDATES what the lifter has (`upsert`): a food or a
 * recipe with the same `id`, else the same name, takes the file's values, the rest is added, and
 * what the file leaves out stays. So `foods-export.ts` writes it, a lifter or an assistant edits
 * it, and the same file twice changes nothing.
 *
 * A metri export (v12) also carries the day marks (`dayMarks`, `day-marks.ts`): a day's food or
 * water marked unknown, or its food fasted, on a real day no later than today.
 */

/** The foods and recipes file this build reads; a higher `version` is a newer metri's. */
export const FOODS_FILE_VERSION = 1;

/** Past these, a row is a broken file rather than a big meal. */
const LIMIT = {
  name: 120,
  grams: 10_000,
  kcal: 10_000,
  macro: 1_000,
  waterMl: MAX_WATER_ML,
} as const;

/** No diary predates it: an earlier year is a typo ("0026-03-02"), not history. */
const FIRST_YEAR = 1900;

export type FoodEntry = {
  /** Its place in the file, 1-based: the spreadsheet's row (header = 1), or the entry's
   * place in a JSON list. What the review names when a row cannot be read. */
  row: number;
  date: string;
  meal: Meal;
  name: string;
  /** NULL when the file gives none, like a quick add. */
  grams: number | null;
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  /** A metri export's link — a catalogue slug or one of the file's own foods; null
   * otherwise, so the entry is a snapshot like a quick add. */
  foodId: string | null;
  /** The unit its amount was counted in (`food_logs.unit_g`), from a metri export only:
   * anything else reads its unit from the weight, as a row from before units does. */
  unitG?: number | null;
};

/** One of the lifter's own foods, as a metri export carries it (per 100 g). */
export type FileFood = Pick<
  CustomFood,
  'id' | 'name' | 'kcal' | 'proteinG' | 'carbsG' | 'fatG' | 'fiberG' | 'servingG'
> & {
  /** The foods file's own `id` for it: the lifter's food it updates, when it is one. */
  ref?: string;
};

/** One drink, as `water_logs` stores it. */
export type WaterEntry = {
  /** Its place in the file, as a food entry's. */
  row: number;
  date: string;
  /** Whole millilitres. */
  ml: number;
};

/** A package code on one of the file's own foods (a metri export's `foodBarcodes`, v10). */
type FileCode = { code: string; foodId: string };

/** A food of a recipe or a saved meal as a file carries it: its totals at its amount. */
export type FileLine = Omit<FoodEntry, 'row' | 'date' | 'meal'> & {
  /** The foods file's own `food_id` for it, resolved against what the lifter has. */
  ref?: string;
};

/** A recipe as a file carries it: every ingredient weighed. */
export type FileRecipe = {
  /** Its place in the file, as an entry's. */
  row: number;
  name: string;
  servings: number;
  cookedG: number | null;
  /** The file's own food it was logged through (an export's); null to make one. */
  foodId: string | null;
  items: (FileLine & { grams: number })[];
  /** The foods file's own `id` for it: the lifter's recipe it updates, when it is one. */
  ref?: string;
};

/** A saved meal as a metri export carries it. */
export type FileSavedMeal = { row: number; name: string; items: FileLine[] };

/** A day's mark as a metri export carries it (v12). */
export type FileMark = { row: number; date: string; kind: DayMarkKind; status: DayMarkStatus };

export type FoodFile = {
  entries: FoodEntry[];
  /** Rows that hold something but cannot be read, by number. */
  invalidRows: number[];
  foods: FileFood[];
  water: WaterEntry[];
  /** Only a metri export carries them; absent reads as none. */
  codes?: FileCode[];
  recipes: FileRecipe[];
  meals: FileSavedMeal[];
  /** Starred foods: catalogue slugs or the file's own foods' ids. */
  favorites: string[];
  /** Only a metri export carries them (v12); absent reads as none. */
  marks?: FileMark[];
  /** The foods and recipes file: what the lifter already has by that id or name is updated. */
  upsert?: boolean;
};

export type FoodRead =
  { ok: true; file: FoodFile } | { ok: false; reason: 'unreadable' | 'columns' | 'version' };

// English and Spanish, folded — the app's own labels and the usual synonyms. A Map: a cell
// reading `constructor` must not find Object's own.
const MEAL_WORDS = new Map<string, Meal>([
  ['breakfast', 'breakfast'],
  ['desayuno', 'breakfast'],
  ['lunch', 'lunch'],
  ['comida', 'lunch'],
  ['almuerzo', 'lunch'],
  ['dinner', 'dinner'],
  ['supper', 'dinner'],
  ['cena', 'dinner'],
  ['snack', 'snack'],
  ['snacks', 'snack'],
  ['colacion', 'snack'],
  ['colaciones', 'snack'],
  ['merienda', 'snack'],
  ['tentempie', 'snack'],
  ['refrigerio', 'snack'],
  ['other', 'other'],
  ['others', 'other'],
  ['otro', 'other'],
  ['otros', 'other'],
  ['otra', 'other'],
  ['otras', 'other'],
]);

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * A real calendar day as 'YYYY-MM-DD', no later than the last day a copy may land on from
 * `today` (`copyBounds`): a diary copied ahead exports its planned days, and its round trip must
 * not read them as unreadable rows. Null otherwise.
 */
const dayOf = (raw: unknown, today: string): string | null => {
  if (typeof raw !== 'string') return null;
  const key = raw.trim();
  const m = DAY.exec(key);
  if (!m) return null;
  const [y, month, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const day = new Date(Date.UTC(y, month - 1, d));
  const real = day.getUTCFullYear() === y && day.getUTCMonth() === month - 1;
  const last = copyBounds(today).to;
  return real && day.getUTCDate() === d && y >= FIRST_YEAR && key <= last ? key : null;
};

/**
 * A number as a spreadsheet writes it: `12.5`, or `12,5` from a decimal-comma locale;
 * with both marks the last one is the decimal ("1.250,5", "1,250.5"). Absent → null;
 * anything else (text, a sign, an exponent) → NaN.
 */
const amount = (raw: unknown): number | null => {
  if (raw == null) return null;
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : NaN;
  if (typeof raw !== 'string') return NaN;
  let s = raw.trim();
  if (!s) return null;
  const dot = s.lastIndexOf('.');
  const comma = s.lastIndexOf(',');
  if (dot >= 0 && comma >= 0) {
    s = dot > comma ? s.replace(/,/g, '') : s.replace(/\./g, '').replace(',', '.');
  } else if (comma >= 0) s = s.replace(',', '.');
  return /^(\d+(\.\d*)?|\.\d+)$/.test(s) ? Number(s) : NaN;
};

const within = (n: number | null, max: number): n is number => n != null && n >= 0 && n <= max;

/** An export's unit (the grams one of it weighs, `amounts.ts`): kept on a weighed line while it
 * is a real weight, else none. */
const unitIn = (raw: unknown, grams: number | null): number | null =>
  grams != null && typeof raw === 'number' && raw >= 1 && raw <= LIMIT.grams ? raw : null;

const round1 = (n: number): number => Math.round(n * 10) / 10;

const nameOf = (raw: unknown): string | null => {
  if (typeof raw !== 'string') return null;
  const name = raw.trim().replace(/\s+/g, ' ');
  return name && name.length <= LIMIT.name ? name : null;
};

type RawEntry = Partial<Record<FoodCsvColumn, unknown>>;

/** A JSON object's keys read like the CSV's headers (`protein_g`, `proteína`, `proteinG`). */
const rawOf = (item: Record<string, unknown>): RawEntry => {
  const raw: RawEntry = {};
  for (const [key, value] of Object.entries(item)) {
    const column = columnOf(key);
    if (column && !(column in raw)) raw[column] = value;
  }
  return raw;
};

/** What was eaten, checked and stored the way a quick add would store it (kcal whole, the rest
 * to 0.1 g); null when anything present is wrong or a required value is missing. */
const toLine = (raw: RawEntry, foodId: string | null): FileLine | null => {
  const name = nameOf(raw.food);
  const kcal = amount(raw.kcal);
  const grams = amount(raw.grams);
  const [proteinG, carbsG, fatG, fiberG] = [raw.protein_g, raw.carbs_g, raw.fat_g, raw.fiber_g]
    .map((v) => amount(v) ?? 0)
    .map(round1);
  if (!name || !within(kcal, LIMIT.kcal)) return null;
  // Zero grams is no weight given; anything else must be a real amount.
  if (grams != null && grams !== 0 && !within(grams, LIMIT.grams)) return null;
  if (![proteinG, carbsG, fatG, fiberG].every((g) => within(g, LIMIT.macro))) return null;
  return {
    name,
    grams: (grams && round1(grams)) || null,
    kcal: Math.round(kcal),
    proteinG,
    carbsG,
    fatG,
    fiberG,
    foodId,
  };
};

/** One row: a real day, a known meal, and what was eaten. */
const toEntry = (
  raw: RawEntry,
  row: number,
  today: string,
  foodId: string | null,
): FoodEntry | null => {
  const date = dayOf(raw.date, today);
  const meal = typeof raw.meal === 'string' ? MEAL_WORDS.get(fold(raw.meal).trim()) : undefined;
  const line = toLine(raw, foodId);
  return date && meal && line ? { row, date, meal, ...line } : null;
};

/** What a water row may name as its food: nothing, or water itself. */
const WATER_NAMES = new Set(['water', 'agua']);

/** Holds a number other than zero — or something that is not a number at all. */
const someAmount = (v: unknown): boolean => {
  const n = amount(v);
  return n != null && n !== 0;
};

/**
 * A row's water: undefined when the row gives none (it is a food row), null when it gives
 * water but cannot be read as one drink — a food's calories beside it, a name other than
 * water, a day or an amount that does not hold.
 */
const toWater = (raw: RawEntry, row: number, today: string): WaterEntry | null | undefined => {
  // A zero is no water, as a zero macro is no macro: a spreadsheet (or an assistant) that
  // fills every food row's `water_ml` with 0 refused each of those foods as both.
  if (!someAmount(raw.water_ml)) return undefined;
  const name = typeof raw.food === 'string' ? fold(raw.food).trim() : '';
  const nutrients = [raw.kcal, raw.protein_g, raw.carbs_g, raw.fat_g, raw.fiber_g];
  if ((name && !WATER_NAMES.has(name)) || nutrients.some(someAmount)) return null;
  const date = dayOf(raw.date, today);
  const ml = amount(raw.water_ml);
  if (!date || ml == null || !(ml >= 1) || ml > LIMIT.waterMl) return null;
  return { row, date, ml: Math.round(ml) };
};

/** A day's mark: a real day no later than today (a mark is about a day lived), a kind and a
 * status it can carry (a fast is the food's alone); null otherwise. */
const toMark = (item: Record<string, unknown>, row: number, today: string): FileMark | null => {
  const date = dayOf(item.date, today);
  const { kind, status } = item;
  if (!date || date > today) return null;
  if (kind !== 'food' && kind !== 'water') return null;
  if (status !== 'unknown' && status !== 'fasted') return null;
  return canMark(kind, status) ? { row, date, kind, status } : null;
};

/** One row of a CSV or a plain list into the file: an entry, a drink, or a row that cannot be read. */
const addRow = (file: FoodFile, raw: RawEntry, row: number, today: string): void => {
  const water = toWater(raw, row, today);
  if (water) file.water.push(water);
  else if (water === null) file.invalidRows.push(row);
  else {
    const entry = toEntry(raw, row, today, null);
    if (entry) file.entries.push(entry);
    else file.invalidRows.push(row);
  }
};

const emptyFile = (): FoodFile => ({
  entries: [],
  invalidRows: [],
  foods: [],
  water: [],
  recipes: [],
  meals: [],
  favorites: [],
});

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const fromCsv = (text: string, today: string): FoodRead => {
  const records = readCsv(text);
  const isBlank = (fields: string[]) => fields.every((f) => f.trim() === '');
  const headerAt = records.findIndex((r) => !isBlank(r.fields));
  if (headerAt < 0) return { ok: true, file: emptyFile() };
  const columns = records[headerAt].fields.map(columnOf);
  const holds = (needed: readonly FoodCsvColumn[]) => needed.every((c) => columns.includes(c));
  if (!holds(REQUIRED_COLUMNS) && !holds(WATER_COLUMNS)) return { ok: false, reason: 'columns' };

  const file = emptyFile();
  for (const record of records.slice(headerAt + 1)) {
    if (isBlank(record.fields)) continue;
    const raw: RawEntry = {};
    columns.forEach((column, i) => {
      if (column && !(column in raw)) raw[column] = record.fields[i];
    });
    addRow(file, raw, record.row, today);
  }
  return { ok: true, file };
};

/** A plain list: each entry's keys read like the CSV's headers (`protein_g`, `proteína`, `proteinG`). */
const fromList = (items: unknown[], today: string): FoodFile => {
  const file = emptyFile();
  items.forEach((item, i) => {
    if (!isObject(item)) {
      file.invalidRows.push(i + 1);
      return;
    }
    addRow(file, rawOf(item), i + 1, today);
  });
  return file;
};

const toFood = (item: unknown): FileFood | null => {
  if (!isObject(item) || typeof item.id !== 'string' || !item.id) return null;
  const name = nameOf(item.name);
  const kcal = amount(item.kcal);
  const macros = [item.proteinG, item.carbsG, item.fatG, item.fiberG].map((v) => amount(v) ?? 0);
  const serving = amount(item.servingG);
  if (!name || !within(kcal, LIMIT.kcal) || !macros.every((g) => within(g, LIMIT.macro))) {
    return null;
  }
  if (serving != null && serving !== 0 && !within(serving, LIMIT.grams)) return null;
  const [proteinG, carbsG, fatG, fiberG] = macros;
  return { id: item.id, name, kcal, proteinG, carbsG, fatG, fiberG, servingG: serving || 100 };
};

/** The keys a food's serving goes by in the foods file. */
const SERVING_KEYS = new Set([
  'serving',
  'serving_g',
  'serving_size',
  'serving_size_g',
  'porcion',
  'porcion_g',
]);

/** A food of the foods file: per 100 g, its keys as a label says them (`kcal_100g`,
 * `protein_100g`…; a plain `kcal` reads the same), with its `serving_g`. */
const toFileFood = (item: unknown, row: number): FileFood | null => {
  if (!isObject(item)) return null;
  const per: RawEntry = {};
  let serving: unknown;
  for (const [key, value] of Object.entries(item)) {
    const k = headerKey(key).replace(PER_100, '');
    if (SERVING_KEYS.has(k)) serving ??= value;
    const column = columnOf(k);
    if (column && !(column in per)) per[column] = value;
  }
  const food = toFood({
    id: `file-food-${row}`,
    name: per.food,
    kcal: per.kcal,
    proteinG: per.protein_g,
    carbsG: per.carbs_g,
    fatG: per.fat_g,
    fiberG: per.fiber_g,
    servingG: serving,
  });
  return food && { ...food, ...refOf(item.id) };
};

const refOf = (id: unknown): { ref?: string } =>
  typeof id === 'string' && id.trim() ? { ref: id.trim() } : {};

/** An ingredient's two ways of saying its amount may differ by this much: a rounded weight. */
const AMOUNT_SLACK = 0.05;

/**
 * An ingredient's amount: `grams`, or a `count` of a unit of `unit_g` grams. Both said must agree;
 * a count whose unit nobody weighed is no amount.
 */
const amountOf = (raw: Record<string, unknown>): { grams: number; unitG: number | null } | null => {
  const [grams, count, each] = [raw.grams, raw.count, raw.unit_g].map(amount);
  if ([grams, count, each].some((n) => n != null && !(n > 0))) return null;
  if (count == null) return grams == null ? null : { grams, unitG: each };
  if (each == null) return grams == null ? null : { grams, unitG: round1(grams / count) };
  const counted = count * each;
  if (grams != null && Math.abs(counted - grams) > counted * AMOUNT_SLACK) return null;
  return { grams: counted, unitG: each };
};

const PER_100 = /_?(per_?)?100_?g$/;

/** An ingredient's values per 100 g, as a food's keys say them; null when it states none. */
const per100In = (raw: Record<string, unknown>): Per100 | null => {
  const per: RawEntry = {};
  for (const [key, value] of Object.entries(raw)) {
    const k = headerKey(key);
    const column = PER_100.test(k) ? columnOf(k.replace(PER_100, '')) : undefined;
    if (column && !(column in per)) per[column] = value;
  }
  if (per.kcal === undefined) return null;
  const [kcal, proteinG, carbsG, fatG, fiberG] = [
    per.kcal,
    per.protein_g,
    per.carbs_g,
    per.fat_g,
    per.fiber_g,
  ].map((v) => amount(v) ?? 0);
  return { kcal, proteinG, carbsG, fatG, fiberG };
};

/**
 * An ingredient of the foods file as the row a recipe reads: its amount in grams and the totals of
 * it, from its own totals, its own per 100 g, or the values of the food it names. Null when the
 * amount or the values cannot be told.
 */
const toIngredient = (
  raw: unknown,
  valuesOf: (name: string) => Per100 | null,
): Record<string, unknown> | null => {
  if (!isObject(raw)) return null;
  const at = amountOf(raw);
  if (!at) return null;
  const row = rawOf(raw);
  const base = { food: row.food, grams: at.grams, unitG: at.unitG, foodId: raw.food_id };
  if (row.kcal !== undefined) return { ...row, ...base };
  const per100 = per100In(raw) ?? (typeof row.food === 'string' ? valuesOf(row.food) : null);
  if (!per100) return null;
  const { kcal, ...macros } = per100;
  // The energy cap is a food's own: a dense label (or a wrong one the lifter kept) still comes back.
  if (!within(kcal, LIMIT.kcal)) return null;
  if (!Object.values(macros).every((v) => within(v, LIMIT.macro))) return null;
  const t = scale(per100, at.grams);
  return {
    ...base,
    kcal: t.kcal,
    protein_g: t.proteinG,
    carbs_g: t.carbsG,
    fat_g: t.fatG,
    fiber_g: t.fiberG,
  };
};

/** A link to a catalogue food, a scanned product the extract still lists (`off:<code>`) or one
 * of the file's own foods; anything else (a food deleted before the export) drops. */
const linkOf = (link: unknown, known: ReadonlySet<string>): string | null =>
  typeof link === 'string' &&
  (known.has(link) || isCatalogId(link) || packagedProductById(link) != null)
    ? link
    : null;

/** A recipe: a name, its servings, an optional cooked weight and every ingredient weighed — one
 * ingredient that cannot be read sinks the recipe, which would be wrong without it. */
const toRecipe = (
  fields: { name: unknown; servings: unknown; cookedG: unknown; foodId: string | null },
  lines: readonly unknown[],
  row: number,
  known: ReadonlySet<string>,
): FileRecipe | null => {
  const name = nameOf(fields.name);
  const servings = amount(fields.servings);
  const cooked = amount(fields.cookedG);
  if (!name || servings == null || !(servings >= 1) || servings > RECIPE_LIMIT.servings) {
    return null;
  }
  if (cooked != null && cooked !== 0 && !within(cooked, RECIPE_LIMIT.cookedG)) return null;
  if (!lines.length || lines.length > RECIPE_LIMIT.items) return null;
  const items: (FileLine & { grams: number })[] = [];
  for (const raw of lines) {
    if (!isObject(raw)) return null;
    const line = toLine(rawOf(raw), linkOf(raw.foodId, known));
    if (!line || line.grams == null) return null;
    items.push({
      ...line,
      grams: line.grams,
      unitG: unitIn(raw.unitG, line.grams),
      ...(line.foodId ? null : refOf(raw.foodId)),
    });
  }
  return {
    row,
    name,
    servings: Math.round(servings),
    cookedG: cooked ? round1(cooked) : null,
    foodId: fields.foodId,
    items,
  };
};

const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/** An export's child rows of `parentId` (a recipe's items, a saved meal's), in their order. */
const childrenOf = (rows: readonly unknown[], key: string, parentId: unknown): unknown[] => {
  const at = (r: unknown) => (isObject(r) && typeof r.orderIndex === 'number' ? r.orderIndex : 0);
  return rows.filter((r) => isObject(r) && r[key] === parentId).sort((a, b) => at(a) - at(b));
};

/** The foods and recipes file: its foods numbered first, then its recipes, in one count. */
const fromFoodsFile = (doc: Record<string, unknown>): FoodFile => {
  const file: FoodFile = { ...emptyFile(), upsert: true };
  const foods = list(doc.foods);
  foods.forEach((item, i) => {
    const food = toFileFood(item, i + 1);
    if (food) file.foods.push(food);
    else file.invalidRows.push(i + 1);
  });
  const named = new Map(file.foods.map((f) => [nameKey(f.name), f]));
  const valuesOf = (name: string): Per100 | null => {
    const f = named.get(nameKey(name)) ?? catalogFoodNamed(name);
    if (!f) return null;
    const { kcal, proteinG, carbsG, fatG, fiberG } = f;
    return { kcal, proteinG, carbsG, fatG, fiberG };
  };
  list(doc.recipes).forEach((item, i) => {
    const row = foods.length + i + 1;
    const recipe = isObject(item)
      ? toRecipe(
          {
            name: item.name,
            servings: item.servings,
            cookedG: item.cooked_g ?? item.cookedG,
            foodId: null,
          },
          list(item.ingredients ?? item.items).map((raw) => toIngredient(raw, valuesOf)),
          row,
          new Set(),
        )
      : null;
    if (recipe && isObject(item)) file.recipes.push({ ...recipe, ...refOf(item.id) });
    else file.invalidRows.push(row);
  });
  return file;
};

/** A metri export's food tables. A diary entry keeps its link (`linkOf`). Its water (v9) is
 * numbered after the diary entries, then its recipes and saved meals (v11): the file's place, in
 * one count. The package codes (v10) come only on the file's own foods, each a valid code. A
 * star on a food the file does not hold drops quietly. */
const fromExport = (data: Record<string, unknown>, today: string): FoodFile => {
  const foods = list(data.customFoods).flatMap((f) => toFood(f) ?? []);
  const known = new Set(foods.map((f) => f.id));
  const codes = list(data.foodBarcodes).flatMap((item): FileCode[] => {
    if (!isObject(item) || typeof item.code !== 'string') return [];
    const code = canonicalCode(item.code);
    const foodId = item.customFoodId;
    return code && typeof foodId === 'string' && known.has(foodId) ? [{ code, foodId }] : [];
  });
  const file: FoodFile = { ...emptyFile(), foods, codes };
  list(data.foodLogs).forEach((item, i) => {
    let entry: FoodEntry | null = null;
    if (isObject(item)) {
      entry = toEntry(
        {
          date: item.date,
          meal: item.meal,
          food: item.name,
          grams: item.grams,
          kcal: item.kcal,
          protein_g: item.proteinG,
          carbs_g: item.carbsG,
          fat_g: item.fatG,
          fiber_g: item.fiberG,
        },
        i + 1,
        today,
        linkOf(item.foodId, known),
      );
      if (entry) entry.unitG = unitIn(item.unitG, entry.grams);
    }
    if (entry) file.entries.push(entry);
    else file.invalidRows.push(i + 1);
  });
  let row = list(data.foodLogs).length;
  list(data.waterLogs).forEach((item) => {
    row += 1;
    const water = isObject(item)
      ? toWater({ date: item.date, water_ml: item.ml }, row, today)
      : null;
    if (water) file.water.push(water);
    else file.invalidRows.push(row);
  });
  const recipeItems = list(data.recipeItems);
  list(data.recipes).forEach((item) => {
    row += 1;
    const recipe = isObject(item)
      ? toRecipe(
          {
            name: item.name,
            servings: item.servings,
            cookedG: item.cookedG,
            foodId: typeof item.foodId === 'string' && known.has(item.foodId) ? item.foodId : null,
          },
          childrenOf(recipeItems, 'recipeId', item.id),
          row,
          known,
        )
      : null;
    if (recipe) file.recipes.push(recipe);
    else file.invalidRows.push(row);
  });
  const mealItems = list(data.savedMealItems);
  list(data.savedMeals).forEach((item) => {
    row += 1;
    const name = isObject(item) ? nameOf(item.name) : null;
    const lines = isObject(item) ? childrenOf(mealItems, 'savedMealId', item.id) : [];
    const items = lines.flatMap((l) => {
      const line = isObject(l) ? toLine(rawOf(l), linkOf(l.foodId, known)) : null;
      return line && isObject(l) ? [{ ...line, unitG: unitIn(l.unitG, line.grams) }] : [];
    });
    if (name && items.length && items.length === lines.length) {
      file.meals.push({ row, name, items });
    } else file.invalidRows.push(row);
  });
  for (const item of list(data.foodFavorites)) {
    const link = isObject(item) ? linkOf(item.foodId, known) : null;
    if (link && !file.favorites.includes(link)) file.favorites.push(link);
  }
  // The day marks (v12), numbered after the saved meals.
  const marks: FileMark[] = [];
  list(data.dayMarks).forEach((item) => {
    row += 1;
    const mark = isObject(item) ? toMark(item, row, today) : null;
    if (mark) marks.push(mark);
    else file.invalidRows.push(row);
  });
  if (marks.length) file.marks = marks;
  return file;
};

const fromJson = (text: string, today: string): FoodRead => {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, reason: 'unreadable' };
  }
  if (Array.isArray(raw)) return { ok: true, file: fromList(raw, today) };
  // The foods and recipes file: no export envelope, a list of foods or of recipes.
  if (
    isObject(raw) &&
    raw.exportVersion === undefined &&
    (Array.isArray(raw.foods) || Array.isArray(raw.recipes))
  ) {
    if (typeof raw.version === 'number' && raw.version > FOODS_FILE_VERSION) {
      return { ok: false, reason: 'version' };
    }
    return { ok: true, file: fromFoodsFile(raw) };
  }
  // The envelope only: the food rows get this module's own, stricter checks.
  const envelope = validateImport(raw, []);
  if (!envelope.ok)
    return { ok: false, reason: envelope.reason === 'version' ? 'version' : 'unreadable' };
  return { ok: true, file: fromExport((raw as { data: Record<string, unknown> }).data, today) };
};

/** A picked file's text as entries, whichever of the four shapes it is. `today` is the
 * device's 'YYYY-MM-DD': a diary has nothing after it. */
export const readFoodFile = (text: string, today: string): FoodRead => {
  const body = text.replace(/^\uFEFF/, '');
  const first = body.trimStart()[0];
  return first === '{' || first === '[' ? fromJson(body, today) : fromCsv(body, today);
};

type Keyed = Pick<FoodEntry, 'date' | 'meal' | 'name' | 'grams' | 'kcal'>;

/** The duplicate test: the same day, meal, folded name, grams and kcal, rounded as stored. */
export const entryKey = (e: Keyed): string =>
  [
    e.date,
    e.meal,
    nameKey(e.name),
    e.grams == null ? '' : round1(e.grams),
    Math.round(e.kcal),
  ].join('|');

const foodKey = (f: Omit<FileFood, 'id'>): string =>
  [nameKey(f.name), f.kcal, f.proteinG, f.carbsG, f.fatG, f.fiberG, f.servingG].join('|');

/** The water duplicate test: the same day and amount. */
export const waterKey = (w: Pick<WaterEntry, 'date' | 'ml'>): string =>
  `${w.date}|${Math.round(w.ml)}`;

/** A food line's duplicate test: its folded name, grams and kcal, rounded as stored. */
const lineKey = (l: Pick<FileLine, 'name' | 'grams' | 'kcal'>): string =>
  [nameKey(l.name), l.grams == null ? '' : round1(l.grams), Math.round(l.kcal)].join(':');

/** A recipe's duplicate test: its name, servings, cooked weight and every ingredient in order. */
export const recipeKey = (
  r: Pick<FileRecipe, 'name' | 'servings' | 'cookedG'> & {
    items: readonly Pick<FileLine, 'name' | 'grams' | 'kcal'>[];
  },
): string => [nameKey(r.name), r.servings, r.cookedG ?? '', ...r.items.map(lineKey)].join('|');

/** A saved meal's duplicate test: its name and every food in order. */
export const mealKey = (
  m: Pick<FileSavedMeal, 'name'> & { items: readonly Pick<FileLine, 'name' | 'grams' | 'kcal'>[] },
): string => [nameKey(m.name), ...m.items.map(lineKey)].join('|');

/** What the lifter already holds of the diary's shortcuts, as the plan compares them. */
export type HeldShortcuts = {
  /** Each recipe's `recipeKey`, the food it logs through and, to update it, what it holds. */
  recipes: readonly {
    key: string;
    foodId: string | null;
    id?: string;
    recipe?: Pick<FileRecipe, 'name' | 'servings' | 'cookedG'> & { items: readonly FileLine[] };
  }[];
  /** Each saved meal's `mealKey`. */
  meals: readonly string[];
  /** The foods already starred. */
  favorites: readonly string[];
  /** The days already marked, as `markKey`s: the device's mark wins. */
  marks?: readonly string[];
  /** The days, among the file's fasts, that already hold food: no fast lands there. */
  foodDays?: readonly string[];
};

const NOTHING_HELD: HeldShortcuts = { recipes: [], meals: [], favorites: [] };

/** A mark's duplicate test: one per day and kind. */
export const markKey = (m: Pick<FileMark, 'date' | 'kind'>): string => `${m.date}|${m.kind}`;

export type FoodImportPlan = {
  /** What lands, each with the id of the food it links to (if any) as it will be stored. */
  entries: FoodEntry[];
  /** Entries the diary already holds. */
  skipped: number;
  /** The file's own foods to create, with their new ids. */
  foods: FileFood[];
  /** The drinks that land. */
  water: WaterEntry[];
  /** Drinks the diary already holds. */
  waterSkipped: number;
  /** The package codes, each on the id its food will have (new or reused); a code the lifter
   * already finds a food by keeps that food (the writer skips it). */
  codes?: FileCode[];
  /** The recipes to create, each with the id its new food is written under. */
  recipes: (FileRecipe & { foodId: string })[];
  /** The saved meals to create. */
  meals: FileSavedMeal[];
  /** The foods to star. */
  favorites: string[];
  /** The day marks to write; absent when the file has none. */
  marks?: FileMark[];
  /** The lifter's own foods the file changes, under their ids. */
  foodUpdates?: FileFood[];
  /** The lifter's recipes the file changes, each under its id and its food's. */
  recipeUpdates?: (FileRecipe & { id: string })[];
};

/** What of `items` is new against `held` (keys, a copy each): COUNTED, never collapsed. */
const counted = <T>(
  items: readonly T[],
  held: readonly string[],
  key: (item: T) => string,
): { fresh: T[]; skipped: number } => {
  const have = new Map<string, number>();
  for (const k of held) have.set(k, (have.get(k) ?? 0) + 1);
  const fresh: T[] = [];
  let skipped = 0;
  for (const item of items) {
    const k = key(item);
    const copies = have.get(k) ?? 0;
    if (copies > 0) {
      have.set(k, copies - 1);
      skipped += 1;
    } else fresh.push(item);
  }
  return { fresh, skipped };
};

/**
 * What of a file's entries is new against the diary's (`logged`, their `entryKey`s). An exact
 * copy first, COUNTED, never collapsed: two eggs logged one by one both land the first time. Then,
 * since the diary keeps the same food in the same unit as ONE entry (`food-merge.ts`, 2026-12-10:
 * one "2 eggs" where an older export holds two of one), what is left of a weighed food in that
 * meal by name: an entry is skipped while the meal's remaining amount of it — its grams and its
 * kcal — still covers it. So an export taken before two entries joined re-imports as nothing, and
 * a meal holding less of the food than the file takes the rest.
 */
const countedEntries = (
  entries: readonly FoodEntry[],
  logged: readonly string[],
): { fresh: FoodEntry[]; skipped: number } => {
  const exact = counted(entries, logged, entryKey);
  const used = counted(logged, entries.map(entryKey), (k) => k).fresh;
  // What the diary holds past the exact copies, per day, meal and food: an `entryKey` read back
  // (a name may hold the separator, so its amount is read from the end).
  const held = new Map<string, { grams: number; kcal: number }>();
  for (const key of used) {
    const parts = key.split('|');
    const grams = parts[parts.length - 2];
    if (grams === '') continue;
    const group = parts.slice(0, -2).join('|');
    const room = held.get(group) ?? { grams: 0, kcal: 0 };
    held.set(group, {
      grams: room.grams + Number(grams),
      kcal: room.kcal + Number(parts[parts.length - 1]),
    });
  }
  const fresh: FoodEntry[] = [];
  let skipped = exact.skipped;
  for (const e of exact.fresh) {
    const group = [e.date, e.meal, nameKey(e.name)].join('|');
    const room = e.grams == null ? undefined : held.get(group);
    const grams = e.grams == null ? 0 : round1(e.grams);
    const kcal = Math.round(e.kcal);
    // The sums run in floating point: a twentieth of a gram and a kcal of slack.
    if (room && room.grams + 0.05 >= grams && room.kcal + 1 >= kcal) {
      held.set(group, { grams: room.grams - grams, kcal: room.kcal - kcal });
      skipped += 1;
    } else fresh.push(e);
  }
  return { fresh, skipped };
};

/** A food line the lifter's recipe already holds as the file says it. The unit counts only where
 * the file states one: a file in grams never undoes "5 tortillas". */
const sameLine = (file: FileLine, mine: FileLine): boolean =>
  file.name === mine.name &&
  lineKey(file) === lineKey(mine) &&
  round1(file.proteinG) === round1(mine.proteinG) &&
  round1(file.carbsG) === round1(mine.carbsG) &&
  round1(file.fatG) === round1(mine.fatG) &&
  round1(file.fiberG) === round1(mine.fiberG) &&
  (file.unitG == null || sameWeight(file.unitG, mine.unitG ?? GRAM_UNIT));

/** The one item a name finds; none when several share it, since a guess would overwrite one. */
const onlyNamed = <T>(items: readonly T[], name: string, nameIn: (item: T) => string) => {
  const hits = items.filter((i) => nameKey(nameIn(i)) === nameKey(name));
  return hits.length === 1 ? hits[0] : undefined;
};

/**
 * What an import of `file` writes against what is already there. An entry is skipped while
 * the diary holds as many copies of it as the file does — COUNTED, not collapsed: importing
 * the same file twice adds nothing, and two identical entries in one file (two eggs logged
 * one by one) both land the first time instead of one being lost on the way through an
 * export — or while that meal still holds as much of the food, joined into one entry
 * (`countedEntries`). The file's own foods are reused when the lifter already has one with the same
 * name and values (and the file's twins collapse), so a re-import never doubles "My foods".
 * Water is counted the same way against what was drunk (`drunk`, `waterKey`s). Recipes and
 * saved meals are reused when the lifter already has one with the same name and foods (`held`),
 * a recipe bringing its food with it; a star already on a food is kept, not doubled. A day
 * already marked keeps its mark (one per day and kind, the device's winning), and a fast never
 * lands on a day that holds food, the device's or the file's (logging a food clears a fast).
 * The foods and recipes file (`upsert`) also changes what it names: found by its id, else by the
 * only one of that name, each at most once.
 */
export const planFoodImport = (
  file: FoodFile,
  logged: readonly string[],
  own: readonly FileFood[],
  newId: () => string,
  drunk: readonly string[] = [],
  held: HeldShortcuts = NOTHING_HELD,
): FoodImportPlan => {
  // A recipe's food is the recipe's to write (from its ingredients): never a plain own food.
  const recipeFoods = new Set(file.recipes.flatMap((r) => r.foodId ?? []));
  const byKey = new Map(own.map((f) => [foodKey(f), f.id]));
  const foodIds = new Map<string, string>();
  const foods: FileFood[] = [];
  const foodUpdates: FileFood[] = [];
  const taken = new Set<string>();
  // The food behind a recipe is the recipe's to change, never a plain food's row.
  const heldRecipeFoods = new Set(held.recipes.flatMap((r) => r.foodId ?? []));
  const editable = file.upsert ? own.filter((f) => !heldRecipeFoods.has(f.id)) : [];
  for (const f of file.foods) {
    if (recipeFoods.has(f.id)) continue;
    const { ref, ...values } = f;
    const key = foodKey(f);
    let id = byKey.get(key);
    if (!id) {
      const free = editable.filter((o) => !taken.has(o.id));
      const target =
        free.find((o) => o.id === ref) ?? onlyNamed(free, f.name, (o) => o.name) ?? null;
      id = target?.id ?? newId();
      byKey.set(key, id);
      (target ? foodUpdates : foods).push({ ...values, id });
    }
    taken.add(id);
    foodIds.set(f.id, id);
  }

  // A recipe the lifter already has (or the file's own twin) is reused, its food with it.
  const recipeFood = new Map(held.recipes.map((r) => [r.key, r.foodId]));
  const fresh: { recipe: FileRecipe; foodId: string }[] = [];
  const changed: { recipe: FileRecipe; id: string; foodId: string | null }[] = [];
  const mine = file.upsert
    ? held.recipes.flatMap((r) => (r.id && r.recipe ? [{ ...r, id: r.id, recipe: r.recipe }] : []))
    : [];
  const takenRecipes = new Set<string>();
  for (const r of file.recipes) {
    const same = (h: (typeof mine)[number]) =>
      h.recipe.name === r.name &&
      h.key === recipeKey(r) &&
      r.items.every((line, i) => sameLine(line, h.recipe.items[i]));
    const free = mine.filter((h) => !takenRecipes.has(h.id));
    const target =
      free.find((h) => h.id === r.ref) ??
      free.find(same) ??
      onlyNamed(free, r.name, (h) => h.recipe.name);
    if (target) {
      takenRecipes.add(target.id);
      if (!same(target)) changed.push({ recipe: r, id: target.id, foodId: target.foodId });
      continue;
    }
    const key = recipeKey(r);
    let foodId = recipeFood.get(key);
    if (foodId === undefined) {
      foodId = newId();
      recipeFood.set(key, foodId);
      fresh.push({ recipe: r, foodId });
    }
    if (r.foodId && foodId) foodIds.set(r.foodId, foodId);
  }

  const link = (id: string | null): string | null => id && (foodIds.get(id) ?? id);
  const mapLine = <L extends FileLine>(l: L): L => ({ ...l, foodId: link(l.foodId) });
  // An ingredient of the foods file is tied to the food it names — the file's, the lifter's own,
  // then the catalogue's — so its amount counts in that food's units. `self` is the recipe's own
  // food: a dish is never its own ingredient.
  const byRef = new Map(file.foods.flatMap((f) => (f.ref ? [[f.ref, f.id] as const] : [])));
  const ownIds = new Set(own.map((f) => f.id));
  const tie = <L extends FileLine>({ ref, ...l }: L, self: string | null) => {
    if (!file.upsert || l.foodId) return mapLine(l);
    const id =
      (ref && (byRef.get(ref) ?? (ownIds.has(ref) ? ref : null))) ||
      onlyNamed(file.foods, l.name, (f) => f.name)?.id ||
      onlyNamed(own, l.name, (f) => f.name)?.id ||
      catalogFoodNamed(l.name)?.id ||
      null;
    const foodId = link(id);
    return { ...l, foodId: foodId === self ? null : foodId };
  };

  const food = countedEntries(file.entries, logged);
  const entries = food.fresh.map(mapLine);
  const water = counted(file.water, drunk, waterKey);
  const codes = (file.codes ?? []).flatMap((c) => {
    const foodId = foodIds.get(c.foodId);
    return foodId ? [{ code: c.code, foodId }] : [];
  });

  const mealKeys = new Set(held.meals);
  const meals: FileSavedMeal[] = [];
  for (const m of file.meals) {
    const key = mealKey(m);
    if (mealKeys.has(key)) continue;
    mealKeys.add(key);
    meals.push({ ...m, items: m.items.map(mapLine) });
  }

  const starred = new Set(held.favorites);
  const favorites: string[] = [];
  for (const id of file.favorites) {
    const to = link(id);
    if (!to || starred.has(to)) continue;
    starred.add(to);
    favorites.push(to);
  }

  const markedKeys = new Set(held.marks ?? []);
  const fed = new Set([...(held.foodDays ?? []), ...file.entries.map((e) => e.date)]);
  const marks: FileMark[] = [];
  for (const m of file.marks ?? []) {
    const key = markKey(m);
    if (markedKeys.has(key) || (m.status === 'fasted' && fed.has(m.date))) continue;
    markedKeys.add(key);
    marks.push(m);
  }

  return {
    entries,
    skipped: food.skipped,
    foods,
    water: water.fresh,
    waterSkipped: water.skipped,
    codes,
    recipes: fresh.map(({ recipe: { ref: _, ...recipe }, foodId }) => ({
      ...recipe,
      foodId,
      items: recipe.items.map((l) => tie(l, foodId)),
    })),
    meals,
    favorites,
    ...(marks.length ? { marks } : null),
    ...(foodUpdates.length ? { foodUpdates } : null),
    ...(changed.length
      ? {
          recipeUpdates: changed.map(({ recipe: { ref: _, ...recipe }, id, foodId }) => ({
            ...recipe,
            id,
            foodId,
            items: recipe.items.map((l) => tie(l, foodId)),
          })),
        }
      : null),
  };
};

/** Whether a read file holds anything at all to show. */
export const fileHasContent = (file: FoodFile): boolean =>
  [file.entries, file.invalidRows, file.foods, file.water, file.recipes, file.meals].some(
    (l) => l.length > 0,
  ) ||
  file.favorites.length > 0 ||
  (file.marks?.length ?? 0) > 0;

/** Whether a plan writes anything: a new or changed own food or recipe, a saved meal, star or day
 * mark is news by itself. */
export const planWrites = (plan: FoodImportPlan): boolean =>
  [plan.entries, plan.foods, plan.water, plan.recipes, plan.meals, plan.favorites].some(
    (l) => l.length > 0,
  ) || [plan.marks, plan.foodUpdates, plan.recipeUpdates].some((l) => (l?.length ?? 0) > 0);

/** First and last day of a set of entries ('YYYY-MM-DD' sorts as text); null when empty. */
export const dateSpan = (
  entries: readonly Pick<FoodEntry, 'date'>[],
): { from: string; to: string } | null => {
  if (!entries.length) return null;
  const days = entries.map((e) => e.date).sort();
  return { from: days[0], to: days[days.length - 1] };
};

/** "4, 9–12, 17": the unreadable rows as the review names them, a run of rows as one span.
 * Past `max` spans the rest is a count, so a broken file never floods the review. The spans
 * are split by the style's `listSeparator` ("4; 9–12; 17" where the decimal is a comma), and
 * a row stays as the spreadsheet numbers it, never grouped. */
export const rowSpans = (
  rows: readonly number[],
  style: NumberStyle,
  max = 6,
): { text: string; more: number } => {
  const spans: [number, number][] = [];
  for (const r of [...rows].sort((a, b) => a - b)) {
    const last = spans[spans.length - 1];
    if (last && r === last[1] + 1) last[1] = r;
    else spans.push([r, r]);
  }
  const more = spans.slice(max).reduce((n, [a, b]) => n + b - a + 1, 0);
  const text = spans
    .slice(0, max)
    .map(([a, b]) => (a === b ? `${a}` : `${a}–${b}`))
    .join(listSeparator(style));
  return { text, more };
};
