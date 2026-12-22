import { markKey, rowSpans } from '@/features/nutrition/food-import';
import { WEEKDAY_KEY } from '@/features/training/labels';
import type { TFunction, TranslationKey } from '@/i18n';
import { dayStartMs, formatYmd } from '@/lib/date';
import { numberText, type NumberStyle } from '@/lib/number-format';

import { FOOD_TABLES, TRAINING_TABLES, type ImportTable } from './validate-import';

/**
 * The review before an import writes (owner's call, 2026-12-10: nothing is written before the
 * lifter has seen what a file brings). Two pure layers: a PLAN — what lands, what is already
 * here and stays, what changes on the way in, what cannot be read, as counts, names and days —
 * built from a JSON file here (`planJsonImport`) or from the food import's own plan
 * (`foodReviewPlan`, nutrition), and its COPY (`reviewCopy`), the one the review sheet draws.
 */

type Row = Record<string, unknown>;

/** A file's rows by table, as `validateImport` passed them. */
export type ImportData = Partial<Record<ImportTable, Row[]>>;

/** A module of the lifter's data, as the review groups what lands. */
type ReviewModule = 'training' | 'body' | 'food' | 'other';

type DaySpan = { from: string; to: string };

type NamedKind =
  | 'programs'
  | 'followed'
  | 'exercises'
  | 'warmups'
  | 'foods'
  | 'foodUpdates'
  | 'recipes'
  | 'recipeUpdates'
  | 'meals'
  | 'favorites';

type CountKind =
  | 'sets'
  | 'calendar'
  | 'notes'
  | 'settings'
  | 'measurements'
  | 'phases'
  | 'codes'
  | 'reminders'
  | 'calculations'
  | 'other';

/** One thing a file brings, in the lifter's terms. `n` is how many land. */
export type ReviewFact =
  /** `names` are the ones known, in file order: a star on a food nobody can name is counted only. */
  | { kind: NamedKind; n: number; names: string[] }
  | { kind: CountKind; n: number }
  /** `latest`, newest first: the day each was trained and its split's name. */
  | {
      kind: 'sessions';
      n: number;
      span: DaySpan | null;
      latest: { date: string; name: string | null }[];
    }
  /** A weigh-in a day; a day mark one per day and kind (food or water, `day_marks`). */
  | { kind: 'weighIns' | 'marks'; n: number; span: DaySpan | null }
  | { kind: 'diary'; n: number; days: number; span: DaySpan | null }
  | { kind: 'water'; n: number; days: number; ml: number };

/** What is already on the device and stays as it is. */
type SkipKind =
  | 'diary'
  | 'water'
  | 'foods'
  | 'recipes'
  | 'meals'
  | 'favorites'
  | 'calendar'
  | 'weighIns'
  | 'measurements'
  | 'notes'
  | 'settings'
  | 'codes'
  | 'marks';

/** What lands otherwise than the file has it: only one program and one phase run at a time. */
type NoteKind = 'abandoned' | 'ended';

export type ReviewPlan = {
  /** What lands, a module at a time, in the order the review shows them. */
  sections: { module: ReviewModule; facts: ReviewFact[] }[];
  skipped: { kind: SkipKind; n: number }[];
  notes: { kind: NoteKind; n: number }[];
  /** Rows that cannot be read, by their number in the file (the food import's). */
  refused: number[];
  /** Whether Import writes anything at all. */
  writes: boolean;
};

/** How many names a line shows before "and N more": a long list must never freeze the sheet. */
const NAMES_SHOWN = 5;

/** How many of the latest sessions the review names. */
const LATEST_SESSIONS = 3;

/** A program a lifter can be running: the Train tab shows one, and only one may exist. */
export const isRunning = (status: unknown): boolean =>
  status == null || status === 'active' || status === 'paused';

/** A tape measurement's one-per-day key, as the device's unique index has it. */
export const measurementKey = (date: unknown, site: unknown): string =>
  `${String(date)}|${String(site)}`;

/**
 * What the device already holds that a JSON import meets: per table whose unique index the
 * importer answers with "the device wins" (`onConflictDoNothing`, import.ts), the keys taken —
 * a day, a day and site, an exercise, a code, a food — and whether a program and a phase run.
 */
