import type { SetGroup, SetLog } from '@/db/schema';
import { lbToKg } from '@/features/bmr/calc';
import type { Per100 } from '@/features/nutrition/foods';
import type { Targets } from '@/features/nutrition/reports';
import { EXERCISE_SEEDS } from '@/features/training/exercises.seed';
import { loadLadder, type LoadLadder } from '@/features/training/load-rounding';
import type { LoadedSet, MuscleIndex } from '@/features/training/muscle-load';
import { barsFor, DEFAULT_DUMBBELL_RACK, type Bar } from '@/features/training/plate-math';
import { rateSets, type RatedSession, type RatedSet } from '@/features/training/strength';
import type { TranslationKey } from '@/i18n/en';
import type { Units } from '@/lib/storage';

/**
 * The guides' live examples' sample data: static, in kg AND lb so a lb gym
 * reads round lb plates (225, not 220.46), and dated from the moment the demo
 * mounts so "4 days ago" stays true. Everything here is pure: a demo writes
 * nothing and reads no table (`sandbox.test.ts`).
 */

const DAY_MS = 86_400_000;

/** One sample set: its weight in kg and in lb, the reps and the reps in reserve. */
export type SampleSet = { kg: number; lb: number; reps: number; rir: number };

const set = (kg: number, lb: number, reps: number, rir: number): SampleSet => ({
  kg,
  lb,
  reps,
  rir,
});

/** A sample weight as the app stores it (kg), from the number the lifter's gym loads. */
export const sampleKg = (unit: Units, kg: number, lb: number): number =>
  unit === 'lb' ? lbToKg(lb) : kg;

/** The exercise every training demo shows. */
const DEMO_EXERCISE_ID = 'barbell-bench-press';

/** The planned sets: 3 × 8–10 at 1–2 reps in reserve. */
export const DEMO_GROUP: SetGroup = { sets: 3, reps: 8, repsMax: 10, rirMin: 1, rirMax: 2 };

/** The rest the plan asks between sets, in seconds. */
export const DEMO_REST_SECONDS = 90;

/** The demos' bar: the gym's standard one (20 kg, 45 lb). */
export const demoBar = (unit: Units): Bar => barsFor(unit)[0];

/** How a bar's loads round: its weight, then two of the smallest plate. */
export const demoLadder = (unit: Units): LoadLadder =>
  loadLadder({
    mode: { mode: 'perSide', baseKg: demoBar(unit).kg, sides: 2 },
    equipment: 'barbell',
    unit,
    rack: DEFAULT_DUMBBELL_RACK[unit],
    stack: null,
  });

/** The plates on ONE side to start from, in the display unit: 100 kg, or 225 lb. */
export const DEMO_SIDE_PLATES: Record<Units, number[]> = { kg: [25, 15], lb: [45, 45] };

/** A session `daysAgo` before `now`, its sets rated as the history queries rate them. */
export const sampleSession = (
  id: string,
  daysAgo: number,
  sets: readonly SampleSet[],
  unit: Units,
  now: number,
): RatedSession => {
  const at = now - daysAgo * DAY_MS;
  return {
    logId: id,
    startedAt: at,
    finishedAt: at,
    prior: 0,
    sets: sampleRated(sets, unit, at),
  };
};

export const sampleRated = (sets: readonly SampleSet[], unit: Units, at: number): RatedSet[] =>
  rateSets(
    sets.map((s) => ({
      weightKg: sampleKg(unit, s.kg, s.lb),
      reps: s.reps,
      rir: s.rir,
      isFailure: false,
      restBeforeSeconds: DEMO_REST_SECONDS,
      load: null,
      createdAt: new Date(at),
    })),
  );

/** A logged set as the session's rows read it: never written anywhere. */
export const sampleSetLog = (
  n: number,
  weightKg: number,
  reps: number,
  rir: number | null,
): SetLog => ({
  id: `demo-${n}`,
  workoutLogId: 'demo',
  exerciseId: DEMO_EXERCISE_ID,
  setNumber: n,
  weightKg,
  reps,
  rpe: null,
  rir,
  isWarmup: false,
  isFailure: false,
  notes: null,
  restBeforeSeconds: null,
  load: null,
  createdAt: new Date(0),
  updatedAt: null,
});

/** Last session, three ways: over the range (the load goes up), in it (holds), under it (drops). */
export type LastSession = 'up' | 'hold' | 'down';

