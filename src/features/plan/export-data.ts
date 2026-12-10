import { eq, inArray, isNull, and } from 'drizzle-orm';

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
  progressCheckins,
  progressPhotos,
  recipeItems,
  recipes,
  reminders,
  routines,
  savedMealItems,
  savedMeals,
  setLogs,
  trainingDays,
  userPrograms,
  users,
  warmupRoutines,
  waterLogs,
  weekConfigs,
  workoutDayExercises,
  workoutDays,
  workoutLogs,
} from '@/db/schema';

export const EXPORT_VERSION = 12;

/** What a file carries: everything (the full backup on /plan), or one module's tables —
 * @see TRAINING_TABLES / FOOD_TABLES in validate-import.ts, which the export tests hold these to. */
export type ExportScope = 'all' | 'training' | 'food';

/** The Train tab's tables. Enrolled trees are tagged with the enrollment id at every level;
 * custom authored templates hang off `programs.userId` with NULL userProgramId. */
const trainingData = (userId: string) => {
  const ups = db.select().from(userPrograms).where(eq(userPrograms.userId, userId)).all();
  const upIds = ups.map((p) => p.id);

  const ownPrograms = [
    ...db
      .select()
      .from(programs)
      .where(and(eq(programs.userId, userId), isNull(programs.userProgramId)))
      .all(),
    ...(upIds.length
      ? db.select().from(programs).where(inArray(programs.userProgramId, upIds)).all()
      : []),
  ];
  const programIds = ownPrograms.map((p) => p.id);

  const ownRoutines = programIds.length
    ? db.select().from(routines).where(inArray(routines.programId, programIds)).all()
    : [];
  const routineIds = ownRoutines.map((r) => r.id);

  const ownDays = routineIds.length
    ? db.select().from(workoutDays).where(inArray(workoutDays.routineId, routineIds)).all()
    : [];
  const dayIds = ownDays.map((d) => d.id);

  const ownSlots = dayIds.length
    ? db
        .select()
        .from(workoutDayExercises)
        .where(inArray(workoutDayExercises.workoutDayId, dayIds))
        .all()
    : [];
  const slotIds = ownSlots.map((s) => s.id);

  const ownConfigs = slotIds.length
    ? db.select().from(weekConfigs).where(inArray(weekConfigs.workoutDayExerciseId, slotIds)).all()
    : [];

  const logs = db.select().from(workoutLogs).where(eq(workoutLogs.userId, userId)).all();
  const logIds = logs.map((l) => l.id);

  return {
    exercises: db.select().from(exercises).where(eq(exercises.userId, userId)).all(),
    programs: ownPrograms,
    routines: ownRoutines,
    workoutDays: ownDays,
    workoutDayExercises: ownSlots,
    weekConfigs: ownConfigs,
    userPrograms: ups,
    workoutLogs: logs,
    setLogs: logIds.length
      ? db.select().from(setLogs).where(inArray(setLogs.workoutLogId, logIds)).all()
      : [],
    trainingDays: db.select().from(trainingDays).where(eq(trainingDays.userId, userId)).all(),
    exerciseNotes: db.select().from(exerciseNotes).where(eq(exerciseNotes.userId, userId)).all(),
    exerciseSettings: db
      .select()
      .from(exerciseSettings)
      .where(eq(exerciseSettings.userId, userId))
      .all(),
    // The lifter's own only: the shipped routines (NULL user) come with every install.
    warmupRoutines: db
      .select()
      .from(warmupRoutines)
      .where(and(eq(warmupRoutines.userId, userId), eq(warmupRoutines.isCustom, true)))
      .all(),
    // Local only (sync never carries them): the file is how a problem and its history travel.
    injuries: db.select().from(injuries).where(eq(injuries.userId, userId)).all(),
    injuryUpdates: db.select().from(injuryUpdates).where(eq(injuryUpdates.userId, userId)).all(),
  };
};

/** The Nutrition tab's tables: the lifter's own foods, every diary entry and every drink, the
 * diary's shortcuts — the stars, the saved meals and the recipes, each with its foods — and the
 * days marked unknown or fasted. */
