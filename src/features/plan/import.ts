import { and, eq, getTableColumns, inArray, isNull } from 'drizzle-orm';

import { db } from '@/db/client';
import {
  bodyGoals,
  bodyMeasurements,
  bodyMetrics,
  calculationHistory,
  customFoods,
  dayMarks,
  exerciseNotes,
  exerciseSettings,
  exercises,
  foodBarcodes,
  foodFavorites,
  foodLogs,
  injuries,
  injuryUpdates,
  programs,
  recipeItems,
  recipes,
  reminders,
  routines,
  savedMealItems,
  savedMeals,
  setLogs,
  trainingDays,
  userPrograms,
  warmupRoutines,
  waterLogs,
  weekConfigs,
  workoutDayExercises,
  workoutDays,
  workoutLogs,
} from '@/db/schema';
import { clearFasted } from '@/features/nutrition/day-marks.repo';
import { markKey } from '@/features/nutrition/food-import';
import { clampPain } from '@/features/training/injuries/injuries.repo';
import { randomId } from '@/lib/crypto';

import {
  isRunning,
  measurementKey,
  planJsonImport,
  type HeldKeys,
  type ImportData,
  type ReviewPlan,
} from './import-review';
import { IMPORT_TABLES, validateImport, type ImportTable } from './validate-import';

// Parent-first (FK direction), same discipline as SYNC_TABLES.
const TABLES: Record<ImportTable, Parameters<typeof getTableColumns>[0]> = {
  exercises,
  programs,
  routines,
  workoutDays,
  workoutDayExercises,
  weekConfigs,
  userPrograms,
  workoutLogs,
  setLogs,
  trainingDays,
  reminders,
  bodyMetrics,
  bodyMeasurements,
  bodyGoals,
  customFoods,
  foodBarcodes,
  foodLogs,
  exerciseNotes,
  exerciseSettings,
  calculationHistory,
  warmupRoutines,
  injuries,
  injuryUpdates,
  waterLogs,
  foodFavorites,
  savedMeals,
  savedMealItems,
  recipes,
  recipeItems,
  dayMarks,
};

type Row = Record<string, unknown>;

/** Replace any string that matches an exported id — including inside JSON
 * payloads (planned snapshots, alternative-exercise lists) — with its fresh id.
 * Ids not present in the file (e.g. seeded exercises) pass through untouched. */
const remapDeep = (value: unknown, ids: Map<string, string>): unknown => {
  if (typeof value === 'string') return ids.get(value) ?? value;
  if (Array.isArray(value)) return value.map((v) => remapDeep(v, ids));
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value as Row).map(([k, v]) => [k, remapDeep(v, ids)]));
  }
  return value;
};

export type ImportSummary = Record<ImportTable, number>;

/** Additive, transactional restore into `userId` — contract in
 * @see src/features/plan/AGENTS.md (How a JSON import writes).
 * `tables` scopes it to one module's share of the file (the Train tab passes TRAINING_TABLES). */
export const importUserData = (
  userId: string,
  doc: { data: Partial<Record<ImportTable, Row[]>> },
  tables: readonly ImportTable[] = IMPORT_TABLES,
): ImportSummary => importRows(userId, doc, tables).summary;

/** `importUserData` plus the file id → fresh id map, for a caller that opens what it wrote
 * (a program received by QR goes through here — @see program-share.ts). */
