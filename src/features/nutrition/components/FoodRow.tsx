import { Pressable, Text, View } from 'react-native';

import {
  CheckIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  PlusIcon,
  StarIcon,
} from '@/components/icons';
import { cardSlice } from '@/components/ui';
import { CONTROL_FONT_SCALE, META_TEXT } from '@/components/ui/typography';
import { useT } from '@/i18n';
import { useTheme } from '@/theme/theme-context';

import { scale } from '../diary';
import { foodTitle, servingText, targetShare, type Serving } from '../food-log';
import type { ResultSource } from '../food-sources';
import type { Food } from '../foods';
import { SOURCE_WORD } from './source-labels';
import { SourceTag } from './SourceTag';

type Props = {
  food: Food;
  /** The amount shown (one of the food's `servingsFor`). */
  serving: Serving;
  /** Whether another amount is on offer: the ▾ then cycles them. */
  canCycle: boolean;
  onCycle: () => void;
  /** The phase's calories, for the share; null with no phase. */
  targetKcal: number | null;
  /** Opens the food's detail with this amount. */
  onOpen: () => void;
  /** Logs this amount straight away, staying in the list. */
  onLog: () => void;
  /** Just logged: the + reads as a check for a moment. */
  logged: boolean;
  /** Starred: a star before its name (History lists the favorites first). */
  favorite?: boolean;
  /** Where it comes from, tagged where a list mixes sources (History, Search); left out where
   * the list is one source (My foods). */
  source?: ResultSource;
  index: number;
  count: number;
};

/**
 * One food in the add sheet, as a food diary lists one, in three steps of weight (owner's
 * request, 2026-12-21: the name, the portion and the numbers read as one grey line): its name with
 * the variant in parentheses; the amount in lime with a ▾ that cycles the food's amounts, then its
 * calories and their share of the day's target; then, smaller, its protein, carbs and fat for that
 * amount and where it comes from (`SourceTag`). The + logs that amount without leaving the list;
 * the row itself opens the detail. A screen reader hears one row with both as actions.
 */
export const FoodRow = ({
  food,
  serving,
  canCycle,
  onCycle,
  targetKcal,
  onOpen,
  onLog,
  logged,
  favorite = false,
  source,
  index,
  count,
}: Props) => {
  const t = useT();
  const { brand, muted } = useTheme();
  const title = foodTitle(food.name);
  const amount = servingText(serving, t);
  const totals = scale(food, serving.grams);
  const kcal = totals.kcal;
  const macros = t('diary.macroLine', {
    p: Math.round(totals.proteinG),
    c: Math.round(totals.carbsG),
    f: Math.round(totals.fatG),
  });
  const pct = targetShare(kcal, targetKcal);
  const energy =
    pct == null ? t('foodLog.kcal', { n: kcal }) : t('foodLog.kcalShare', { n: kcal, pct });
  const logLabel = t('foodLog.logAmount', { amount, food: food.name });
  const cycleLabel = t('foodLog.otherAmount');

  return (
    <View className={cardSlice(index, count)}>
      <Pressable
        onPress={onOpen}
        accessibilityRole="button"
        accessibilityLabel={[
          favorite ? t('foodFav.marker') : null,
          food.name,
          amount,
          energy,
          source ? t(SOURCE_WORD[source]) : null,
        ]
          .filter(Boolean)
          .join(', ')}
        accessibilityActions={[
          { name: 'activate' },
          { name: 'log', label: logLabel },
          ...(canCycle ? [{ name: 'cycle', label: cycleLabel }] : []),
        ]}
        onAccessibilityAction={(e) => {
          if (e.nativeEvent.actionName === 'log') onLog();
          else if (e.nativeEvent.actionName === 'cycle') onCycle();
          else onOpen();
        }}
        className={[
          'min-h-11 flex-row items-center py-3',
          index > 0 ? 'border-t border-ink-700' : '',
        ].join(' ')}
      >
        <View className="min-w-0 flex-1 pr-3">
          <View className="flex-row items-start">
            {favorite ? (
              <View className="mr-1.5 mt-1">
                <StarIcon color={brand} size={14} />
              </View>
            ) : null}
            <Text className="shrink text-base font-sans-medium text-ink-50" numberOfLines={2}>
              {title.name}
              {title.variant ? (
                <Text className="font-sans text-ink-400"> ({title.variant})</Text>
              ) : null}
            </Text>
          </View>
          <View className="mt-1 flex-row flex-wrap items-center">
            <Pressable
              onPress={canCycle ? onCycle : undefined}
              disabled={!canCycle}
              hitSlop={{ top: 14, bottom: 14, left: 6, right: 8 }}
              accessibilityRole="button"
              accessibilityLabel={`${amount}. ${cycleLabel}`}
              className="mr-2 flex-row items-center"
            >
              <Text
                maxFontSizeMultiplier={CONTROL_FONT_SCALE}
                className="text-sm font-sans-semibold text-accent"
              >
                {amount}
              </Text>
              {canCycle ? <ChevronDownIcon color={brand} size={14} /> : null}
            </Pressable>
            <Text maxFontSizeMultiplier={CONTROL_FONT_SCALE} className="text-sm text-ink-200">
              {energy}
            </Text>
          </View>
          {/* The numbers behind the calories, then the source: a step below, never in a colour
              of their own (the macro colours are the diary's series, `colors.ts`). */}
          <View className="mt-0.5 flex-row flex-wrap items-center gap-x-3">
            <Text maxFontSizeMultiplier={CONTROL_FONT_SCALE} className={META_TEXT}>
              {macros}
            </Text>
            {source ? <SourceTag source={source} /> : null}
          </View>
        </View>
        <Pressable
          onPress={onLog}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={logLabel}
          className="mr-2 h-8 w-8 items-center justify-center rounded-full border border-brand/30 bg-brand/10"
        >
          {logged ? <CheckIcon color={brand} size={16} /> : <PlusIcon color={brand} size={16} />}
        </Pressable>
        <ChevronRightIcon color={muted} size={16} />
      </Pressable>
    </View>
  );
};
