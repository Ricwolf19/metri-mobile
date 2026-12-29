import { describe, expect, it } from 'vitest';

import { effortModeFor } from '../effort-mode';
import { EXERCISE_SEEDS } from '../exercises.seed';
import { headShares } from '../muscle-load';
import type { MuscleHead } from '../muscles';
import { isBeginnerPreset, presetDayName, presetRoutineName, PROGRAM_SEEDS } from './index';
import { METRI_FOUNDATIONS } from './metri-foundations';
import type { ProgramSeed, SlotSeed, WeekSeed } from './types';

const byId = new Map(
  EXERCISE_SEEDS.map((e) => [
    e.id,
    { primary: e.primaryMuscles, secondary: e.secondaryMuscles, category: e.category },
  ]),
);
const program = (id: string): ProgramSeed => {
  const seed = PROGRAM_SEEDS.find((p) => p.id === id);
  if (!seed) throw new Error(`no preset ${id}`);
  return seed;
};
const setsOf = (week: WeekSeed): number =>
  week.setGroups?.reduce((n, group) => n + group.sets, 0) ?? week.sets;

/** A day's exercises in order, each with its first week's sets. */
const firstWeek = (exercises: SlotSeed[]) =>
  exercises.map((slot) => `${slot.exerciseId} ${setsOf(slot.weeks[0])}`);

/** The muscles the plan is written in, each a head or two of the catalogue's. */
const GROUPS = {
  glutes: ['glutes'],
  quads: ['quads'],
  hamstrings: ['hamstrings'],
  chest: ['chest', 'upper_chest'],
  back: ['lats', 'mid_back'],
  triceps: ['triceps'],
  biceps: ['biceps'],
} satisfies Record<string, MuscleHead[]>;

/** A phase's first-week sets per muscle: 1 where the exercise drives it, half where it helps. */
const weeklySets = (id: string, phase: number) => {
  const slots = program(id).routines[phase - 1].days.flatMap((d) => d.exercises);
  const of = (heads: MuscleHead[]) =>
    slots.reduce((sum, slot) => {
      const shares = headShares(byId.get(slot.exerciseId));
      return sum + setsOf(slot.weeks[0]) * Math.max(...heads.map((h) => shares.get(h) ?? 0));
    }, 0);
  return {
    total: slots.reduce((sum, slot) => sum + setsOf(slot.weeks[0]), 0),
    ...Object.fromEntries(Object.entries(GROUPS).map(([group, heads]) => [group, of(heads)])),
  };
};