export type HeldKeys = {
  keys: Partial<Record<ImportTable, readonly string[]>>;
  runningProgram: boolean;
  activePhase: boolean;
  /** The days, among the file's day marks, that already hold food: no fast stays there
   * (`nutrition/day-marks.ts`). Read only when the file brings marks. */
  foodDays?: readonly string[];
};

/**
 * The key a row may not repeat per lifter, for the tables the importer writes with
 * `onConflictDoNothing`; null for every other table. `ref` reads an id as the importer leaves
 * it: one of the file's own ids gets a fresh one, so it only ever meets the file's own rows.
 */
const uniqueKey = (table: ImportTable, row: Row, ref: (v: unknown) => string): string | null => {
  switch (table) {
    case 'trainingDays':
    case 'bodyMetrics':
      return String(row.date);
    case 'bodyMeasurements':
      return measurementKey(row.date, row.site);
    case 'exerciseNotes':
    case 'exerciseSettings':
      return ref(row.exerciseId);
    case 'foodFavorites':
      return ref(row.foodId);
    case 'foodBarcodes':
      return String(row.code);
    case 'dayMarks':
      return markKey({ date: String(row.date), kind: row.kind === 'water' ? 'water' : 'food' });
    default:
      return null;
  }
};

/** The skipped line a table's kept rows are counted under. */
const SKIP_OF: Partial<Record<ImportTable, SkipKind>> = {
  trainingDays: 'calendar',
  bodyMetrics: 'weighIns',
  bodyMeasurements: 'measurements',
  exerciseNotes: 'notes',
  exerciseSettings: 'settings',
  foodBarcodes: 'codes',
  foodFavorites: 'favorites',
  dayMarks: 'marks',
};

const BODY_TABLES: readonly ImportTable[] = ['bodyMetrics', 'bodyMeasurements', 'bodyGoals'];

/** Every table the review words itself — named, or folded into the line of its parent (a
 * program's routines, days, slots and weeks; a recipe's or a saved meal's foods). A table added
 * later is counted, never dropped: one generic line in its module. */
const WORDED = new Set<ImportTable>([
  'exercises',
  'programs',
  'routines',
  'workoutDays',
  'workoutDayExercises',
  'weekConfigs',
  'userPrograms',
  'workoutLogs',
  'setLogs',
  'trainingDays',
  'reminders',
  'bodyMetrics',
  'bodyMeasurements',
  'bodyGoals',
  'customFoods',
  'foodBarcodes',
  'foodLogs',
  'exerciseNotes',
  'exerciseSettings',
  'calculationHistory',
  'warmupRoutines',
  'waterLogs',
  'foodFavorites',
  'savedMeals',
  'savedMealItems',
  'recipes',
  'recipeItems',
  'dayMarks',
]);

const moduleOf = (table: ImportTable): ReviewModule =>
  TRAINING_TABLES.includes(table)
    ? 'training'
    : FOOD_TABLES.includes(table)
      ? 'food'
      : BODY_TABLES.includes(table)
        ? 'body'
        : 'other';

const MODULES: readonly ReviewModule[] = ['training', 'body', 'food', 'other'];

const nameOf = (row: Row | undefined): string | null =>
  row && typeof row.name === 'string' && row.name.trim() ? row.name.trim() : null;

/** A timestamp as the importer revives it (ISO text or epoch ms), in ms; null when it has none. */
const timeOf = (v: unknown): number | null => {
  if (typeof v !== 'string' && typeof v !== 'number' && !(v instanceof Date)) return null;
  const ms = new Date(v).getTime();
  return Number.isNaN(ms) ? null : ms;
};

/** First and last of some 'YYYY-MM-DD' days ('YYYY-MM-DD' sorts as text); null when none. */
const spanOf = (days: readonly string[]): DaySpan | null => {
  if (!days.length) return null;
  const sorted = [...days].sort();
  return { from: sorted[0], to: sorted[sorted.length - 1] };
};

const dayOf = (row: Row): string[] => (typeof row.date === 'string' ? [row.date] : []);

