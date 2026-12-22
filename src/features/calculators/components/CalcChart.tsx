import { Text, View } from 'react-native';
import Svg, { Circle, G } from 'react-native-svg';

import { BarGraphic } from '@/components/BarGraphic';
import { META_TEXT } from '@/components/ui/typography';
import { useT } from '@/i18n';
import { useNumberFormat } from '@/lib/useNumberFormat';

import type { CalcChart as Chart } from '../types';

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

type Size = 'sm' | 'md' | 'lg';
const DIM: Record<Size, number> = { sm: 96, md: 132, lg: 168 };

export const CalcChart = ({ chart, size = 'md' }: { chart: Chart; size?: Size }) => {
  const t = useT();
  const { num } = useNumberFormat();
  const track = '#27272a';
  const dim = DIM[size];

  if (chart.kind === 'bars') {
    return (
      <View className="w-full gap-2.5">
        {chart.bars.map((b, i) => (
          <View key={i} className="flex-row items-center gap-3">
            <Text numberOfLines={1} className="w-16 shrink-0 text-xs text-ink-300">
              {b.labelKey ? t(b.labelKey) : b.label}
            </Text>
            <View className="h-2.5 flex-1 overflow-hidden rounded-full bg-ink-700">
              <View
                style={{
                  width: `${clamp((b.value / (chart.max || 1)) * 100, 0, 100)}%`,
                  backgroundColor: b.color,
                  opacity: b.highlight ? 1 : 0.5,
                  height: '100%',
                  borderRadius: 9999,
                }}
              />
            </View>
            <Text
              numberOfLines={1}
              className="w-16 shrink-0 text-right font-mono text-xs text-ink-100"
            >
              {b.display}
            </Text>
          </View>
        ))}
      </View>
    );
  }

  if (chart.kind === 'ring') {
    const R = 52;
    const CIRC = 2 * Math.PI * R;
    const frac = clamp(chart.value / (chart.goal || 1), 0, 1);
    return (
      <View className="items-center">
        <View style={{ width: dim, height: dim }}>
          <Svg viewBox="0 0 120 120" width={dim} height={dim}>
            <G rotation={-90} origin="60, 60">
              <Circle cx={60} cy={60} r={R} fill="none" stroke={track} strokeWidth={10} />
              <Circle
                cx={60}
                cy={60}
                r={R}
                fill="none"
                stroke={chart.color}
                strokeWidth={10}
                strokeLinecap="round"
                strokeDasharray={`${frac * CIRC} ${CIRC}`}
              />
            </G>
          </Svg>
          <View className="absolute inset-0 items-center justify-center">
            <Text className="font-mono-medium text-2xl text-ink-50">{chart.centerValue}</Text>
            {chart.centerUnit ? <Text className={META_TEXT}>{chart.centerUnit}</Text> : null}
          </View>
        </View>
      </View>
    );
  }

  if (chart.kind === 'barbell') {
    return <BarGraphic plates={chart.plates} unit={chart.unit} mirror={false} />;
  }

  if (chart.kind === 'split') {
    const total = chart.segments.reduce((s, x) => s + x.value, 0) || 1;
    return (
      <View className="mt-1 w-full">
        <View className="h-3 w-full flex-row overflow-hidden rounded-full">
          {chart.segments.map((s) => (
            <View
              key={s.labelKey}
              style={{ width: `${(s.value / total) * 100}%`, backgroundColor: s.color }}
            />
          ))}
        </View>
        <View className="mt-3 flex-row flex-wrap gap-x-4 gap-y-1">
          {chart.segments.map((s) => (
            <View key={s.labelKey} className="flex-row items-center gap-1.5">
              <View
                style={{ height: 10, width: 10, borderRadius: 9999, backgroundColor: s.color }}
              />
              <Text className="text-xs text-ink-300">
                {t(s.labelKey)} · {Math.round((s.value / total) * 100)}%
              </Text>
            </View>
          ))}
        </View>
      </View>
    );
  }

  // scale — banded gauge + spectrum bar + marker
  const { value, min, max, segments } = chart;
  const active = segments.find((s) => value < s.upto) ?? segments[segments.length - 1];
  const markerPct = clamp(((value - min) / (max - min || 1)) * 100, 0, 100);
  const R = 52;
  const CIRC = 2 * Math.PI * R;
  const ARC = 0.75;
  const frac = clamp((value - min) / (max - min || 1), 0, 1);
  return (
    <View className="w-full items-center">
      <View style={{ width: dim, height: dim }}>
        <Svg viewBox="0 0 120 120" width={dim} height={dim}>
          <G rotation={135} origin="60, 60">
            <Circle
              cx={60}
              cy={60}
              r={R}
              fill="none"
              stroke={track}
              strokeWidth={10}
              strokeLinecap="round"
              strokeDasharray={`${ARC * CIRC} ${CIRC}`}
            />
            <Circle
              cx={60}
              cy={60}
              r={R}
              fill="none"
              stroke={active.color}
              strokeWidth={10}
              strokeLinecap="round"
              strokeDasharray={`${ARC * CIRC * frac} ${CIRC}`}
            />
          </G>
        </Svg>
        <View className="absolute inset-0 items-center justify-center">
          <Text className="font-mono-medium text-2xl text-ink-50">{num(value)}</Text>
        </View>
      </View>
      <Text className="mt-1 text-xs font-sans-medium" style={{ color: active.color }}>
        {t(active.labelKey)}
      </Text>

      <View className="mt-3 w-full">
        <View className="relative">
          <View className="h-2 w-full flex-row overflow-hidden rounded-full">
            {segments.map((s, i) => {
              const prev = i === 0 ? min : segments[i - 1].upto;
              return (
                <View
                  key={s.labelKey}
                  style={{
                    width: `${((s.upto - prev) / (max - min || 1)) * 100}%`,
                    backgroundColor: s.color,
                  }}
                />
              );
            })}
          </View>
          {/* value marker */}
          <View
            className="absolute bg-ink-50"
            style={{
              left: `${markerPct}%`,
              top: -3,
              marginLeft: -1,
              width: 2,
              height: 14,
              borderRadius: 1,
            }}
          />
        </View>
        <View className="mt-1 flex-row justify-between">
          <Text className="font-mono text-xs text-ink-400">{num(min)}</Text>
          <Text className="font-mono text-xs text-ink-400">{num(max)}</Text>
        </View>
      </View>
    </View>
  );
};