export const LAST_SESSIONS: Record<LastSession, SampleSet[]> = {
  up: [set(100, 225, 11, 2), set(100, 225, 10, 2), set(100, 225, 10, 1)],
  hold: [set(100, 225, 9, 2), set(100, 225, 8, 2), set(100, 225, 8, 1)],
  down: [set(100, 225, 6, 1), set(100, 225, 5, 1), set(100, 225, 5, 0)],
};

/** The effort check's case: last time 100 × 8 at RIR 2, today more weight for the same reps and reserve. */
export const EFFORT_CHECK = {
  before: set(100, 225, 8, 2),
  today: set(102.5, 230, 8, 2),
};

/** Eight weekly bench sessions, oldest first, each its top set and two back-off sets. */
export const TREND_WEEKS: SampleSet[][] = [
  [set(90, 200, 8, 2), set(90, 200, 8, 2)],
  [set(92.5, 205, 8, 2), set(92.5, 205, 7, 2)],
  [set(92.5, 205, 9, 2), set(92.5, 205, 8, 2)],
  [set(95, 210, 8, 2), set(95, 210, 8, 1)],
  [set(95, 210, 9, 2), set(95, 210, 8, 2)],
  [set(97.5, 215, 8, 2), set(97.5, 215, 8, 1)],
  [set(97.5, 215, 9, 1), set(97.5, 215, 8, 1)],
  [set(100, 220, 8, 2), set(100, 220, 8, 1)],
];

/** The session the trend demo adds: a new best. */
export const TREND_NEXT: SampleSet[] = [set(102.5, 225, 8, 2), set(102.5, 225, 7, 1)];

/** The day's targets: a phase of 2,400 kcal. */
export const DEMO_TARGETS: Targets = { kcal: 2400, proteinG: 170, carbsG: 270, fatG: 70 };

/** What the day already holds: breakfast and lunch. */
export const DEMO_DAY: Per100 = { kcal: 1310, proteinG: 88, carbsG: 150, fatG: 38, fiberG: 17 };

/** A food the lifter may add, and its amount. */
export type SampleFood = { id: string; name: TranslationKey; grams: number; per100: Per100 };

export const SAMPLE_FOODS: SampleFood[] = [
  {
    id: 'chicken',
    name: 'demo.food.chicken',
    grams: 150,
    per100: { kcal: 165, proteinG: 31, carbsG: 0, fatG: 3.6, fiberG: 0 },
  },
  {
    id: 'rice',
    name: 'demo.food.rice',
    grams: 200,
    per100: { kcal: 130, proteinG: 2.7, carbsG: 28, fatG: 0.3, fiberG: 0.4 },
  },
  {
    id: 'yogurt',
    name: 'demo.food.yogurt',
    grams: 170,
    per100: { kcal: 97, proteinG: 9, carbsG: 3.9, fatG: 5, fiberG: 0 },
  },
];

/** A sample training week: each exercise and its working sets, by day of the week (0 = Monday). */
const WEEK: { exerciseId: string; day: number; sets: number }[] = [
  { exerciseId: 'barbell-bench-press', day: 0, sets: 4 },
  { exerciseId: 'barbell-back-squat', day: 1, sets: 4 },
  { exerciseId: 'barbell-row', day: 0, sets: 4 },
  { exerciseId: 'romanian-deadlift', day: 1, sets: 3 },
  { exerciseId: 'overhead-press', day: 3, sets: 3 },
  { exerciseId: 'lat-pulldown', day: 3, sets: 4 },
  { exerciseId: 'barbell-bench-press', day: 3, sets: 3 },
  { exerciseId: 'barbell-back-squat', day: 4, sets: 3 },
];

/** The week's sets as the muscle models read them, ending the day before `now`. */
export const sampleWeekSets = (now: number): LoadedSet[] =>
  WEEK.flatMap(({ exerciseId, day, sets }) =>
    Array.from({ length: sets }, () => ({
      exerciseId,
      reps: 8,
      weightKg: 60,
      rir: 2,
      isFailure: false,
      at: now - (6 - day) * DAY_MS,
    })),
  );

/** The sample week's exercises and the muscles each trains, from the built-in catalogue. */
export const sampleMuscleIndex = (): MuscleIndex =>
  new Map(
    EXERCISE_SEEDS.filter((e) => WEEK.some((w) => w.exerciseId === e.id)).map((e) => [
      e.id,
      {
        primary: e.primaryMuscles,
        secondary: e.secondaryMuscles,
        category: e.category,
        equipment: e.equipment,
      },
    ]),
  );

/** The ids the sample week names: held to the catalogue by a test. */
export const SAMPLE_WEEK_EXERCISES: readonly string[] = [...new Set(WEEK.map((w) => w.exerciseId))];