const named = (
  kind: NamedKind,
  rows: readonly Row[],
  name: (row: Row) => string | null = nameOf,
): ReviewFact => ({
  kind,
  n: rows.length,
  names: rows.flatMap((r) => name(r) ?? []),
});

/**
 * What importing `data` (scoped to `tables`) does against what the device `held`, without
 * writing: the importer's own rules replayed — a row whose day, exercise, code or food the
 * device already has is kept out (the device wins, a file's repeat of its own row too), a
 * package code on a food the file does not carry is left out, and a running program or phase
 * beside one already running lands abandoned or ended. Only `tables` is read: scoped means
 * scoped, whatever else the file holds. `foodName` names a star on a food the file does not
 * carry (a catalogue food, a package).
 */
export const planJsonImport = (
  data: ImportData,
  tables: readonly ImportTable[],
  held: HeldKeys,
  foodName: (id: string) => string | null,
): ReviewPlan => {
  const scope = [...new Set(tables)];
  const rowsOf = (table: ImportTable): Row[] => (scope.includes(table) ? (data[table] ?? []) : []);
  const ids = new Set<string>();
  for (const table of scope) {
    for (const row of rowsOf(table)) if (typeof row.id === 'string') ids.add(row.id);
  }
  const ref = (v: unknown): string =>
    typeof v === 'string' && ids.has(v) ? `file:${v}` : String(v);

  const lands = new Map<ImportTable, Row[]>();
  const skipped: ReviewPlan['skipped'] = [];
  for (const table of scope) {
    const taken = new Set(held.keys[table] ?? []);
    const landed: Row[] = [];
    let kept = 0;
    for (const row of rowsOf(table)) {
      if (table === 'foodBarcodes' && !ids.has(String(row.customFoodId))) {
        kept += 1;
        continue;
      }
      // An update on a problem the file does not carry is left out, as the importer does.
      if (table === 'injuryUpdates' && !ids.has(String(row.injuryId))) continue;
      // A fast is the food's alone: a water fast is no mark at all, and the importer skips it.
      if (table === 'dayMarks' && row.kind === 'water' && row.status === 'fasted') continue;
      const key = uniqueKey(table, row, ref);
      if (key !== null) {
        if (taken.has(key)) {
          kept += 1;
          continue;
        }
        taken.add(key);
      }
      landed.push(row);
    }
    lands.set(table, landed);
    const kind = SKIP_OF[table];
    if (kind && kept) skipped.push({ kind, n: kept });
  }
  // No fast stays beside food (`nutrition/day-marks.ts`): one the file brings to a day the
  // device or the file fills with food is cleared once the food lands, so it is the device's day
  // that stays — counted with what is already here.
  const fed = new Set([...(held.foodDays ?? []), ...(lands.get('foodLogs') ?? []).flatMap(dayOf)]);
  const marks = lands.get('dayMarks') ?? [];
  const stays = marks.filter((m) => m.status !== 'fasted' || !fed.has(String(m.date)));
  const fedFasts = marks.length - stays.length;
  if (fedFasts) {
    lands.set('dayMarks', stays);
    const kept = skipped.find((s) => s.kind === 'marks');
    if (kept) kept.n += fedFasts;
    else skipped.push({ kind: 'marks', n: fedFasts });
  }
  const landed = (table: ImportTable): Row[] => lands.get(table) ?? [];

  const facts = new Map<ReviewModule, ReviewFact[]>(MODULES.map((m) => [m, []]));
  const add = (module: ReviewModule, fact: ReviewFact) => {
    if (fact.n > 0) facts.get(module)?.push(fact);
  };

  // Training: the lifter's programs, the ones they followed (named by their enrolled copy),
  // the sessions with their days, then the rest of what a session and an exercise carry.
  const programs = landed('programs');
  const copyOf = new Map(programs.map((p) => [p.userProgramId, p]));
  const programById = new Map(programs.map((p) => [p.id, p]));
  const templates = programs.filter((p) => p.userProgramId == null);
  add('training', named('programs', templates));
  add(
    'training',
    named('followed', landed('userPrograms'), (up) =>
      nameOf(copyOf.get(up.id) ?? programById.get(up.programId)),
    ),
  );
  const splitById = new Map(landed('workoutDays').map((d) => [d.id, d]));
  const sessions = landed('workoutLogs').filter((log) => log.status !== 'skipped');
  const dated = sessions
    .flatMap((log) => {
      const at = timeOf(log.startedAt);
      return at == null
        ? []
        : [{ at, date: formatYmd(new Date(at)), name: nameOf(splitById.get(log.workoutDayId)) }];
    })
    .sort((a, b) => b.at - a.at);
  add('training', {
    kind: 'sessions',
    n: sessions.length,
    span: spanOf(dated.map((s) => s.date)),
    latest: dated.slice(0, LATEST_SESSIONS).map(({ date, name }) => ({ date, name })),
  });
  add('training', { kind: 'sets', n: landed('setLogs').length });
  add('training', named('exercises', landed('exercises')));
  add('training', named('warmups', landed('warmupRoutines')));
  add('training', { kind: 'calendar', n: landed('trainingDays').length });
  add('training', { kind: 'notes', n: landed('exerciseNotes').length });
  add('training', { kind: 'settings', n: landed('exerciseSettings').length });

  // Body: only the full backup carries it.
  const weighIns = landed('bodyMetrics');
  add('body', { kind: 'weighIns', n: weighIns.length, span: spanOf(weighIns.flatMap(dayOf)) });
  add('body', { kind: 'measurements', n: landed('bodyMeasurements').length });
  add('body', { kind: 'phases', n: landed('bodyGoals').length });

  // Food: a recipe's own food shows as the recipe (as on the add sheet), never as a food.
  const foods = landed('customFoods');
  const recipeFoods = new Set(landed('recipes').map((r) => r.foodId));
  const foodNames = new Map(foods.map((f) => [f.id, nameOf(f)]));
  const plainFoods = foods.filter((f) => !recipeFoods.has(f.id));
  add('food', named('foods', plainFoods));
  add('food', named('recipes', landed('recipes')));
  add('food', named('meals', landed('savedMeals')));
  add(
    'food',
    named('favorites', landed('foodFavorites'), (star) =>
      typeof star.foodId === 'string'
        ? (foodNames.get(star.foodId) ?? foodName(star.foodId))
        : null,
    ),
  );
  add('food', { kind: 'codes', n: landed('foodBarcodes').length });
  const diary = landed('foodLogs');
  const diaryDays = diary.flatMap(dayOf);
  add('food', {
    kind: 'diary',
    n: diary.length,
    days: new Set(diaryDays).size,
    span: spanOf(diaryDays),
  });
  const water = landed('waterLogs');
  add('food', {
    kind: 'water',
    n: water.length,
    days: new Set(water.flatMap(dayOf)).size,
    ml: water.reduce((sum, w) => sum + (typeof w.ml === 'number' ? w.ml : 0), 0),
  });
  const marked = landed('dayMarks');
  add('food', { kind: 'marks', n: marked.length, span: spanOf(marked.flatMap(dayOf)) });

  add('other', { kind: 'reminders', n: landed('reminders').length });
  add('other', { kind: 'calculations', n: landed('calculationHistory').length });

  // A table this review has no words for yet: counted in its module, never left out.
  const unworded = new Map<ReviewModule, number>();
  for (const table of scope) {
    if (WORDED.has(table)) continue;
    const module = moduleOf(table);
    unworded.set(module, (unworded.get(module) ?? 0) + landed(table).length);
  }
  for (const [module, n] of unworded) add(module, { kind: 'other', n });

  // Only one program and one phase run at a time: the device's stays, the file's lands
  // abandoned (its sessions kept) or ended — and so does a file's second.
  const notes: ReviewPlan['notes'] = [];
  let running = held.runningProgram;
  let abandoned = 0;
  for (const up of landed('userPrograms')) {
    if (!isRunning(up.status)) continue;
    if (running) abandoned += 1;
    running = true;
  }
  if (abandoned) notes.push({ kind: 'abandoned', n: abandoned });
  let active = held.activePhase;
  let ended = 0;
  for (const goal of landed('bodyGoals')) {
    if (goal.endedAt != null) continue;
    if (active) ended += 1;
    active = true;
  }
  if (ended) notes.push({ kind: 'ended', n: ended });

  return {
    sections: MODULES.flatMap((module) => {
      const list = facts.get(module) ?? [];
      return list.length ? [{ module, facts: list }] : [];
    }),
    skipped,
    notes,
    refused: [],
    writes: scope.some((table) => landed(table).length > 0),
  };
};

