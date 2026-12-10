import { Text, View } from 'react-native';

import { CutleryIcon, DropletIcon } from '@/components/icons';
import { HINT_TEXT, ITEM_TITLE, META_TEXT } from '@/components/ui/typography';
import type { FoodLog, WaterLog } from '@/db/schema';
import { useI18n, useT, type TranslationKey } from '@/i18n';
import { useNumberFormat } from '@/lib/useNumberFormat';
import { useTheme } from '@/theme/theme-context';

import { readAmount } from '../amounts';
import { catalogUnits, useCatalogLookup } from '../catalog';
import { mealColor, waterColor } from '../colors';
import { byMeal, MEALS, sumTotals } from '../diary';
import { foodDayState, type DayMarks, type FoodDayState } from '../day-marks';
import { amountText } from '../food-log';
import { entryLabel } from '../foods';
import { litres, totalMl } from '../water';
import { MacroStats } from './MacroStats';

/** What the metrics make of a day whose food is not plainly logged, under the line of what was. */
const STATE_NOTE: Partial<Record<FoodDayState, TranslationKey>> = {
  unknown: 'dayMarks.foodUnknown',
  fasted: 'dayMarks.foodFasted',
  unlogged: 'dayMarks.foodUnlogged',
};

/** The day's diary as `useDayFood` reads it. */
type Props = {
  entries: readonly FoodLog[];
  drinks: readonly WaterLog[];
  /** The day's marks (`day-marks.ts`). */
  marks: DayMarks;
  date: string;
  today: string;
};

/**
 * A day's food as the day sheet shows it, under the training: the calories and macros, then
 * every meal that holds something — Other included — with what was eaten, and the water
 * drunk. Read-only: the diary itself is where food is changed. Nothing logged or marked,
 * nothing drawn. The day's state is said as the metrics read it (owner's call, 2026-12-10): a
 * fast, a day marked unknown (its entries still listed, left out of every average), food
 * missing beside water on a past day (unknown by itself), water marked unknown.
 */
export const DayFoodSummary = ({ entries, drinks, marks, date, today }: Props) => {
  const t = useT();
  const { locale } = useI18n();
  const lookup = useCatalogLookup();
  const { num } = useNumberFormat();
  const { brand } = useTheme();
  if (!entries.length && !drinks.length && !marks.food && !marks.water) return null;

  const meals = byMeal(entries);
  const totals = sumTotals(entries);
  const water = totalMl(drinks);
  const state = foodDayState({ date, today, entries: entries.length, mark: marks.food });
  const noteKey = STATE_NOTE[state];

  return (
    <View className="mb-3 rounded-card border border-ink-700 bg-ink-850 p-4">
      <View className="flex-row items-center gap-3">
        <View className="h-9 w-9 items-center justify-center rounded-field bg-ink-800">
          <CutleryIcon color={brand} size={18} />
        </View>
        <View className="min-w-0 flex-1">
          <Text className={ITEM_TITLE}>{t('dayDetail.food')}</Text>
          <Text className={`mt-0.5 ${META_TEXT}`}>
            {entries.length === 1
              ? t('dayDetail.foodLineOne', { kcal: Math.round(totals.kcal) })
              : entries.length
                ? t('dayDetail.foodLine', { kcal: Math.round(totals.kcal), n: entries.length })
                : state === 'fasted'
                  ? t('dayMarks.fastedShort')
                  : state === 'unknown'
                    ? t('dayMarks.unknownShort')
                    : t('dayDetail.noFood')}
          </Text>
        </View>
      </View>
      {noteKey ? <Text className={`mt-2 ${HINT_TEXT}`}>{t(noteKey)}</Text> : null}

      {entries.length ? <MacroStats className="mt-4" macros={totals} wholeGrams /> : null}

      {MEALS.filter((meal) => meals[meal].length).map((meal) => (
        <View key={meal} className="mt-3 border-t border-ink-700 pt-3">
          <View className="flex-row items-center gap-2.5">
            <View
              className="h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: mealColor(meal) }}
            />
            <Text className="min-w-0 flex-1 text-sm font-sans-medium text-ink-50">
              {t(`diary.meal.${meal}`)}
            </Text>
            <Text className="text-xs text-ink-300">
              {num(Math.round(sumTotals(meals[meal]).kcal))} {t('diary.kcal')}
            </Text>
          </View>
          {meals[meal].map((e) => {
            // In the unit it was counted in, as the diary reads it ("2 × 1 slice (214 g)").
            const amount = readAmount(e, e.foodId ? catalogUnits(lookup, e.foodId) : null);
            return (
              <View key={e.id} className="mt-1 flex-row items-baseline gap-3 pl-5">
                <Text numberOfLines={1} className="min-w-0 flex-1 text-xs text-ink-300">
                  {entryLabel(e, lookup, locale)}
                  {amount ? ` · ${amountText(amount, t, locale)}` : ''}
                </Text>
                <Text className={META_TEXT}>{num(Math.round(e.kcal))}</Text>
              </View>
            );
          })}
        </View>
      ))}

      {drinks.length || marks.water ? (
        <View className="mt-3 border-t border-ink-700 pt-3">
          <View className="flex-row items-center gap-2.5">
            <DropletIcon color={waterColor()} size={14} />
            <Text className="min-w-0 flex-1 text-sm font-sans-medium text-ink-50">
              {t('water.title')}
            </Text>
            {drinks.length ? (
              <Text className="text-xs text-ink-300">{num(litres(water))} L</Text>
            ) : null}
          </View>
          {marks.water ? (
            <Text className={`mt-1 pl-6 ${HINT_TEXT}`}>{t('dayMarks.waterUnknown')}</Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
};
