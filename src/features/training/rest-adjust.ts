import type { TFunction } from '@/i18n';
import { mmss } from '@/lib/duration';
import { parseInteger } from '@/lib/numbers';

import { MAX_REST_SECONDS, shiftRestEnd } from './rest-state';
import { stepSign } from './step-presets';

/**
 * The rest timer's ONE ± (owner's call, 2026-12-10: the "−" and "+" pair, each
 * on a preset and a hold for the rest, went): a tap opens a sheet holding every
 * change at once — quick shifts, "Set rest to" presets and a custom duration
 * typed or stepped — each applied by one tap. A screen reader gets the same
 * choices as the button's actions. The cap is `rest-state`'s, where the end is
 * set (`MAX_REST_SECONDS`); nothing here can reach past it.
 */

/** The quick shifts, in seconds: back a little, on a little, a minute more. */
export const REST_SHIFTS: readonly number[] = [-30, -15, 15, 30, 60];

/** "Set rest to": the common rests, never past the cap. */
export const REST_PRESETS: readonly number[] = [60, 90, 120, 180, 300].filter(
  (s) => s <= MAX_REST_SECONDS,
);

/** The shortest custom rest: a shorter one is no rest. */
export const CUSTOM_REST_MIN = 5;
/** The custom duration's − / + step, along the quarter minutes. */
export const CUSTOM_REST_STEP = 15;

/** "45 s", "2 min", "90 s": a rest amount, whole minutes as minutes. */
export const restAmount = (seconds: number, t: TFunction): string =>
  seconds % 60 === 0
    ? t('training.restMinutes', { n: seconds / 60 })
    : t('training.restSeconds', { n: seconds });

/** "+30 s", "−1 min": a shift as its button writes it, with the typographic minus. */
export const shiftText = (seconds: number, t: TFunction): string =>
  `${stepSign(seconds < 0 ? -1 : 1)}${restAmount(Math.abs(seconds), t)}`;

/** What the countdown reads at `now`: whole seconds left (`RestTimer`'s rounding), 0 once over. */
export const restShown = (endsAt: number, now: number): number =>
  Math.max(0, Math.ceil((endsAt - now) / 1000));

/**
 * The shift that makes the countdown read `target` (whole seconds): a rest
 * keeps its start (the progress line reads against the new length), and one
 * already over restarts from now — `shiftRestEnd`'s rules, which the screen's
 * `extendRest` applies.
 */
export const shiftToReach = (target: number, endsAt: number, now: number): number =>
  target - restShown(endsAt, now);

/** What the countdown reads after a shift of `seconds`; null when the shift ends the rest. */
export const shownAfterShift = (endsAt: number, now: number, seconds: number): number | null => {
  const next = shiftRestEnd(endsAt, now, seconds);
  return next == null ? null : restShown(next, now);
};

const clampCustom = (seconds: number): number =>
  Math.min(MAX_REST_SECONDS, Math.max(CUSTOM_REST_MIN, seconds));

/**
 * The custom duration the sheet opens on: the countdown as it stands, up to the
 * next 5 s, or a minute once the rest is over.
 */
export const customRestSeed = (shown: number): number =>
  shown > 0 ? clampCustom(Math.ceil(shown / 5) * 5) : 60;

/** A duration as the custom fields write it: whole minutes, then two-digit seconds. */
export const customRestFields = (seconds: number): { minutes: string; seconds: string } => ({
  minutes: String(Math.floor(seconds / 60)),
  seconds: String(seconds % 60).padStart(2, '0'),
});

/**
 * The custom duration from its two fields, either left empty reading as 0 (so
 * "90" seconds alone is 1:30); null while a field holds no whole number or the
 * total falls outside `CUSTOM_REST_MIN`…`MAX_REST_SECONDS` — never clamped
 * silently: the sheet says the bounds and waits.
 */
export const customRestSeconds = (minutes: string, seconds: string): number | null => {
  const m = minutes.trim() === '' ? 0 : parseInteger(minutes);
  const s = seconds.trim() === '' ? 0 : parseInteger(seconds);
  if (m == null || s == null || (minutes.trim() === '' && seconds.trim() === '')) return null;
  const total = m * 60 + s;
  return total >= CUSTOM_REST_MIN && total <= MAX_REST_SECONDS ? total : null;
};

/**
 * One − / + step of the custom duration from wherever it stands, along the
 * quarter-minute grid (2:07 steps up to 2:15, down to 2:00), within the bounds.
 */
export const stepCustomRest = (from: number, sign: 1 | -1): number => {
  const grid =
    sign > 0
      ? Math.floor(from / CUSTOM_REST_STEP) * CUSTOM_REST_STEP + CUSTOM_REST_STEP
      : Math.ceil(from / CUSTOM_REST_STEP) * CUSTOM_REST_STEP - CUSTOM_REST_STEP;
  return clampCustom(grid);
};

type RestAction = { name: string; label: string };

/**
 * The sheet's choices as the ± button's screen-reader actions, in the sheet's
 * order: the shifts ("Rest +30 s"), then the presets ("Set rest to 2:00"). Once
 * the rest is over a "−" could only end it, which Ready already says, so the
 * shortening shifts drop out — as they are disabled in the sheet.
 */
export const restActions = (over: boolean, t: TFunction): RestAction[] => [
  ...REST_SHIFTS.filter((s) => !(over && s < 0)).map((s) => ({
    name: `shift:${s}`,
    label: t('training.restShiftBy', { delta: shiftText(s, t) }),
  })),
  ...REST_PRESETS.map((s) => ({
    name: `set:${s}`,
    label: t('training.restSetToTime', { time: mmss(s) }),
  })),
];

/** The change an action from `restActions` names; null for any other. */
export const readRestAction = (name: string): { kind: 'shift' | 'set'; seconds: number } | null => {
  const match = /^(shift|set):(-?\d+)$/.exec(name);
  if (!match) return null;
  return { kind: match[1] === 'set' ? 'set' : 'shift', seconds: Number(match[2]) };
};
