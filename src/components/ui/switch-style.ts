import { tokenHex } from '@/theme/tokens';

import { fillRgba, surfaceFill, tintedFill } from './edge-fade';

/**
 * The switch's geometry and palette, kept apart from the component so the
 * numbers are tested without a renderer (`switch-style.test.ts`).
 *
 * Owner's call, 2026-12-01: the old switch flooded its whole track in lime with
 * a white thumb, "too brilliant" beside everything else on a card. It now reads
 * the way the rest of the app does: the track stays dark (a lime tint over the
 * card when on, ink when off) and only the thumb carries the brand colour, so a
 * column of switches that are on is calm, and on/off still differ by position,
 * size and colour at once — never colour alone.
 */

export type SwitchSize = 'sm' | 'md';

type Geometry = {
  /** Width and height of the track, dp. */
  track: [number, number];
  /** Thumb diameter when on, dp. */
  thumb: number;
  /** Gap between the track's edge and the thumb, dp. */
  pad: number;
};

export const SWITCH_GEOMETRY: Record<SwitchSize, Geometry> = {
  sm: { track: [40, 24], thumb: 18, pad: 3 },
  md: { track: [48, 28], thumb: 24, pad: 2 },
};

/** The thumb's size off, against on: it grows as it slides over. */
export const THUMB_OFF_SCALE = 0.75;

/** How far the thumb slides, dp. */
export const thumbTravel = (size: SwitchSize): number => {
  const { track, thumb, pad } = SWITCH_GEOMETRY[size];
  return track[0] - thumb - pad * 2;
};

/** The smallest target a control may have (docs/ui.md "Text and accessibility"). */
const MIN_TARGET = 44;

/** Hit slop that makes the track a 44 dp target either way, whatever its size. */
export const switchHitSlop = (size: SwitchSize) => {
  const [width, height] = SWITCH_GEOMETRY[size].track;
  const vertical = Math.max(0, (MIN_TARGET - height) / 2);
  const horizontal = Math.max(8, (MIN_TARGET - width) / 2);
  return { top: vertical, bottom: vertical, left: horizontal, right: horizontal };
};

const CARD = surfaceFill('raised');
/** A lime tint laid over the card, as one opaque colour (`tintedFill`). */
const limeOverCard = (alpha: number) => fillRgba(tintedFill(CARD, { token: '--brand', alpha }), 1);

/** [off, on] of each part, interpolated by the same progress as the thumb. */
export const SWITCH_COLORS = {
  track: [tokenHex('--ink-700'), limeOverCard(0.22)],
  border: [tokenHex('--ink-600'), limeOverCard(0.45)],
  thumb: [tokenHex('--ink-400'), tokenHex('--brand')],
} as const;