// The owner's tables, 2026-12-28. The approved days, each opened by a compound lift.
const DAYS: Record<string, string[][][]> = {
  'metri-foundations-lower': [
    [
      [
        'barbell-back-squat 4',
        'barbell-bench-press 4',
        'supinated-lat-pulldown 4',
        'seated-barbell-press 4',
        'back-extension 2',
        'standing-calf-raise 4',
        'cable-crunch 4',
      ],
      [
        'hip-thrust 4',
        'leg-extension 4',
        'seated-leg-curl 3',
        'hip-abduction-machine 3',
        'incline-bench-press 4',
        'machine-row 4',
        'lateral-raise 3',
        'cable-crunch 4',
      ],
      [
        'barbell-back-squat 4',
        'romanian-deadlift 4',
        'leg-extension 4',
        'lying-leg-curl 3',
        'lat-pulldown 4',
        'barbell-curl 4',
        'standing-calf-raise 3',
      ],
    ],
    [
      [
        'barbell-back-squat 3',
        'hip-thrust 3',
        'leg-extension 4',
        'lying-leg-curl 4',
        'hip-abduction-machine 3',
        'standing-calf-raise 3',
        'cable-crunch 4',
      ],
      [
        'barbell-bench-press 3',
        'incline-bench-press 3',
        'close-grip-lat-pulldown 3',
        'machine-row 3',
        'seated-barbell-press 3',
        'lateral-raise 3',
        'barbell-curl 3',
        'close-grip-bench-press 3',
        'machine-crunch 3',
      ],
      [
        'barbell-back-squat 3',
        'romanian-deadlift 3',
        'leg-extension 4',
        'seated-leg-curl 4',
        'cable-glute-kickback 3',
        'standing-calf-raise 3',
        'cable-crunch 4',
      ],
    ],
  ],
  'metri-foundations-upper': [
    [
      [
        'barbell-bench-press 4',
        'barbell-back-squat 4',
        'supinated-lat-pulldown 4',
        'seated-barbell-press 4',
        'back-extension 2',
        'standing-calf-raise 4',
        'cable-crunch 4',
      ],
      [
        'barbell-bench-press 4',
        'incline-bench-press 4',
        'machine-fly 4',
        'seated-dumbbell-press 4',
        'machine-row 4',
        'lateral-raise 3',
        'close-grip-bench-press 3',
        'cable-crunch 4',
      ],
      [
        'lat-pulldown 5',
        'leg-press 4',
        'romanian-deadlift 4',
        'seated-cable-row 4',
        'machine-rear-delt-fly 3',
        'barbell-curl 4',
        'standing-calf-raise 3',
      ],
    ],
    [
      [
        'barbell-bench-press 3',
        'incline-bench-press 3',
        'close-grip-lat-pulldown 3',
        'seated-cable-row 4',
        'seated-barbell-press 3',
        'lateral-raise 3',
        'barbell-curl 4',
        'close-grip-bench-press 3',
      ],
      [
        'barbell-back-squat 3',
        'romanian-deadlift 3',
        'leg-extension 4',
        'lying-leg-curl 4',
        'standing-calf-raise 3',
        'cable-crunch 4',
      ],
      [
        'barbell-bench-press 3',
        'machine-fly 4',
        'wide-grip-lat-pulldown 4',
        'machine-row 4',
        'seated-dumbbell-press 3',
        'machine-rear-delt-fly 3',
        'barbell-curl 3',
        'close-grip-bench-press 3',
      ],
    ],
  ],
};

describe.each(Object.keys(DAYS))('%s', (id) => {
  it("starts on Foundations' own phase 1", () => {
    expect(program(id).routines[0]).toEqual(METRI_FOUNDATIONS.routines[0]);
  });

  it('plans the approved days in phases 2 and 3', () => {
    const planned = program(id)
      .routines.slice(1)
      .map((phase) => phase.days.map((day) => firstWeek(day.exercises)));
    expect(planned).toEqual(DAYS[id]);
  });

  it('runs three 4-week phases of three days and tests maxes in the last week', () => {
    expect(program(id).durationWeeks).toBe(12);
    expect(
      program(id).routines.map((r) => [r.orderIndex, r.durationWeeks ?? 4, r.days.length]),
    ).toEqual([
      [1, 4, 3],
      [2, 4, 3],
      [3, 4, 3],
    ]);
    expect(program(id).routines.map((r) => r.rmTestWeek)).toEqual([undefined, undefined, 4]);
  });

  it('takes every set to failure, on one rest per slot', () => {
    for (const slot of program(id).routines.flatMap((r) => r.days.flatMap((d) => d.exercises))) {
      expect(byId.has(slot.exerciseId), slot.exerciseId).toBe(true);
      expect(slot.weeks, slot.exerciseId).toHaveLength(4);
      expect([120, 180]).toContain(slot.restSeconds);
      for (const week of slot.weeks) {
        expect(week.toFailure, slot.exerciseId).toBe(true);
        expect(week.restSeconds).toBe(slot.restSeconds);
      }
    }
  });

  it('eases the sets off week by week in phase 3, as Foundations does', () => {
    const slots = program(id).routines[2].days.flatMap((d) => d.exercises);
    const totals = [0, 1, 2, 3].map((w) => slots.reduce((n, s) => n + setsOf(s.weeks[w]), 0));
    expect(totals).toEqual([...totals].sort((a, b) => b - a));
    expect(totals[3]).toBeLessThan(totals[0] * 0.75);
  });

  it('drops the reps on one weight in the main lifts of phase 3', () => {
    const bench = program(id)
      .routines[2].days.flatMap((d) => d.exercises)
      .find((s) => s.exerciseId === 'barbell-bench-press');
    expect(bench?.badges).toEqual(['Mismo peso']);
    expect(bench?.weeks.map((w) => w.setGroups?.map((g) => g.reps))).toEqual([
      [8, 6, 4],
      [8, 6, 4],
      [8, 6],
      [8, 6],
    ]);
  });

  it('asks for effort in plain words and opens its sets empty, like Foundations', () => {
    expect(isBeginnerPreset(id)).toBe(true);
    expect(effortModeFor(id, null)).toBe('simple');
  });

  it('names every phase and split in both languages', () => {
    for (const phase of program(id).routines) {
      const routineId = `${id}-${phase.slug}`;
      expect(presetRoutineName(id, routineId, '?', 'en')).toBe(phase.name);
      expect(presetRoutineName(id, routineId, '?', 'es')).toMatch(/^Fase \d — /);
      for (const day of phase.days) {
        const dayId = `${routineId}-${day.slug}`;
        expect(presetDayName(id, routineId, dayId, '?', 'en')).toBe(day.name);
        expect(presetDayName(id, routineId, dayId, '?', 'es')).not.toBe('?');
      }
    }
  });
});