// ---- The copy ----

/** What the review is written with: the translator, the date preset and the number style. */
export type ReviewCopy = {
  t: TFunction;
  /** A 'YYYY-MM-DD' key in the lifter's date preset (`useDateFormat().dateKey`). */
  dateKey: (key: string) => string;
  style: NumberStyle;
};

/** One line of the review: what it is, how many, and what it holds. */
export type ReviewLine = {
  label: string;
  value: string;
  /** Lines of detail under it: its days, its span, a total. */
  details: string[];
  /** The names it brings (the first `NAMES_SHOWN`), or the latest sessions. */
  names: string[];
  /** "and 12 more" when `names` stops short of the count. */
  more: string | null;
};

/** A group of lines under a title: a module, what is skipped, what changes. */
export type ReviewBlock = { key: string; title: string; lines: ReviewLine[] };

/** The review as the sheet draws it. */
export type ImportReview = {
  /** What the sheet is about to do — or why it has nothing to do. */
  lead: string;
  blocks: ReviewBlock[];
  /** The unreadable rows as spans, and what a row needs. */
  refused: { rows: string; hint: string } | null;
  writes: boolean;
};

const FACT_LABEL: Record<ReviewFact['kind'], TranslationKey> = {
  programs: 'plan.reviewPrograms',
  followed: 'plan.reviewFollowed',
  sessions: 'plan.reviewSessions',
  sets: 'plan.reviewSets',
  exercises: 'plan.reviewExercises',
  warmups: 'plan.reviewWarmups',
  calendar: 'plan.reviewCalendar',
  notes: 'plan.reviewNotes',
  settings: 'plan.reviewSettings',
  weighIns: 'plan.reviewWeighIns',
  measurements: 'plan.reviewMeasurements',
  phases: 'plan.reviewPhases',
  foods: 'plan.reviewFoods',
  foodUpdates: 'plan.reviewFoodUpdates',
  recipes: 'plan.reviewRecipes',
  recipeUpdates: 'plan.reviewRecipeUpdates',
  meals: 'plan.reviewMeals',
  favorites: 'plan.reviewFavorites',
  codes: 'plan.reviewCodes',
  diary: 'plan.reviewDiary',
  water: 'plan.reviewWater',
  marks: 'plan.reviewMarks',
  reminders: 'plan.reviewReminders',
  calculations: 'plan.reviewCalculations',
  other: 'plan.reviewOtherRows',
};

