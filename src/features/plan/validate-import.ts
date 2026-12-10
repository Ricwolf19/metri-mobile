import { INJURY_REGIONS, INJURY_TRENDS } from '@/db/schema';

/** Shallow, hand-rolled validation (no zod for a small device-local schema): presence, primitive
 * types, key enums, and the timestamps the importer keeps. Unknown fields/ids are harmless — the
 * importer whitelists columns and regenerates ids. */

type ImportIssue = { table: string; index: number; field: string };

export type ImportValidation =
  { ok: true } | { ok: false; reason: 'invalid' | 'version'; issues?: ImportIssue[] };

/** Versions this build can restore. Every bump so far only ADDS keys (v3: export-only
 * `progressPhotos` metadata; v4: the body and food tables; v5: exercise notes and calculator
 * history; v6: exercise settings; v7: export-only `progressCheckins` and the media rows' pose,
 * kind and check-in; v8: the lifter's own warm-up routines; v9: water and the `other` meal; v10:
 * the package codes on the lifter's own foods; v11: favorites, saved meals and recipes; v12: the
 * lifter's injuries and their updates, and the day marks), so an older file is a valid newer one
 * minus those keys — they all import identically. */
const SUPPORTED_IMPORT_VERSIONS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;

export const IMPORT_TABLES = [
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
  'injuries',
  'injuryUpdates',
  'waterLogs',
  'foodFavorites',
  'savedMeals',
  'savedMealItems',
  'recipes',
  'recipeItems',
  'dayMarks',
] as const;

export type ImportTable = (typeof IMPORT_TABLES)[number];

/**
 * The Train tab's share of a file: what its export writes and the ONLY tables its import
 * reads, whatever the file holds (a full backup included) — programs and their trees, the
 * enrollments, sessions and sets, adherence, the lifter's own exercises with their notes and
 * settings, their warm-ups, and their injuries with their updates. Body, food, reminders and
 * calculator runs are not training.
 */
export const TRAINING_TABLES: readonly ImportTable[] = [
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
  'exerciseNotes',
  'exerciseSettings',
  'warmupRoutines',
  'injuries',
  'injuryUpdates',
];

/** The Nutrition tab's share: the lifter's own foods with their package codes, the diary and its
 * water, the stars, the saved meals, the recipes and the day marks (@see
 * nutrition/food-import.ts). */
export const FOOD_TABLES: readonly ImportTable[] = [
  'customFoods',
  'foodBarcodes',
  'foodLogs',
  'waterLogs',
  'foodFavorites',
  'savedMeals',
  'savedMealItems',
  'recipes',
  'recipeItems',
  'dayMarks',
];

/** `object` is a JSON object, never an array or null (a json column like `inputs`). */
type FieldSpec = Record<string, 'string' | 'number' | 'array' | 'object' | readonly string[]>;

// Required fields per table (beyond `id`); arrays are enum whitelists. Every NOT NULL column
// without a default belongs here: missing, the row passed and then threw a raw SQLite error
// inside the transaction, which is exactly the per-row reporting this validator exists to give
// (an AI-written session without its `weekNumber` failed that way).
const REQUIRED: Record<ImportTable, FieldSpec> = {
  exercises: {
    name: 'string',
    category: ['chest', 'back', 'legs', 'shoulders', 'arms', 'core', 'full_body', 'cardio'],
  },
  programs: { name: 'string' },
  routines: { name: 'string', programId: 'string' },
  workoutDays: { name: 'string', routineId: 'string' },
  workoutDayExercises: { workoutDayId: 'string', exerciseId: 'string' },
  weekConfigs: {
    workoutDayExerciseId: 'string',
    weekNumber: 'number',
    sets: 'number',
    reps: 'number',
  },
  userPrograms: { programId: 'string' },
  workoutLogs: { userProgramId: 'string', workoutDayId: 'string', weekNumber: 'number' },
  setLogs: {
    workoutLogId: 'string',
    exerciseId: 'string',
    setNumber: 'number',
    weightKg: 'number',
    reps: 'number',
  },
  trainingDays: { date: 'string', status: ['trained', 'rest', 'skipped', 'active'] },
  reminders: { title: 'string' },
  bodyMetrics: { date: 'string' },
  bodyMeasurements: { date: 'string', site: 'string', valueCm: 'number' },
  bodyGoals: {
    phase: ['cut', 'maintain', 'recomp', 'bulk'],
    startDate: 'string',
    startWeightKg: 'number',
    rateKgPerWeek: 'number',
    targetKcal: 'number',
    durationWeeks: 'number',
    checkinWeekday: 'number',
    proteinG: 'number',
    fatG: 'number',
    carbsG: 'number',
  },
  customFoods: { name: 'string', kcal: 'number' },
  foodBarcodes: { code: 'string', customFoodId: 'string' },
  foodLogs: {
    date: 'string',
    meal: ['breakfast', 'lunch', 'dinner', 'snack', 'other'],
    name: 'string',
    kcal: 'number',
  },
  exerciseNotes: { exerciseId: 'string', note: 'string' },
  exerciseSettings: { exerciseId: 'string' },
  calculationHistory: { calcId: 'string', inputs: 'object', primaryValue: 'string' },
  warmupRoutines: { kind: ['warmup', 'mobility'], name: 'string', steps: 'array' },
  injuries: { region: INJURY_REGIONS, startedOn: 'string', pain: 'number' },
  injuryUpdates: { injuryId: 'string', date: 'string', trend: INJURY_TRENDS },
  waterLogs: { date: 'string', ml: 'number' },
  foodFavorites: { foodId: 'string' },
  savedMeals: { name: 'string' },
  savedMealItems: { savedMealId: 'string', name: 'string', kcal: 'number' },
  recipes: { name: 'string' },
  recipeItems: { recipeId: 'string', name: 'string', grams: 'number', kcal: 'number' },
  // A fast is the food's alone: the full backup's importer skips a water `fasted` (`import.ts`).
  dayMarks: { date: 'string', kind: ['food', 'water'], status: ['unknown', 'fasted'] },
};