export const importRows = (
  userId: string,
  doc: { data: Partial<Record<ImportTable, Row[]>> },
  tables: readonly ImportTable[] = IMPORT_TABLES,
): { summary: ImportSummary; ids: ReadonlyMap<string, string> } => {
  const data = doc.data;
  // Parent-first whatever order the caller named them in; a table outside the scope is never
  // read, and its ids stay out of the map, so nothing in scope is rewritten to point at it.
  const scope = IMPORT_TABLES.filter((t) => tables.includes(t));
  const ids = new Map<string, string>();
  for (const table of scope) {
    for (const row of data[table] ?? []) {
      if (typeof row.id === 'string') ids.set(row.id, randomId());
    }
  }

  const summary = Object.fromEntries(IMPORT_TABLES.map((t) => [t, 0])) as ImportSummary;

  db.transaction((tx) => {
    // A user has one ACTIVE phase (newest row with `endedAt` NULL). An import is
    // additive, so a second active phase arriving from a file is closed on the
    // way in rather than silently competing with the one already running.
    let hasActiveGoal =
      tx
        .select({ id: bodyGoals.id })
        .from(bodyGoals)
        .where(and(eq(bodyGoals.userId, userId), isNull(bodyGoals.endedAt)))
        .all().length > 0;
    // Same for the program: the one running on the device wins, and a file's own running
    // enrollment lands abandoned (its sessions stay, as abandoning always keeps them).
    let hasRunningProgram =
      tx
        .select({ id: userPrograms.id })
        .from(userPrograms)
        .where(
          and(eq(userPrograms.userId, userId), inArray(userPrograms.status, ['active', 'paused'])),
        )
        .all().length > 0;

    for (const table of scope) {
      const rows = data[table] ?? [];
      if (!rows.length) continue;
      const schema = TABLES[table];
      const columns = getTableColumns(schema);

      for (const raw of rows) {
        // A package code rides on one of the file's own foods; one whose food is not in the
        // file would point at nothing.
        if (table === 'foodBarcodes' && !ids.has(String(raw.customFoodId))) continue;
        // So does an update on one of the file's problems: without it, it would be no one's.
        if (table === 'injuryUpdates' && !ids.has(String(raw.injuryId))) continue;
        // A fast is the food's alone; water has none.
        if (table === 'dayMarks' && raw.kind === 'water' && raw.status === 'fasted') continue;
        const row = remapDeep(raw, ids) as Row;
        const value: Row = {};
        for (const [name, col] of Object.entries(columns)) {
          if (!(name in row)) continue;
          let v: unknown = row[name];
          // Timestamps serialize as ISO strings (or epoch-ms from AI-written
          // files); revive them into Dates for the driver. `validateImport` has
          // refused a kept one that does not parse (`TIMESTAMPS`): what is left to
          // fall to null here is a `createdAt`, which then reads as now.
          if (col.columnType === 'SQLiteTimestamp' && v != null && !(v instanceof Date)) {
            const d = new Date(v as string | number);
            v = Number.isNaN(d.getTime()) ? null : d;
          }
          value[name] = v;
        }
        // A pain score is a whole number from 0 to 10 wherever it is written: an AI-written
        // "7.5" or "50" lands as 8 or 10, never read back as "50/10".
        if ((table === 'injuries' || table === 'injuryUpdates') && value.pain != null) {
          value.pain = clampPain(Number(value.pain));
        }
        // Ownership is never trusted from the file, nor left to it: a required owner is the
        // importer even when the file omits it. A nullable NULL stays NULL (an enrolled
        // copy's tree rows own nothing directly).
        if ('userId' in columns && (value.userId != null || columns.userId.notNull)) {
          value.userId = userId;
        }
        // What a file creates is the lifter's own. Without this, an AI-written exercise or
        // template (no `userId`, no `isCustom`) read as one metri ships: a catalog entry or a
        // "Recommended" program nobody could edit or delete. An enrolled copy's row stays as is.
        if (
          table === 'exercises' ||
          table === 'warmupRoutines' ||
          (table === 'programs' && value.userProgramId == null)
        ) {
          value.userId = userId;
          value.isCustom = true;
        }
        // Stamp now so premium sync sees the rows as fresh local changes.
        if ('updatedAt' in columns) value.updatedAt = new Date();
        if ('createdAt' in columns && !(value.createdAt instanceof Date)) {
          value.createdAt = new Date();
        }

        if (table === 'bodyGoals' && value.endedAt == null) {
          if (hasActiveGoal) value.endedAt = new Date();
          hasActiveGoal = true;
        }
        if (table === 'userPrograms' && isRunning(value.status)) {
          if (hasRunningProgram) value.status = 'abandoned';
          hasRunningProgram = true;
        }

        const insert = tx.insert(schema).values(value as never);
        // Unique per (user, date[, site]) — an existing day always wins over the file.
        // Same for a note or a setting: one per (user, exercise), and the one on the
        // device is the lifter's latest word. `exerciseId` already went through the id
        // map, so one on an imported custom exercise lands on the fresh copy (no conflict).
        // A package code is one per (user, code): the food the device already finds it by wins.
        // A star is one per (user, food): one already on a catalogue food stays as it is.
        // A day mark is one per (user, day, kind): the device's mark wins.
        if (
          table === 'dayMarks' ||
          table === 'foodFavorites' ||
          table === 'trainingDays' ||
          table === 'bodyMetrics' ||
          table === 'bodyMeasurements' ||
          table === 'exerciseNotes' ||
          table === 'exerciseSettings' ||
          table === 'foodBarcodes'
        ) {
          insert.onConflictDoNothing().run();
        } else insert.run();
        summary[table] += 1;
      }
    }

    // A fast never stands beside food (`nutrition/day-marks.ts`): one the file's entries fill,
    // or one the file brings to a day the lifter already logged, goes.
    const dates = (['foodLogs', 'dayMarks'] as const)
      .filter((t) => scope.includes(t))
      .flatMap((t) => (data[t] ?? []).map((r) => String(r.date)));
    if (dates.length) {
      const eaten = tx
        .selectDistinct({ date: foodLogs.date })
        .from(foodLogs)
        .where(and(eq(foodLogs.userId, userId), inArray(foodLogs.date, [...new Set(dates)])))
        .all();
      clearFasted(
        tx,
        userId,
        eaten.map((e) => e.date),
      );
    }
  });

  return { summary, ids };
};

/** A file as `readJsonImport` passed it: its rows, by table. */
export type ImportDoc = { data: ImportData };

export type JsonRead =
  { ok: true; doc: ImportDoc } | { ok: false; reason: 'invalid' | 'version' | 'empty' };

