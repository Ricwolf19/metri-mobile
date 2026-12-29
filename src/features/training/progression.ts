import type { Routine } from '@/db/schema';
import { kgToLb } from '@/features/bmr/calc';
import { roundHalf } from '@/lib/numbers';
import type { Units } from '@/lib/storage';

/**
 * Pure helpers for program periodization. Weeks are stored **routine-relative**
 * (1–N within a routine); the absolute program week is derived by summing the
 * durations of the routines that come before the current one.
 */

/** Absolute program week (1-based) from the current routine + routine-relative week. */
export const deriveProgramWeek = (
  routines: Routine[],
  currentRoutineId: string | null,
  currentWeek: number,
): number => {
  const ordered = [...routines].sort((a, b) => a.orderIndex - b.orderIndex);
  let weeksBefore = 0;
  for (const r of ordered) {
    if (r.id === currentRoutineId) break;
    weeksBefore += r.durationWeeks;
  }
  return weeksBefore + currentWeek;
};

/** Whether `week` (routine-relative) is the one the routine marks for testing maxes. */
export const isRmTestWeek = (
  routine: { rmTestWeek: number | null } | null | undefined,
  week: number,
): boolean => routine?.rmTestWeek != null && routine.rmTestWeek === week;

/** A test week outside the routine's length is meaningless: drop it rather than point past the end. */
export const clampRmTestWeek = (rmTestWeek: number | null, durationWeeks: number): number | null =>
  rmTestWeek != null && rmTestWeek >= 1 && rmTestWeek <= durationWeeks ? rmTestWeek : null;

/** Total weeks across every routine in a program. */
export const totalProgramWeeks = (routines: Routine[]): number =>
  routines.reduce((sum, r) => sum + r.durationWeeks, 0);

/**
 * Round a load to the nearest plate increment (2.5 kg) — the dev seed's
 * arithmetic. Every estimate is `strength.ts`'s.
 */
export const roundToPlate = (weightKg: number, increment = 2.5): number =>
  Math.max(0, Math.round(weightKg / increment) * increment);

/** Kg → display unit, rounded to 1 decimal (UI-facing, not stored). Body numbers. */
export const fromKg = (kg: number, unit: Units): number =>
  Math.round((unit === 'lb' ? kgToLb(kg) : kg) * 10) / 10;

/**
 * Kg → display unit to the nearest half: TRAINING numbers only (sets, volume,
 * top sets). A 62.26 reads 62.5 — plates come in halves and quarters, so finer
 * decimals are noise there. Body weight keeps `fromKg`: 0.3 kg matters.
 */
export const fromKgHalf = (kg: number, unit: Units): number =>
  roundHalf(unit === 'lb' ? kgToLb(kg) : kg);
