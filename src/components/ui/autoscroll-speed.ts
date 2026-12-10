/**
 * How fast a dragged item scrolls its list near the list's ends (owner's call,
 * 2026-12-10: the session's chip strip crawled, and the speed should multiply
 * the closer the finger is to the side). `react-native-reorderable-list`
 * scrolls by one constant step per trigger; our patch of it
 * (`patches/react-native-reorderable-list@0.18.1.patch`) hands this the
 * finger's DEPTH in the autoscroll zone — 0 at the zone's inner border, 1 at
 * the list's edge — and multiplies the step by what it returns.
 */

/** The multiplier at the very edge: five steps' worth where the zone starts with one. */
export const EDGE_SPEED = 5;

/**
 * The depth that already counts as the edge: a thumb never reaches the last
 * pixels of the screen (the strip runs to its edges), so full speed comes a
 * little before them.
 */
export const FULL_SPEED_AT = 0.85;

/**
 * The autoscroll's multiplier for a finger `depth` into the zone: ×1 at the
 * inner border rising to `EDGE_SPEED` at `FULL_SPEED_AT` and past it, along a
 * smoothstep — flat at both ends, so the speed neither jumps as the finger
 * crosses into the zone nor wobbles at the edge. A worklet: the list calls it
 * on the UI thread, on every scroll step.
 */
export const autoscrollSpeed = (depth: number): number => {
  'worklet';
  if (!Number.isFinite(depth) || depth <= 0) return 1;
  const x = Math.min(1, depth / FULL_SPEED_AT);
  const eased = x * x * (3 - 2 * x);
  return 1 + (EDGE_SPEED - 1) * eased;
};
