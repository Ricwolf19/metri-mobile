import { DashPathEffect, Line as SkiaLine, vec } from '@shopify/react-native-skia';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { Bar, CartesianChart, StackedBar } from 'victory-native';

import { tokenHex } from '@/theme/tokens';
import { useTheme } from '@/theme/theme-context';

import { barColorGroups, barDomainMax, barSeries, labelStride, showsLabel } from './chart-math';
import { ChartReadout } from './ChartReadout';
import { CONTROL_FONT_SCALE } from './typography';
import { useChartScrub } from './useChartScrub';

type BarDatum = {
  /** Under the bar, short ("3 Nov", "Jun"). */
  label: string;
  value: number;
  /** The value as the readout prints it ("12.4k"). */
  display: string;
  /** What the readout names when this bar is picked; `label` by default. */
  caption?: string;
  /** With `stack`: the bar's parts, bottom first, one per stack colour, summing to `value`. */
  parts?: readonly number[];
  /**
   * A plain bar's own colour (a day's status against its goal); the brand by default. Never the
   * only signal: the bar's height against a guide, and its `caption`, say the same in words.
   */
  color?: string;
};

/** A level drawn across the plot — a goal, an average — told apart by its MARK, never its hue. */
export type BarGuide = {
  value: number;
  /** The legend's words, value included ("Goal 2,200 kcal"). */
  label: string;
  /** `dashed` is a plan (a goal), as `TrendChart` draws its target; `solid` a reading (an average). */
  mark: 'dashed' | 'solid';
};

type Props = {
  bars: readonly BarDatum[];
  /** Beside the readout's value ("kg"). */
  unit?: string;
  /** Names the chart for screen readers ("Weekly volume"). */
  title: string;
  height?: number;
  /** The bar lit at rest, and read until a finger picks another; the last by default. */
  current?: number;
  /** Levels across the plot, each named in the legend under the labels. */
  guides?: readonly BarGuide[];
  /** Stacked bars: a colour and a legend name per part (every datum then carries `parts`). */
  stack?: { colors: readonly string[]; labels: readonly string[] };
};

/** A label narrower than this would collide with its neighbour's. */
const MIN_LABEL_WIDTH = 44;
const MAX_BAR_WIDTH = 28;
const DIM = 0.4;
const CORNERS = { topLeft: 4, topRight: 4 };

const LegendItem = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <View className="flex-row items-center gap-1.5">
    {children}
    <Text
      numberOfLines={1}
      maxFontSizeMultiplier={CONTROL_FONT_SCALE}
      className="text-[11px] text-ink-400"
    >
      {label}
    </Text>
  </View>
);

/**
 * Bars over time, the current one lit: weekly volume, sessions a month, a week of calories.
 * Tap a bar — or drag across them — to read it in the line above; a second tap on it goes
 * back to the current one. Labels sit under their bars as React Native text in one cell per
 * bar, and thin out (counted back from the last bar, which always keeps its label) when the
 * chart is too narrow for all of them, so they never overlap into a smudge. Guides (a goal
 * dashed, an average solid) cross the plot and are named, with their values, in a legend of
 * React Native text; stacked bars name their parts there too.
 */