const SKIP_LABEL: Record<SkipKind, TranslationKey> = {
  diary: 'plan.reviewSkippedDiary',
  water: 'plan.reviewSkippedWater',
  foods: 'plan.reviewSkippedFoods',
  recipes: 'plan.reviewSkippedRecipes',
  meals: 'plan.reviewSkippedMeals',
  favorites: 'plan.reviewSkippedFavorites',
  calendar: 'plan.reviewSkippedCalendar',
  weighIns: 'plan.reviewSkippedWeighIns',
  measurements: 'plan.reviewSkippedMeasurements',
  notes: 'plan.reviewSkippedNotes',
  settings: 'plan.reviewSkippedSettings',
  codes: 'plan.reviewSkippedCodes',
  marks: 'plan.reviewSkippedMarks',
};

const NOTE_LABEL: Record<NoteKind, TranslationKey> = {
  abandoned: 'plan.reviewAbandoned',
  ended: 'plan.reviewEnded',
};

const MODULE_TITLE: Record<ReviewModule, TranslationKey> = {
  training: 'plan.reviewTraining',
  body: 'plan.reviewBody',
  food: 'plan.reviewFood',
  other: 'plan.reviewOther',
};

const spanText = (span: DaySpan, { t, dateKey }: ReviewCopy): string =>
  span.from === span.to
    ? t('plan.reviewOn', { date: dateKey(span.from) })
    : t('plan.reviewRange', { from: dateKey(span.from), to: dateKey(span.to) });