/**
 * The timestamps the importer revives into Dates (ISO text, or epoch-ms from an AI-written
 * file) and stores as the file has them. One that did not parse became NULL on the way in: a
 * nullable column lost it without a word, and a session's `startedAt` failed the whole import
 * on its NOT NULL — a raw SQLite error and a telemetry report for what is only a bad file.
 * Absent is fine (the column's default applies), and so is null where the column allows it.
 * `createdAt` falls back to now and `updatedAt` is always stamped, so neither is listed; a
 * test holds this table to the schema.
 */
export const TIMESTAMPS: Partial<Record<ImportTable, Record<string, 'notNull' | 'nullable'>>> = {
  userPrograms: { startedAt: 'nullable', completedAt: 'nullable' },
  workoutLogs: { startedAt: 'notNull', completedAt: 'nullable' },
  bodyGoals: { endedAt: 'nullable' },
};

/** What the importer can turn into a Date: ISO text or epoch milliseconds (as `new Date` reads them). */
const isTimestamp = (v: unknown): boolean =>
  (typeof v === 'string' || typeof v === 'number' || v instanceof Date) &&
  !Number.isNaN(new Date(v).getTime());

const rowIssues = (table: ImportTable, row: unknown, index: number): ImportIssue[] => {
  if (typeof row !== 'object' || row === null) return [{ table, index, field: '(row)' }];
  const r = row as Record<string, unknown>;
  const issues: ImportIssue[] = [];
  if (typeof r.id !== 'string' || !r.id) issues.push({ table, index, field: 'id' });
  for (const [field, spec] of Object.entries(REQUIRED[table])) {
    const v = r[field];
    const bad = Array.isArray(spec)
      ? typeof v !== 'string' || !spec.includes(v)
      : spec === 'array'
        ? !Array.isArray(v)
        : spec === 'object'
          ? typeof v !== 'object' || v === null || Array.isArray(v)
          : typeof v !== spec;
    if (bad) issues.push({ table, index, field });
  }
  for (const [field, nullability] of Object.entries(TIMESTAMPS[table] ?? {})) {
    const v = r[field];
    if (v === undefined) continue;
    const bad = v === null ? nullability === 'notNull' : !isTimestamp(v);
    if (bad) issues.push({ table, index, field });
  }
  return issues;
};

/** The envelope, then the rows of `tables`: a module's import checks only what it will write,
 * so a full backup's other tables can never block it. */
export const validateImport = (
  raw: unknown,
  tables: readonly ImportTable[] = IMPORT_TABLES,
): ImportValidation => {
  if (typeof raw !== 'object' || raw === null) return { ok: false, reason: 'invalid' };
  const doc = raw as Record<string, unknown>;
  if (doc.app !== 'metri' || typeof doc.exportVersion !== 'number') {
    return { ok: false, reason: 'invalid' };
  }
  if (
    !SUPPORTED_IMPORT_VERSIONS.includes(
      doc.exportVersion as (typeof SUPPORTED_IMPORT_VERSIONS)[number],
    )
  ) {
    return { ok: false, reason: 'version' };
  }
  if (typeof doc.data !== 'object' || doc.data === null) return { ok: false, reason: 'invalid' };

  const data = doc.data as Record<string, unknown>;
  const issues: ImportIssue[] = [];
  for (const table of tables) {
    const rows = data[table];
    if (rows === undefined) continue; // absent array = empty, fine
    if (!Array.isArray(rows)) return { ok: false, reason: 'invalid' };
    rows.forEach((row, i) => issues.push(...rowIssues(table, row, i)));
  }
  return issues.length ? { ok: false, reason: 'invalid', issues } : { ok: true };
};
