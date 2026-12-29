import { describe, expect, it } from 'vitest';

import { liveEffortNote } from '@/features/training/effort-anomalies';
import { buildExerciseSeries } from '@/features/training/exercise-trend';
import { EXERCISE_SEEDS } from '@/features/training/exercises.seed';
import { muscleBalance } from '@/features/training/muscle-load';
import type { Units } from '@/lib/storage';

import {
  EFFORT_CHECK,
  sampleMuscleIndex,
  sampleRated,
  sampleSession,
  SAMPLE_WEEK_EXERCISES,
  sampleWeekSets,
  TREND_NEXT,
  TREND_WEEKS,
} from './fixtures';

const NOW = new Date(2026, 11, 21, 18).getTime();
const DAY = 86_400_000;
const UNITS: Units[] = ['kg', 'lb'];

// The demos' words promise what the app's own rules do with their samples.
describe('the demo fixtures', () => {
  it.each(UNITS)('read the effort check as underestimated (%s)', (unit) => {
    const at = NOW - 4 * DAY;
    const note = liveEffortNote(
      { at, sets: sampleRated([EFFORT_CHECK.before], unit, at) },
      sampleRated([EFFORT_CHECK.today], unit, NOW),
      NOW,
    );
    expect(note?.kind).toBe('underestimated');
  });

  it('sets a record with the heavier session the trend demo adds', () => {
    const weeks = [...TREND_WEEKS, TREND_NEXT];
    const points = buildExerciseSeries(
      weeks.map((sets, i) => sampleSession(`w${i}`, (weeks.length - i) * 7, sets, 'kg', NOW)),
      { loadless: false },
    );
    expect(points.at(-1)?.record).not.toBeNull();
  });

  it('names catalogue exercises, so the body map fills', () => {
    const ids = new Set(EXERCISE_SEEDS.map((e) => e.id));
    for (const id of SAMPLE_WEEK_EXERCISES) expect(ids.has(id)).toBe(true);
    const balance = muscleBalance(sampleWeekSets(NOW), sampleMuscleIndex());
    expect(balance.find((b) => b.head === 'chest')?.sets).toBeGreaterThan(0);
    expect(balance.some((b) => b.status === 'untrained')).toBe(true);
  });
});
