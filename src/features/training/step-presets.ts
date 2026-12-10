/**
 * The session's ± presets (owner's call, 2026-12-01): a tap on a − / + moves
 * its number by the button's preset; a hold opens a strip of the values below
 * (`StepStrip`), where a tap applies one ONCE and a hold keeps it as the
 * preset — a device setting (`settings.weightStep`, `repsStep`). The rest
 * timer left the pattern (owner's call, 2026-12-10): its one ± opens a sheet
 * (`rest-adjust.ts`).
 */

/** Plate-sized jumps for the weight, in the session's unit. */
export const WEIGHT_STEPS = [0.5, 1, 1.25, 2.5, 5, 10] as const;
/** Small ones for the reps: past five, typing is faster. */
export const REPS_STEPS = [1, 2, 3, 4, 5] as const;

/** The sign a − / + writes before its amount: the typographic minus, as every change reads. */
export const stepSign = (sign: 1 | -1): string => (sign > 0 ? '+' : '−');

type StepAction = { name: string; label: string };

/**
 * What a hold offers, as a ± button's screen-reader actions (a screen reader
 * cannot hold): every other value once, then every other value kept as the
 * preset — the strip's taps and holds, in that order. The preset itself is the
 * button's own press.
 */
export const stepActions = (
  steps: readonly number[],
  preset: number,
  label: { once: (step: number) => string; keep: (step: number) => string },
): StepAction[] => {
  const others = steps.filter((n) => n !== preset);
  return [
    ...others.map((n) => ({ name: `once:${n}`, label: label.once(n) })),
    ...others.map((n) => ({ name: `keep:${n}`, label: label.keep(n) })),
  ];
};

/** The step an action from `stepActions` names, and what to do with it; null for any other. */
export const readStepAction = (name: string): { kind: 'once' | 'keep'; step: number } | null => {
  const match = /^(once|keep):(\d+(?:\.\d+)?)$/.exec(name);
  if (!match) return null;
  return { kind: match[1] === 'once' ? 'once' : 'keep', step: Number(match[2]) };
};
