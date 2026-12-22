import { describe, expect, it } from 'vitest';

import { liveEffortNote } from '@/features/training/effort-anomalies';
import { buildExerciseSeries } from '@/features/training/exercise-trend';
import { EXERCISE_SEEDS } from '@/features/training/exercises.seed';
import { muscleBalance } from '@/features/training/muscle-load';
import { rowPlanOf, suggestSet } from '@/features/training/set-suggestion';
import type { Units } from '@/lib/storage';

import {
  DEMO_GROUP,
  DEMO_REST_SECONDS,
  demoLadder,
  EFFORT_CHECK,
  LAST_SESSIONS,
  sampleKg,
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

const suggestion = (last: keyof typeof LAST_SESSIONS, unit: Units) => {
  const session = sampleSession('last', 4, LAST_SESSIONS[last], unit, NOW);
  return suggestSet({
    row: rowPlanOf(DEMO_GROUP),
    anchorRow: null,
    anchorNumber: null,
    today: [],
    history: { sessions: [session], lastEver: { at: session.finishedAt, set: session.sets[0] } },
    priorToday: 0,
    plannedRestSeconds: DEMO_REST_SECONDS,
    loadless: false,
    sameWeightCue: false,
    machineKind: null,
    loads: demoLadder(unit),
    now: NOW,
  });
};

// The demos' words promise what the app's own rules do with their samples.
describe('the demo fixtures', () => {
  it.each(UNITS)('make the suggestion go up, hold and come down (%s)', (unit) => {
    const last = sampleKg(unit, 100, 225);
    const weight = (s: ReturnType<typeof suggestion>) => (s.kind === 'load' ? s.weightKg : NaN);
    expect(weight(suggestion('up', unit))).toBeGreaterThan(last);
    // Within one step of the bar's ladder: 5 kg there, 5 lb here (the lb ladder is finer).
    expect(Math.abs(weight(suggestion('hold', unit)) - last)).toBeLessThanOrEqual(2.5);
    expect(weight(suggestion('up', unit)) - last).toBeGreaterThan(2.5);
    expect(weight(suggestion('down', unit))).toBeLessThan(last);
  });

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