/**
 * A picked .json file's text, scoped to `tables`: parsed (a UTF-8 BOM some editors write is not
 * the file's fault) and validated over the rows it would write. Nothing is written: the review
 * shows what it brings first (`previewJsonImport`), and Import writes it (`importUserData`).
 * `empty` is a valid file with nothing in scope — a food export picked on the Train tab.
 */
export const readJsonImport = (
  text: string,
  tables: readonly ImportTable[] = IMPORT_TABLES,
): JsonRead => {
  let raw: unknown;
  try {
    raw = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    return { ok: false, reason: 'invalid' };
  }
  const check = validateImport(raw, tables);
  if (!check.ok) return { ok: false, reason: check.reason };
  const doc = raw as ImportDoc;
  if (!tables.some((table) => doc.data[table]?.length)) return { ok: false, reason: 'empty' };
  return { ok: true, doc };
};

/** What `userId` already holds that importing `data` would meet (`HeldKeys`): read only for the
 * tables in scope that the file has rows in. */
const heldForImport = (
  userId: string,
  data: ImportData,
  tables: readonly ImportTable[],
): HeldKeys => {
  const wants = (table: ImportTable) => tables.includes(table) && !!data[table]?.length;
  const keys: HeldKeys['keys'] = {};
  if (wants('trainingDays')) {
    keys.trainingDays = db
      .select({ date: trainingDays.date })
      .from(trainingDays)
      .where(eq(trainingDays.userId, userId))
      .all()
      .map((r) => r.date);
  }
  if (wants('bodyMetrics')) {
    keys.bodyMetrics = db
      .select({ date: bodyMetrics.date })
      .from(bodyMetrics)
      .where(eq(bodyMetrics.userId, userId))
      .all()
      .map((r) => r.date);
  }
  if (wants('bodyMeasurements')) {
    keys.bodyMeasurements = db
      .select({ date: bodyMeasurements.date, site: bodyMeasurements.site })
      .from(bodyMeasurements)
      .where(eq(bodyMeasurements.userId, userId))
      .all()
      .map((r) => measurementKey(r.date, r.site));
  }
  if (wants('exerciseNotes')) {
    keys.exerciseNotes = db
      .select({ exerciseId: exerciseNotes.exerciseId })
      .from(exerciseNotes)
      .where(eq(exerciseNotes.userId, userId))
      .all()
      .map((r) => r.exerciseId);
  }
  if (wants('exerciseSettings')) {
    keys.exerciseSettings = db
      .select({ exerciseId: exerciseSettings.exerciseId })
      .from(exerciseSettings)
      .where(eq(exerciseSettings.userId, userId))
      .all()
      .map((r) => r.exerciseId);
  }
  if (wants('foodBarcodes')) {
    keys.foodBarcodes = db
      .select({ code: foodBarcodes.code })
      .from(foodBarcodes)
      .where(eq(foodBarcodes.userId, userId))
      .all()
      .map((r) => r.code);
  }
  if (wants('foodFavorites')) {
    keys.foodFavorites = db
      .select({ foodId: foodFavorites.foodId })
      .from(foodFavorites)
      .where(eq(foodFavorites.userId, userId))
      .all()
      .map((r) => r.foodId);
  }
  // The marks: the device's own per day and kind, and which of the file's days already hold
  // food (no fast stays beside it).
  let foodDays: string[] | undefined;
  if (wants('dayMarks')) {
    keys.dayMarks = db
      .select({ date: dayMarks.date, kind: dayMarks.kind })
      .from(dayMarks)
      .where(eq(dayMarks.userId, userId))
      .all()
      .map(markKey);
    const days = [...new Set((data.dayMarks ?? []).map((r) => String(r.date)))];
    foodDays = db
      .selectDistinct({ date: foodLogs.date })
      .from(foodLogs)
      .where(and(eq(foodLogs.userId, userId), inArray(foodLogs.date, days)))
      .all()
      .map((r) => r.date);
  }
  return {
    keys,
    foodDays,
    runningProgram:
      wants('userPrograms') &&
      db
        .select({ id: userPrograms.id })
        .from(userPrograms)
        .where(
          and(eq(userPrograms.userId, userId), inArray(userPrograms.status, ['active', 'paused'])),
        )
        .all().length > 0,
    activePhase:
      wants('bodyGoals') &&
      db
        .select({ id: bodyGoals.id })
        .from(bodyGoals)
        .where(and(eq(bodyGoals.userId, userId), isNull(bodyGoals.endedAt)))
        .all().length > 0,
  };
};

/** What importing `doc` into `userId` would do right now — the review's plan — without writing.
 * `foodName` names a star on a food the file does not carry. */
export const previewJsonImport = (
  userId: string,
  doc: ImportDoc,
  tables: readonly ImportTable[],
  foodName: (id: string) => string | null,
): ReviewPlan =>
  planJsonImport(doc.data, tables, heldForImport(userId, doc.data, tables), foodName);
