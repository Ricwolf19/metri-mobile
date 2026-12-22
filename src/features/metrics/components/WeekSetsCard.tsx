import { Text, View, type DimensionValue } from 'react-native';

import { Card, EmptyState, PressableScale, SectionLabel } from '@/components/ui';
import { CONTROL_FONT_SCALE, META_TEXT } from '@/components/ui/typography';
import { ManualButton } from '@/features/manuals/ManualButton';
import { WeekSetsShare } from '@/features/share/metrics/MetricsShare';
import { LegendDot } from '@/features/training/components/MapLegend';
import { balanceFill } from '@/features/training/muscle-colors';
import {
  WEEKLY_SET_TARGET,
  type BalanceStatus,
  type MuscleBalance,
} from '@/features/training/muscle-load';
import { muscleHeadKey, type MuscleHead } from '@/features/training/muscles';
import { useT, type TranslationKey } from '@/i18n';
import { useNumberFormat } from '@/lib/useNumberFormat';
import { useTheme } from '@/theme/theme-context';

import { METRICS_MANUALS } from '../manuals';
import { barShare, TARGET_BAND } from '../muscle-week';

const STATUS_WORD: Record<BalanceStatus, TranslationKey> = {
  untrained: 'stats.legendUntrained',
  low: 'stats.legendLow',
  optimal: 'stats.legendOptimal',
  high: 'stats.legendHigh',
};

const percent = (share: number): DimensionValue => `${share * 100}%`;

/**
 * One muscle's week on a bar: the fill is its sets, the frame is the target
 * band. The frame draws OVER the fill, so the band stays in sight however far
 * the bar has run.
 */
const WeekBar = ({ sets, color }: { sets: number; color: string }) => (
  <View className="mt-1.5 h-3 justify-center">
    <View className="h-1.5 overflow-hidden rounded-full bg-ink-600">
      <View
        className="h-full rounded-full"
        style={{ width: percent(barShare(sets)), backgroundColor: color }}
      />
    </View>
    <View
      pointerEvents="none"
      className="absolute inset-y-0 rounded-sm border border-ink-300"
      style={{
        left: percent(TARGET_BAND.start),
        width: percent(TARGET_BAND.end - TARGET_BAND.start),
      }}
    />
  </View>
);

type Props = {
  /** This week's sets per head, in `MUSCLE_HEADS` order (head to toe). */
  rows: readonly MuscleBalance[];
  /** Nothing logged since Monday: the bars are bare and the card says what fills them. */
  empty: boolean;
  /** Opens the muscle's drilldown. */
  onOpen: (head: MuscleHead) => void;
};

/**
 * Right under the body map: this week's working sets per muscle against the
 * weekly target, two muscles to a row so all of them fit in a glance. Every
 * cell is a 44 dp button into the same drilldown a tap on the map opens.
 */
export const WeekSetsCard = ({ rows, empty, onOpen }: Props) => {
  const t = useT();
  const theme = useTheme();
  const { num } = useNumberFormat();
  const { min, max } = WEEKLY_SET_TARGET;

  const pairs: MuscleBalance[][] = [];
  for (let i = 0; i < rows.length; i += 2) pairs.push(rows.slice(i, i + 2));

  return (
    <>
      <SectionLabel
        label={t('metrics.weekSets')}
        hint={t('metrics.weekSetsHint', { min, max })}
        anchor="weekSets"
        info={<ManualButton manual={METRICS_MANUALS.weekSets} />}
        right={<WeekSetsShare rows={rows} />}
      />
      <Card>
        {pairs.map((pair) => (
          <View key={pair[0].head} className="flex-row gap-4">
            {pair.map((row) => {
              const muscle = t(muscleHeadKey(row.head));
              return (
                <PressableScale
                  key={row.head}
                  onPress={() => onOpen(row.head)}
                  accessibilityLabel={t('metrics.weekSetsRow', {
                    muscle,
                    n: row.sets,
                    min,
                    max,
                    status: t(STATUS_WORD[row.status]),
                  })}
                  accessibilityHint={t('metrics.weekSetsOpen')}
                  className="min-h-11 min-w-0 flex-1 justify-center py-1"
                >
                  <View className="flex-row items-baseline">
                    <Text
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.8}
                      maxFontSizeMultiplier={CONTROL_FONT_SCALE}
                      className="min-w-0 flex-1 text-xs text-ink-200"
                    >
                      {muscle}
                    </Text>
                    <Text
                      numberOfLines={1}
                      maxFontSizeMultiplier={CONTROL_FONT_SCALE}
                      className="ml-2 shrink-0 font-mono-medium text-xs text-ink-50"
                    >
                      {num(row.sets, { maxDecimals: 1 })}
                    </Text>
                  </View>
                  <WeekBar sets={row.sets} color={balanceFill(theme, row.status)} />
                </PressableScale>
              );
            })}
            {/* An odd last muscle keeps its column's width. */}
            {pair.length < 2 ? <View className="flex-1" /> : null}
          </View>
        ))}

        {empty ? (
          <View className="mt-3">
            <EmptyState hint={t('metrics.weekSetsEmpty')} />
          </View>
        ) : null}

        <View className="mt-4 flex-row flex-wrap items-center gap-x-4 gap-y-1">
          <View className="flex-row items-center gap-1.5">
            <View className="h-2.5 w-4 rounded-sm border border-ink-300" />
            <Text className={META_TEXT}>{t('metrics.weekSetsTarget', { min, max })}</Text>
          </View>
          {(['low', 'optimal', 'high'] as const).map((status) => (
            <LegendDot
              key={status}
              color={balanceFill(theme, status)}
              label={t(STATUS_WORD[status])}
            />
          ))}
        </View>

        {/* The bars are buttons and nothing else says so. */}
        <Text className="mt-3 text-xs leading-5 text-accent">{t('metrics.weekSetsTap')}</Text>
      </Card>
    </>
  );
};