const foodData = (userId: string) => ({
  customFoods: db.select().from(customFoods).where(eq(customFoods.userId, userId)).all(),
  // Local only (sync never carries them): the file is how the codes on those foods travel.
  foodBarcodes: db.select().from(foodBarcodes).where(eq(foodBarcodes.userId, userId)).all(),
  foodLogs: db.select().from(foodLogs).where(eq(foodLogs.userId, userId)).all(),
  waterLogs: db.select().from(waterLogs).where(eq(waterLogs.userId, userId)).all(),
  foodFavorites: db.select().from(foodFavorites).where(eq(foodFavorites.userId, userId)).all(),
  savedMeals: db.select().from(savedMeals).where(eq(savedMeals.userId, userId)).all(),
  savedMealItems: db.select().from(savedMealItems).where(eq(savedMealItems.userId, userId)).all(),
  recipes: db.select().from(recipes).where(eq(recipes.userId, userId)).all(),
  recipeItems: db.select().from(recipeItems).where(eq(recipeItems.userId, userId)).all(),
  // Local only (sync never carries them), like the codes: the file is how the marks travel.
  dayMarks: db.select().from(dayMarks).where(eq(dayMarks.userId, userId)).all(),
});

/** What only the full backup carries: body, reminders, calculator runs and the photo metadata. */
const otherData = (userId: string) => ({
  reminders: db.select().from(reminders).where(eq(reminders.userId, userId)).all(),
  bodyMetrics: db.select().from(bodyMetrics).where(eq(bodyMetrics.userId, userId)).all(),
  bodyMeasurements: db
    .select()
    .from(bodyMeasurements)
    .where(eq(bodyMeasurements.userId, userId))
    .all(),
  bodyGoals: db.select().from(bodyGoals).where(eq(bodyGoals.userId, userId)).all(),
  calculationHistory: db
    .select()
    .from(calculationHistory)
    .where(eq(calculationHistory.userId, userId))
    .all(),
  progressCheckins: db
    .select({
      id: progressCheckins.id,
      date: progressCheckins.date,
      note: progressCheckins.note,
    })
    .from(progressCheckins)
    .where(eq(progressCheckins.userId, userId))
    .all(),
  progressPhotos: db
    .select({
      id: progressPhotos.id,
      checkinId: progressPhotos.checkinId,
      kind: progressPhotos.kind,
      pose: progressPhotos.pose,
      durationMs: progressPhotos.durationMs,
      takenAt: progressPhotos.takenAt,
      weightKg: progressPhotos.weightKg,
      note: progressPhotos.note,
    })
    .from(progressPhotos)
    .where(eq(progressPhotos.userId, userId))
    .all(),
});

const profileOf = (userId: string) => {
  const [u] = db.select().from(users).where(eq(users.id, userId)).all();
  return u
    ? {
        displayName: u.displayName,
        sex: u.sex,
        age: u.age,
        heightCm: u.heightCm,
        weightKg: u.weightKg,
        activityLevel: u.activityLevel,
        bodyFatPct: u.bodyFatPct,
      }
    : null;
};

/** Everything the user owns as one JSON document, or one module's share of it (`scope`).
 * Identity/entitlement fields and device paths are excluded; ids ship for in-file integrity and
 * are regenerated on import. A module's file carries no profile: it is nobody's training or food.
 *
 * `progressPhotos` carries **metadata only** (the image files never leave the device, and the
 * on-disk paths are meaningless elsewhere). It ships so the weight/date timeline is extractable —
 * it is deliberately absent from IMPORT_TABLES, since a row without its file is unusable.
 *
 * v5 adds the two local-only tables (`exerciseNotes`, `calculationHistory`): sync never carries
 * them, so the file is the only way they leave the device. v6 adds `exerciseSettings` (the
 * per-exercise defaults, including the last load config); the `load` and `unilateral` columns
 * ride on rows that were already exported. v7 adds export-only `progressCheckins` (the sittings
 * the photos and clips belong to) and each media row's check-in, kind, pose and clip length —
 * still metadata only, never a path or a file. v8 adds the lifter's own `warmupRoutines` (the
 * shipped ones are the app's, never the lifter's to carry). v9 adds `waterLogs`, in the food
 * scope, and a diary entry may be filed under the `other` meal. v10 adds `foodBarcodes`, in the food
 * scope: the package codes on the lifter's own foods, local only like the notes. v11 adds the
 * diary's local-only shortcuts to the food scope: `foodFavorites`, `savedMeals` +
 * `savedMealItems` and `recipes` + `recipeItems` (a recipe's `foodId` is one of the
 * `customFoods`). v12 adds, all local only, `injuries` and `injuryUpdates` to the training scope
 * (each problem's program adaptations ride on it as ids the import remaps) and `dayMarks` to the
 * food scope: the days whose food or water the lifter marked unknown, or whose food they marked
 * fasted. */
export const buildExport = (userId: string, scope: ExportScope = 'all') => ({
  app: 'metri',
  exportVersion: EXPORT_VERSION,
  exportedAt: Date.now(),
  profile: scope === 'all' ? profileOf(userId) : null,
  data:
    scope === 'training'
      ? trainingData(userId)
      : scope === 'food'
        ? foodData(userId)
        : { ...trainingData(userId), ...foodData(userId), ...otherData(userId) },
});
