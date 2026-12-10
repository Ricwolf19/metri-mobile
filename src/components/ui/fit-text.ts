/** The smallest a fitted line's font shrinks to before it steps down to a shorter form. */
export const FIT_MIN_SCALE = 0.8;

/**
 * Which of `count` forms (longest first) a one-line text shows in `room` dp: the first whose
 * natural width, shrunk as far as `minScale`, fits. A form not measured yet is shown as it is
 * (its width arrives on the next layout); none fitting, the shortest, shrunk.
 */
export const fitIndex = (
  count: number,
  widths: readonly (number | undefined)[],
  room: number,
  minScale: number = FIT_MIN_SCALE,
): number => {
  for (let i = 0; i < count; i += 1) {
    const width = widths[i];
    if (width === undefined) return i;
    // Half a dp of slack: a measured width and a room can disagree by a rounding.
    if (width * minScale <= room + 0.5) return i;
  }
  return Math.max(0, count - 1);
};