/** "Monday, 03/02/2026 · Push": a session's weekday, its day and its split. */
const sessionText = (s: { date: string; name: string | null }, copy: ReviewCopy): string => {
  const { t, dateKey } = copy;
  const weekday = t(WEEKDAY_KEY[new Date(dayStartMs(s.date)).getDay() + 1]);
  const date = dateKey(s.date);
  return s.name
    ? t('plan.reviewSession', { weekday, date, name: s.name })
    : t('plan.reviewSessionUnnamed', { weekday, date });
};

const lineOf = (fact: ReviewFact, copy: ReviewCopy): ReviewLine => {
  const { t, style } = copy;
  const line: ReviewLine = {
    label: t(FACT_LABEL[fact.kind]),
    value: numberText(fact.n, style),
    details: [],
    names: [],
    more: null,
  };
  switch (fact.kind) {
    case 'sessions':
      if (fact.span) line.details.push(spanText(fact.span, copy));
      if (fact.latest.length) line.details.push(t('plan.reviewLatest'));
      line.names = fact.latest.map((s) => sessionText(s, copy));
      return line;
    case 'weighIns':
    case 'marks':
      if (fact.span) line.details.push(spanText(fact.span, copy));
      return line;
    case 'diary':
      line.details.push(t('plan.reviewDays', { n: fact.days }));
      if (fact.span) line.details.push(spanText(fact.span, copy));
      return line;
    case 'water':
      line.details.push(
        t('plan.reviewDays', { n: fact.days }),
        t('plan.reviewWaterTotal', { ml: fact.ml }),
      );
      return line;
    case 'programs':
    case 'followed':
    case 'exercises':
    case 'warmups':
    case 'foods':
    case 'foodUpdates':
    case 'recipes':
    case 'recipeUpdates':
    case 'meals':
    case 'favorites': {
      line.names = fact.names.slice(0, NAMES_SHOWN);
      const more = fact.n - line.names.length;
      if (more > 0) line.more = t('plan.reviewMore', { n: more });
      return line;
    }
    default:
      return line;
  }
};

const countLine = (label: string, n: number, style: NumberStyle): ReviewLine => ({
  label,
  value: numberText(n, style),
  details: [],
  names: [],
  more: null,
});

/**
 * The review in the lifter's words: a block per module of what lands, then what is already here
 * and stays, then what changes on the way in, and the rows that cannot be read (as spans, split
 * by the style's `listSeparator`). Its lead says nothing is written until Import — or why there
 * is nothing to import: everything is already here, or nothing could be read.
 */
export const reviewCopy = (plan: ReviewPlan, copy: ReviewCopy): ImportReview => {
  const { t, style } = copy;
  const blocks: ReviewBlock[] = plan.sections.map(({ module, facts }) => ({
    key: module,
    title: t(MODULE_TITLE[module]),
    lines: facts.map((fact) => lineOf(fact, copy)),
  }));
  if (plan.skipped.length) {
    blocks.push({
      key: 'skipped',
      title: t('plan.reviewSkipped'),
      lines: plan.skipped.map((s) => countLine(t(SKIP_LABEL[s.kind]), s.n, style)),
    });
  }
  if (plan.notes.length) {
    blocks.push({
      key: 'changed',
      title: t('plan.reviewChanged'),
      lines: plan.notes.map((note) => countLine(t(NOTE_LABEL[note.kind]), note.n, style)),
    });
  }
  let refused: ImportReview['refused'] = null;
  if (plan.refused.length) {
    const { text, more } = rowSpans(plan.refused, style);
    const rows = more ? t('foodData.moreRows', { rows: text, n: more }) : text;
    refused = { rows: t('foodData.confirmBad', { rows }), hint: t('foodData.badRowsHint') };
  }
  const read = plan.sections.length > 0 || plan.skipped.length > 0;
  return {
    lead: t(
      plan.writes ? 'plan.reviewLead' : read ? 'plan.reviewNothingNew' : 'plan.reviewNothingRead',
    ),
    blocks,
    refused,
    writes: plan.writes,
  };
};
