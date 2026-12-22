import type { ReactNode } from 'react';
import { Text, View } from 'react-native';

import { Card } from '@/components/ui';
import { CONTROL_FONT_SCALE, ITEM_TITLE } from '@/components/ui/typography';
import { useT } from '@/i18n';
import { useNumberFormat } from '@/lib/useNumberFormat';

import { macroColor, statusColor, statusWash, type Macro } from '../colors';
import { progress, type Totals } from '../diary';
import { fiberGoal, type Targets } from '../reports';
import { judgeDay, type DayTense, type FoodStatus } from '../status';
import { KcalRing } from './KcalRing';
import { StatusTag } from './StatusTag';

type BarProps = {
  label: string;
  value: number;
  target: number | null;
  color: string | null;
  status: FoodStatus | null;
};

/**
 * A macro (or fiber) against its target. The fill keeps the macro's own colour up to the
 * target; past it the bar holds the whole amount and the excess is drawn in the status colour,
 * and a judged shortfall washes the empty track in it (owner's call, 2026-12-10). A ✓ beside the
 * name says on target; off it, the words under the bar.
 */
const Bar = ({ label, value, target, color, status }: BarProps) => {
  const { num } = useNumberFormat();
  const over = target != null && target > 0 && value > target;
  // Past the target the bar is the whole amount: the target's share in the series colour, the
  // rest in the status colour.
  const filled = over ? target / value : progress(value, target);
  const excess = over ? 1 - filled : 0;
  // Unjudged (no target, a day ahead), the excess stays the bar's own colour.
  const excessColor = status ? statusColor(status.level) : color;
  const wash = status && status.direction === 'under' ? statusWash(status.level) : null;
  return (
    <View>
      {/* The label and the amount share a line while they fit and wrap rather than clip
          (Spanish at a large font). */}
      <View className="flex-row flex-wrap items-center justify-between gap-x-2">
        <View className="flex-row items-center gap-1">
          <Text
            maxFontSizeMultiplier={CONTROL_FONT_SCALE}
            className="font-mono-medium text-xs uppercase tracking-wider text-ink-300"
          >
            {label}
          </Text>
          {status?.level === 'good' ? <StatusTag status={status} glyphOnly /> : null}
        </View>
        <Text maxFontSizeMultiplier={CONTROL_FONT_SCALE} className="text-xs text-ink-200">
          {num(Math.round(value))}
          {target ? ` / ${num(Math.round(target))}` : ''} g
        </Text>
      </View>
      <View
        className={`mt-1 h-1.5 flex-row overflow-hidden rounded-full ${wash ? '' : 'bg-ink-700'}`}
        style={wash ? { backgroundColor: wash } : undefined}
      >
        <View
          className={`h-full ${color ? '' : 'bg-ink-300'}`}
          style={{ width: `${filled * 100}%`, ...(color ? { backgroundColor: color } : null) }}
        />
        {excess > 0 ? (
          <View
            className={`h-full ${excessColor ? '' : 'bg-ink-300'}`}
            style={{
              width: `${excess * 100}%`,
              ...(excessColor ? { backgroundColor: excessColor } : null),
            }}
          />
        ) : null}
      </View>
      {status && status.level !== 'good' ? (
        <View className="mt-1">
          <StatusTag status={status} />
        </View>
      ) : null}
    </View>
  );
};

const MACROS: {
  macro: Macro;
  key: 'proteinG' | 'carbsG' | 'fatG';
  label: 'goal.protein' | 'goal.carbs' | 'goal.fat';
}[] = [
  { macro: 'protein', key: 'proteinG', label: 'goal.protein' },
  { macro: 'carbs', key: 'carbsG', label: 'goal.carbs' },
  { macro: 'fat', key: 'fatG', label: 'goal.fat' },
];

type Props = {
  totals: Totals;
  targets: Targets | null;
  /** The day against today: today flags only an excess, a day ahead is never judged. */
  tense: DayTense;
  /** Anything eaten that day: a past day with nothing in it is unknown, never judged short. */
  logged: boolean;
  /** At the card's foot: the day's food mark (`DayMark`), beside the numbers it is about. */
  mark?: ReactNode;
};

/**
 * The day so far against the phase's targets: the calories as a ring, the macros and fiber
 * as bars in their own colours (the ones the week's macro chart uses). Over them, the STATUS
 * layer (owner's call, 2026-12-10, after "no red on food"): within 10 % of a target is good
 * (green), 10–20 % off caution (orange), past 20 % alert (red) — the ring's arc, a bar's excess
 * or the wash of its shortfall, always with its words or a ✓ (`status.ts`, `StatusTag`). With no
 * phase set the totals still show, just without targets or status.
 */
export const DayTotalsCard = ({ totals, targets, tense, logged, mark }: Props) => {
  const t = useT();
  const { num } = useNumberFormat();
  const eaten = num(Math.round(totals.kcal));
  const left = targets ? Math.round(targets.kcal - totals.kcal) : null;
  const fiberTarget = targets ? fiberGoal(targets.kcal) : null;
  const status = judgeDay(totals, targets, tense, logged);

  return (
    <Card>
      <View className="flex-row items-center gap-5">
        <KcalRing
          fraction={progress(totals.kcal, targets?.kcal)}
          color={status.kcal ? statusColor(status.kcal.level) : undefined}
          value={eaten}
          caption={targets ? t('diary.ofKcal', { n: Math.round(targets.kcal) }) : t('diary.kcal')}
          accessibilityLabel={
            targets
              ? t('diary.ringLabel', {
                  eaten: Math.round(totals.kcal),
                  target: Math.round(targets.kcal),
                })
              : t('diary.ringLabelBare', { eaten: Math.round(totals.kcal) })
          }
        />
        <View className="min-w-0 flex-1 gap-2.5">
          {left != null ? (
            <View className="gap-1">
              <Text className={ITEM_TITLE}>
                {left >= 0 ? t('diary.left', { n: left }) : t('diary.over', { n: -left })}
              </Text>
              {status.kcal ? <StatusTag status={status.kcal} percent /> : null}
            </View>
          ) : null}
          {MACROS.map((m) => (
            <Bar
              key={m.macro}
              label={t(m.label)}
              value={totals[m.key]}
              target={targets?.[m.key] ?? null}
              color={macroColor(m.macro)}
              status={status[m.key]}
            />
          ))}
          <Bar
            label={t('diary.fiber')}
            value={totals.fiberG}
            target={fiberTarget}
            color={null}
            status={status.fiberG}
          />
        </View>
      </View>
      {mark}
    </Card>
  );
};
