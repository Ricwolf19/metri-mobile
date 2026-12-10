import { exerciseMuscleFill } from './muscle-colors';
import { headShares, type ExerciseMuscles } from './muscle-load';
import type { MuscleHead } from './muscles';
import type { VisualId } from './exercise-visuals';

/**
 * The picture on the front of an exercise's finish card (owner's call,
 * 2026-12-10): its still where the exercise has frames, else a body map of the
 * muscles it trains — the prime movers in the brand, the helpers at half — on
 * the side of the figure that shows more of them.
 */
export type DoneArt =
  | { kind: 'still'; visualId: VisualId }
  | {
      kind: 'muscles';
      fills: ReadonlyMap<MuscleHead, { color: string; weight: number }>;
      side: 'front' | 'back';
    };

/** The side of the figure each head is seen from best (the library draws some on both). */
const BACK_HEADS: ReadonlySet<MuscleHead> = new Set<MuscleHead>([
  'lats',
  'mid_back',
  'lower_back',
  'traps',
  'rear_delts',
  'triceps',
  'hamstrings',
  'glutes',
  'calves',
]);

/** The side showing more of the work (shares summed: a prime mover counts double a helper); a tie faces front. */
export const figureSide = (shares: ReadonlyMap<MuscleHead, number>): 'front' | 'back' => {
  let front = 0;
  let back = 0;
  for (const [head, share] of shares) {
    if (BACK_HEADS.has(head)) back += share;
    else front += share;
  }
  return back > front ? 'back' : 'front';
};

/**
 * The card's art: the still when there is one, else the muscles. An exercise
 * that names none still has a category (`headShares` falls back to it); one the
 * index does not know draws the bare figure.
 */
export const doneArt = (
  visualId: VisualId | null,
  muscles: ExerciseMuscles | null,
  theme: { brand: string },
): DoneArt => {
  if (visualId) return { kind: 'still', visualId };
  const shares = headShares(muscles ?? undefined);
  const fills = new Map<MuscleHead, { color: string; weight: number }>();
  for (const [head, share] of shares) {
    fills.set(head, { color: exerciseMuscleFill(theme, share >= 1), weight: share });
  }
  return { kind: 'muscles', fills, side: figureSide(shares) };
};
