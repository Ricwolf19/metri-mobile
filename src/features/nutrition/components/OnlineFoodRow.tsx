import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { ChevronRightIcon } from '@/components/icons';
import { cardSlice } from '@/components/ui';
import { CONTROL_FONT_SCALE, META_TEXT } from '@/components/ui/typography';
import { useT } from '@/i18n';
import { useTheme } from '@/theme/theme-context';

import type { OnlineFood } from '../online/types';

type Props = {
  food: OnlineFood;
  /** Tapped: saved to the lifter's own foods, then opened (`FoodLogger`). */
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
 * its energy is for and that energy. It has no +: an online food is logged only once it is one of
 * the lifter's own, so the tap saves it and opens its detail.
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
  const maker = [food.brand, food.restaurant ? t('foodOnline.restaurant') : null]
    .filter(Boolean)
    .join(' · ');

  return (
    <View className={cardSlice(index, count)}>
      <Pressable
        onPress={onPick}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={[maker, food.name, amount, energy].filter(Boolean).join(', ')}
        accessibilityHint={t('foodOnline.pickHint')}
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
          <Text className="text-base text-ink-50" numberOfLines={2}>
            {food.name}
          </Text>
          <Text maxFontSizeMultiplier={CONTROL_FONT_SCALE} className="mt-1 text-sm text-ink-400">
            <Text className="font-sans-semibold text-ink-200">{amount}</Text> · {energy}
          </Text>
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