describe('the sets a focus moves', () => {
  it('gives the lower body more and keeps the rest trained', () => {
    expect(weeklySets('metri-foundations-lower', 2)).toEqual({
      total: 81,
      glutes: 20,
      quads: 16,
      hamstrings: 17,
      chest: 10,
      back: 12,
      triceps: 6,
      biceps: 10,
    });
    expect(weeklySets('metri-foundations-lower', 3)).toEqual({
      total: 75,
      glutes: 18,
      quads: 14,
      hamstrings: 17,
      chest: 9,
      back: 6,
      triceps: 7.5,
      biceps: 6,
    });
  });

  it('gives the upper body more and keeps the rest trained', () => {
    expect(weeklySets('metri-foundations-upper', 2)).toEqual({
      total: 83,
      glutes: 13,
      quads: 8,
      hamstrings: 9,
      chest: 21.5,
      back: 17,
      triceps: 13,
      biceps: 12.5,
    });
    expect(weeklySets('metri-foundations-upper', 3)).toEqual({
      total: 74,
      glutes: 6,
      quads: 7,
      hamstrings: 8.5,
      chest: 19,
      back: 15,
      triceps: 13.5,
      biceps: 14.5,
    });
  });
});

/** Average weekly sets for some heads over weeks 5 to 12, however the routines split them. */
const averageSets = (id: string, heads: MuscleHead[]): number => {
  const later = program(id).routines.slice(1);
  const total = later
    .flatMap((r) => r.days.flatMap((d) => d.exercises))
    .reduce((sum, slot) => {
      const shares = headShares(byId.get(slot.exerciseId));
      const share = Math.max(...heads.map((h) => shares.get(h) ?? 0));
      return sum + share * slot.weeks.reduce((n, week) => n + setsOf(week), 0);
    }, 0);
  return total / 8;
};

// What each lead names, and nothing it does not: the upper version trains the chest a little less.
describe('the muscles a focus says it trains more', () => {
  const SHOULDERS: MuscleHead[] = ['front_delts', 'side_delts', 'rear_delts'];
  const more = (id: string, heads: MuscleHead[]) =>
    averageSets(id, heads) / averageSets(METRI_FOUNDATIONS.id, heads);

  it.each([
    ['metri-foundations-lower', GROUPS.glutes],
    ['metri-foundations-lower', GROUPS.quads],
    ['metri-foundations-lower', GROUPS.hamstrings],
    ['metri-foundations-upper', GROUPS.back],
    ['metri-foundations-upper', SHOULDERS],
    ['metri-foundations-upper', GROUPS.biceps],
  ] satisfies [string, MuscleHead[]][])('%s: %s', (id, heads) => {
    expect(more(id, heads)).toBeGreaterThan(1.25);
  });

  it('never promises the chest more', () => {
    expect(more('metri-foundations-upper', GROUPS.chest)).toBeLessThan(1);
  });
});