export const BarChart = ({
  bars,
  unit,
  title,
  height = 120,
  current,
  guides = [],
  stack,
}: Props) => {
  const { brand } = useTheme();
  const baseline = tokenHex('--ink-600');
  const guideInk = tokenHex('--ink-300');
  const [width, setWidth] = useState(0);
  const scrub = useChartScrub(
    bars.map((_, i) => i),
    barSeries(bars),
  );

  const resting = current != null && current >= 0 && current < bars.length ? current : null;
  const lit = scrub.selected ?? resting ?? bars.length - 1;
  const active = bars[lit];
  const cell = bars.length ? width / bars.length : 0;
  const stride = labelStride(bars.length, width, MIN_LABEL_WIDTH);
  const stackColors = stack?.colors ?? [];
  const parts = stackColors.length;
  // Stacked bars plot their parts as series `p0`, `p1`…; a plain bar is the one series `y`.
  const keys = parts ? stackColors.map((_, k) => `p${k}`) : ['y'];
  const data = bars.map((b, i) => ({
    x: i,
    ...Object.fromEntries(
      parts ? keys.map((key, k) => [key, b.parts?.[k] ?? 0]) : [['y', b.value]],
    ),
  }));
  const max = barDomainMax(
    bars.map((b) => b.value),
    guides.map((g) => g.value),
  );
  const summary = `${title}: ${bars.map((b) => `${b.caption ?? b.label} ${b.display}`).join(', ')}`;

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={summary}>
      <ChartReadout
        value={active?.display ?? '—'}
        unit={active ? unit : undefined}
        caption={active ? (active.caption ?? active.label) : undefined}
      />
      <View style={{ height }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {width > 0 && bars.length > 0 ? (
          <CartesianChart
            data={data as Record<string, number>[]}
            xKey="x"
            yKeys={keys}
            domain={{ x: [0, Math.max(1, bars.length - 1)], y: [0, max] }}
            // Half a cell on each side puts bar i at the centre of label cell i.
            domainPadding={{ left: cell / 2, right: cell / 2, top: 8 }}
            customGestures={scrub.gesture}
            onScaleChange={(xScale) => scrub.onScale(xScale)}
          >
            {({ points, chartBounds, yScale }) => {
              const barWidth = Math.min(MAX_BAR_WIDTH, cell * 0.56);
              return (
                <>
                  <SkiaLine
                    p1={vec(chartBounds.left, chartBounds.bottom - 0.5)}
                    p2={vec(chartBounds.right, chartBounds.bottom - 0.5)}
                    color={baseline}
                    strokeWidth={1}
                  />
                  {parts ? (
                    <StackedBar
                      points={keys.map((key) => points[key])}
                      chartBounds={chartBounds}
                      barWidth={barWidth}
                      colors={[...stackColors]}
                      barOptions={({ datumIndex, isTop }) => ({
                        opacity: datumIndex === lit ? 1 : DIM,
                        roundedCorners: isTop ? CORNERS : undefined,
                      })}
                    />
                  ) : (
                    <>
                      {/* The unlit bars, one dimmed `Bar` per colour they take. */}
                      {barColorGroups(bars, lit, brand).map(([color, at]) => (
                        <Bar
                          key={color}
                          points={at.flatMap((i) => (points.y[i] ? [points.y[i]] : []))}
                          chartBounds={chartBounds}
                          barWidth={barWidth}
                          roundedCorners={CORNERS}
                          color={color}
                          opacity={DIM}
                        />
                      ))}
                      {points.y[lit] ? (
                        <Bar
                          points={[points.y[lit]]}
                          chartBounds={chartBounds}
                          barWidth={barWidth}
                          roundedCorners={CORNERS}
                          color={bars[lit]?.color ?? brand}
                        />
                      ) : null}
                    </>
                  )}
                  {guides.map((g) => (
                    <SkiaLine
                      key={`${g.mark}-${g.value}`}
                      p1={vec(chartBounds.left, yScale(g.value))}
                      p2={vec(chartBounds.right, yScale(g.value))}
                      color={guideInk}
                      strokeWidth={1.5}
                    >
                      {g.mark === 'dashed' ? <DashPathEffect intervals={[5, 5]} /> : null}
                    </SkiaLine>
                  ))}
                </>
              );
            }}
          </CartesianChart>
        ) : null}
      </View>
      <View className="mt-1.5 flex-row">
        {bars.map((b, i) => (
          <Text
            key={`${b.label}-${i}`}
            numberOfLines={1}
            maxFontSizeMultiplier={CONTROL_FONT_SCALE}
            className={[
              'flex-1 text-center text-[10px]',
              i === lit ? 'text-ink-200' : 'text-ink-400',
            ].join(' ')}
          >
            {showsLabel(i, bars.length, stride) ? b.label : ''}
          </Text>
        ))}
      </View>
      {guides.length || parts ? (
        <View className="mt-2 flex-row flex-wrap gap-x-4 gap-y-1.5">
          {stack?.labels.map((label, k) => (
            <LegendItem key={label} label={label}>
              <View
                className="h-2.5 w-2.5 rounded-sm"
                style={{ backgroundColor: stackColors[k] }}
              />
            </LegendItem>
          ))}
          {guides.map((g) => (
            <LegendItem key={`${g.mark}-${g.label}`} label={g.label}>
              {g.mark === 'dashed' ? (
                <View className="flex-row gap-0.5">
                  <View className="h-0.5 w-1.5 bg-ink-300" />
                  <View className="h-0.5 w-1.5 bg-ink-300" />
                </View>
              ) : (
                <View className="h-0.5 w-4 rounded-full bg-ink-300" />
              )}
            </LegendItem>
          ))}
        </View>
      ) : null}
    </View>
  );
};
