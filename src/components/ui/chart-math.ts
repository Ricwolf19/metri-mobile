/**
 * The numbers behind `TrendChart` and `BarChart`, kept pure so they are
 * tested without a canvas: the padded domains, which point a finger is
 * nearest, the bars' domain and series, and which bar labels fit under a
 * narrow chart.
 */

/** `[lo, hi]` of `values`, padded by `pad` of the span on both sides. A flat
 * series (or a single value) still gets a span, so it sits mid-plot instead of
 * dividing by zero. */
export const paddedDomain = (values: readonly number[], pad = 0.08): [number, number] => {
  if (!values.length) return [0, 1];
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const span = hi - lo || Math.max(1, Math.abs(hi) * 0.02);
  return [lo - span * pad, hi + span * pad];
};

/** `[min, max]` of x positions; a single position is centred in a span of 2. */
export const xDomain = (xs: readonly number[]): [number, number] => {
  if (!xs.length) return [0, 1];
  const lo = Math.min(...xs);
  const hi = Math.max(...xs);
  return hi === lo ? [lo - 1, hi + 1] : [lo, hi];
};

/** Index of the position nearest `target` (pixels); -1 when there are none. */
export const nearestIndex = (positions: readonly number[], target: number): number => {
  let best = -1;
  let bestDistance = Infinity;
  positions.forEach((p, i) => {
    const d = Math.abs(p - target);
    if (d < bestDistance) {
      best = i;
      bestDistance = d;
    }
  });
  return best;
};

/**
 * Every how many bars a label is printed, so labels at least `minLabelWidth`
 * wide never overlap across `width`. 1 = every bar.
 */
export const labelStride = (count: number, width: number, minLabelWidth: number): number => {
  if (count <= 0 || width <= 0) return 1;
  return Math.max(1, Math.ceil((count * minLabelWidth) / width));
};

/** The top of a bar chart's y domain: its tallest bar or its highest guide (a goal line
 * above every bar must still cross the plot), never under 1. */
export const barDomainMax = (values: readonly number[], guides: readonly number[] = []): number =>
  Math.max(1, ...values, ...guides);

/** The y series a scrub pick belongs to (`seriesKey`): each bar's value, then its stacked
 * parts — every logged day of a share chart is 100, so on the value alone a pick outlived new
 * data and another week. */
export const barSeries = (
  bars: readonly { value: number; parts?: readonly number[] }[],
): number[] => bars.flatMap((b) => [b.value, ...(b.parts ?? [])]);

/**
 * The unlit bars, grouped by the colour each is drawn in (its own, else `fallback`), first seen
 * first: one dimmed draw per colour, the lit bar drawn apart.
 */
export const barColorGroups = (
  bars: readonly { color?: string }[],
  lit: number,
  fallback: string,
): [string, number[]][] => {
  const groups = new Map<string, number[]>();
  bars.forEach((b, i) => {
    if (i === lit) return;
    const color = b.color ?? fallback;
    const at = groups.get(color);
    if (at) at.push(i);
    else groups.set(color, [i]);
  });
  return [...groups];
};

/** Whether bar `index` prints its label: counted back from the LAST bar,
 * which always does. */
export const showsLabel = (index: number, count: number, stride: number): boolean =>
  (count - 1 - index) % stride === 0;

/** First, last, lowest and highest of a series, for its spoken summary. */
export const seriesExtent = (
  ys: readonly number[],
): { first: number; last: number; min: number; max: number } | null =>
  ys.length
    ? { first: ys[0], last: ys[ys.length - 1], min: Math.min(...ys), max: Math.max(...ys) }
    : null;

/** Top, middle and bottom values of a (niced) y domain, in that order. */
export const axisValues = (domain: readonly number[]): [number, number, number] => {
  const hi = Math.max(...domain);
  const lo = Math.min(...domain);
  return [hi, (hi + lo) / 2, lo];
};

/**
 * What a scrub pick belongs to: the series as drawn, x AND y. Another window,
 * another measure, or the same number of bars with new values is new data,
 * and a pick made on the old data must not carry over to it.
 */
export const seriesKey = (xs: readonly number[], ys: readonly number[]): string =>
  `${xs.join(',')}|${ys.join(',')}`;
