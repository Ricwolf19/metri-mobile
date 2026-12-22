import type { ProgressPose } from '@/db/schema';
import type { TranslationKey } from '@/i18n';

/**
 * The camera's built-in example of how to stand for each pose (owner's request,
 * 2026-12-21): a figure drawn in the app — never a bitmap, never a person's
 * photo — in the capture frame's own 300 × 400 (3:4) box, head near the top and
 * feet near the bottom like the thirds grid asks, with a line of instructions.
 * Pure, so the shapes and the overlay's look are tested on vitest.
 */

/** The frame the figures are drawn in: the capture frame's 3:4. */
export const GUIDE_BOX = { width: 300, height: 400 } as const;

type Point = readonly [number, number];

/** A figure: closed outlines (filled faintly) and limbs over them (outlined only), plus a head. */
export type PoseFigure = {
  body: string;
  /** An arm drawn over the body (a side view): outlined, never filled, so the torso still reads. */
  over: string | null;
  head: { cx: number; cy: number; rx: number; ry: number };
};

const round = (n: number): number => Math.round(n * 10) / 10;

/**
 * A closed Catmull-Rom spline through `points` as an SVG path of cubic curves:
 * a body's outline from a few dozen points, smooth without hand-placed handles.
 */
export const smoothPath = (points: readonly Point[]): string => {
  const n = points.length;
  if (n < 3) return '';
  const at = (i: number) => points[(i + n) % n];
  const parts = [`M${round(points[0][0])} ${round(points[0][1])}`];
  for (let i = 0; i < n; i += 1) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    parts.push(
      `C${round(c1[0])} ${round(c1[1])} ${round(c2[0])} ${round(c2[1])} ${round(p2[0])} ${round(p2[1])}`,
    );
  }
  return `${parts.join('')}Z`;
};

const CENTRE = GUIDE_BOX.width / 2;

/**
 * A symmetric figure from its right half, `[dx, y]` from the centre line, neck to
 * crotch: the left half is the mirror, walked back up, so the outline closes.
 */
const mirrored = (half: readonly Point[]): Point[] => {
  const right = half.map(([dx, y]): Point => [CENTRE + dx, y]);
  const left = half
    .filter(([dx]) => dx !== 0)
    .reverse()
    .map(([dx, y]): Point => [CENTRE - dx, y]);
  return [...right, ...left];
};

/** The legs every standing figure shares: feet hip-width apart, knees straight. */
const LEGS: readonly Point[] = [
  [34, 228],
  [37, 262],
  [33, 298],
  [33, 325],
  [24, 352],
  [30, 366],
  [22, 372],
  [9, 370],
  [9, 352],
  [11, 322],
  [9, 298],
  [6, 262],
  [0, 246],
];

/** Standing, facing (or backing) the camera: arms a hand's width from the sides. */
const STANDING: readonly Point[] = [
  [8, 78],
  [10, 92],
  [28, 98],
  [42, 104],
  [49, 118],
  [52, 145],
  [55, 180],
  [58, 215],
  [61, 245],
  [63, 262],
  [60, 276],
  [54, 272],
  [52, 250],
  [49, 220],
  [45, 185],
  [40, 150],
  [34, 132],
  [33, 160],
  [28, 198],
  ...LEGS,
];

/** A front double biceps: upper arms level with the shoulders, forearms up, fists by the head. */
const FLEXED: readonly Point[] = [
  [8, 78],
  [10, 92],
  [28, 97],
  [44, 102],
  [62, 98],
  [78, 88],
  [88, 94],
  [90, 72],
  [92, 52],
  [94, 38],
  [106, 32],
  [115, 42],
  [114, 64],
  [112, 88],
  [109, 108],
  [90, 118],
  [66, 120],
  [38, 134],
  [33, 160],
  [28, 198],
  ...LEGS,
];

/** In profile, facing the frame's left: chest, belly, the front of the legs, the foot, then up the back. */
const PROFILE: readonly Point[] = [
  [140, 80],
  [137, 100],
  [131, 128],
  [133, 160],
  [137, 195],
  [139, 228],
  [139, 262],
  [142, 298],
  [145, 332],
  [147, 352],
  [132, 364],
  [126, 371],
  [150, 372],
  [167, 370],
  [168, 358],
  [161, 346],
  [166, 318],
  [161, 297],
  [166, 265],
  [173, 240],
  [165, 205],
  [164, 165],
  [167, 125],
  [161, 100],
  [158, 80],
];

/** The near arm in profile, hanging at the side. */
const PROFILE_ARM: readonly Point[] = [
  [152, 102],
  [143, 112],
  [141, 160],
  [143, 188],
  [141, 228],
  [143, 258],
  [150, 268],
  [156, 258],
  [157, 228],
  [159, 188],
  [163, 150],
  [163, 112],
];

const flipX = (points: readonly Point[]): Point[] =>
  points.map(([x, y]): Point => [GUIDE_BOX.width - x, y]);

const HEAD = { cx: CENTRE, cy: 55, rx: 19, ry: 24 };
const PROFILE_HEAD = { cx: 146, cy: 54, rx: 20, ry: 24 };

/**
 * The figure for `pose`, as the photo will show it (not mirrored: the caller
 * flips it with the front camera's preview, as it does last time's photo). The
 * back is the front seen from behind; the left side faces the frame's left —
 * the lifter turned to their right — and the right side is its mirror.
 */
export const poseFigure = (pose: ProgressPose): PoseFigure => {
  switch (pose) {
    case 'front':
    case 'back':
      return { body: smoothPath(mirrored(STANDING)), over: null, head: HEAD };
    case 'flex':
      return { body: smoothPath(mirrored(FLEXED)), over: null, head: HEAD };
    case 'left':
      return { body: smoothPath(PROFILE), over: smoothPath(PROFILE_ARM), head: PROFILE_HEAD };
    case 'right':
      return {
        body: smoothPath(flipX(PROFILE)),
        over: smoothPath(flipX(PROFILE_ARM)),
        head: { ...PROFILE_HEAD, cx: GUIDE_BOX.width - PROFILE_HEAD.cx },
      };
  }
};

/** How to stand, one or two lines under the frame. */
export const poseHowToKey = (pose: ProgressPose): TranslationKey => `capture.howTo.${pose}`;

/**
 * How the overlay draws at a strength. Last time's photo is simply that
 * opaque. The guide's FILL is that opaque too, but its outline never drops
 * below half: at the default 10 % the figure must still read as a line on any
 * camera image (a light stroke on a dark edge), only a reference.
 */
export const guideLook = (strength: number): { line: number; fill: number } => {
  const s = Math.min(1, Math.max(0, strength));
  return { line: Math.min(1, 0.5 + s), fill: s * 0.6 };
};
