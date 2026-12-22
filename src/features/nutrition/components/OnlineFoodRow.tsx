import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { ChevronRightIcon } from '@/components/icons';
import { cardSlice } from '@/components/ui';
import { CONTROL_FONT_SCALE, META_TEXT } from '@/components/ui/typography';
import { useT } from '@/i18n';
import { useTheme } from '@/theme/theme-context';

import type { OnlineFood } from '../online/types';
import { SOURCE_WORD } from './source-labels';
import { SourceTag } from './SourceTag';

type Props = {
  food: OnlineFood;
  /** Tapped: opened, saved to the lifter's own foods first unless the phone knows it. */
  onPick: () => void;
  /** This row is being saved: a spinner for its chevron. */
  saving: boolean;
  /** Another row is being saved: one pick at a time. */
  disabled: boolean;
  index: number;
  count: number;
};

/**
 * One online result under the offline ones: its brand (or restaurant) above its name, the amount
 * its energy is for and that energy, then its protein, carbs and fat for that amount (a "—" for
 * one the source leaves out, "unknown" when spoken) beside its source. It has no +: its amount is
 * the source's, never the lifter's, so the tap opens its detail to say one.
 */
export const OnlineFoodRow = ({ food, onPick, saving, disabled, index, count }: Props) => {
  const t = useT();
  const { brand, muted } = useTheme();
  const amount =
    food.amount.text ??
    (food.servingG != null
      ? t('foodLog.oneServing', { g: food.servingG })
      : t('foodLog.gramsAmount', { g: food.amount.grams ?? 100 }));
  const energy = t('foodLog.kcal', { n: food.kcal });
  // A macro the source leaves out (a USDA hit may) reads as unknown, never as 0.
  const macroLine = (unknown: string) => {
    const g = (n: number | null) => (n == null ? unknown : Math.round(n));
    const { proteinG, carbsG, fatG } = food.macros;
    return t('diary.macroLine', { p: g(proteinG), c: g(carbsG), f: g(fatG) });
  };
  const macros = macroLine('—');
  const maker = [food.brand, food.restaurant ? t('foodOnline.restaurant') : null]
    .filter(Boolean)
    .join(' · ');

  return (
    <View className={cardSlice(index, count)}>
      <Pressable
        onPress={onPick}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={[
          maker,
          food.name,
          amount,
          energy,
          macroLine(t('foodOnline.unknownMacro')),
          t(SOURCE_WORD.online),
        ]
          .filter(Boolean)
          .join(', ')}
        accessibilityHint={t(food.phoneId ? 'foodOnline.openHint' : 'foodOnline.pickHint')}
        accessibilityState={{ disabled, busy: saving }}
        className={[
          'min-h-11 flex-row items-center py-3',
          index > 0 ? 'border-t border-ink-700' : '',
        ].join(' ')}
      >
        <View className="min-w-0 flex-1 pr-3">
          {maker ? (
            <Text numberOfLines={1} className={META_TEXT}>
              {maker}
            </Text>
          ) : null}
          <Text className="text-base font-sans-medium text-ink-50" numberOfLines={2}>
            {food.name}
          </Text>
          <Text maxFontSizeMultiplier={CONTROL_FONT_SCALE} className="mt-1 text-sm text-ink-200">
            <Text className="font-sans-semibold text-ink-100">{amount}</Text> · {energy}
          </Text>
          <View className="mt-0.5 flex-row flex-wrap items-center gap-x-3">
            <Text maxFontSizeMultiplier={CONTROL_FONT_SCALE} className={META_TEXT}>
              {macros}
            </Text>
            <SourceTag source="online" />
          </View>
        </View>
        {saving ? (
          <ActivityIndicator color={brand} size="small" />
        ) : (
          <ChevronRightIcon color={muted} size={16} />
        )}
      </Pressable>
    </View>
  );
};
