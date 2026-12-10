import { Text, View } from 'react-native';

import { CONTROL_FONT_SCALE, META_TEXT } from '@/components/ui/typography';
import { useT, type TranslationKey } from '@/i18n';

import { statusColor } from '../colors';
import type { NutrientKey } from '../reports';
import { statusText, type FoodStatus } from '../status';

const NAME: Record<NutrientKey, TranslationKey> = {
  kcal: 'goal.kcal',
  proteinG: 'goal.protein',
  carbsG: 'goal.carbs',
  fatG: 'goal.fat',
  fiberG: 'diary.fiber',
};

/** A cell's text on one line, shrunk to fit rather than wrapped. */
const FIT = {
  numberOfLines: 1,
  adjustsFontSizeToFit: true,
  minimumFontScale: 0.75,
  maxFontSizeMultiplier: CONTROL_FONT_SCALE,
} as const;

/**
 * The pieces of a nutrients table — a name column, then numbers right-aligned in equal columns
 * (the week's total against its goal, a day plan against the phase): headers, the nutrient's
 * name with its unit, a number cell. Each shrinks to fit rather than wraps, so Spanish never
 * knocks a row off its baseline.
 */
export const NutrientHead = ({ children, first }: { children: string; first?: boolean }) => (
  <Text
    {...FIT}
    className={[
      'font-mono-medium text-[10px] uppercase tracking-wider text-ink-300',
      first ? 'flex-[1.4]' : 'flex-1 text-right',
    ].join(' ')}
  >
    {children}
  </Text>
);

export const NutrientName = ({ nutrient }: { nutrient: NutrientKey }) => {
  const t = useT();
  return (
    <View className="flex-[1.4] flex-row items-baseline">
      <Text numberOfLines={1} className="shrink text-sm text-ink-100">
        {t(NAME[nutrient])}
      </Text>
      <Text className={`ml-1 shrink-0 ${META_TEXT}`}>
        {nutrient === 'kcal' ? t('diary.kcal') : 'g'}
      </Text>
    </View>
  );
};

type CellProps = {
  children: string;
  strong?: boolean;
  /** A difference judged against its goal: the number in its status colour, the words under it
   * (owner's call, 2026-12-10), never the colour alone. */
  status?: FoodStatus | null;
};

export const NutrientCell = ({ children, strong, status }: CellProps) => {
  const t = useT();
  if (!status) {
    return (
      <Text
        {...FIT}
        className={[
          'flex-1 text-right text-sm',
          strong ? 'font-sans-semibold text-ink-50' : 'text-ink-300',
        ].join(' ')}
      >
        {children}
      </Text>
    );
  }
  const color = statusColor(status.level);
  return (
    <View className="flex-1 items-end">
      <Text {...FIT} className="text-right text-sm font-sans-semibold" style={{ color }}>
        {children}
      </Text>
      <Text {...FIT} className="text-right text-[10px]" style={{ color }}>
        {statusText(t, status)}
      </Text>
    </View>
  );
};
