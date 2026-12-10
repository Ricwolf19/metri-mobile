import { useMemo } from 'react';
import { Text, View } from 'react-native';

import { CONTROL_FONT_SCALE, HINT_TEXT, META_TEXT } from '@/components/ui/typography';
import { useLiveQuery } from '@/db/useLiveQuery';
import { addDays } from '@/features/body/weekly';
import { weekdayLetter, WEEKDAY_KEY } from '@/features/training/labels';
import { useI18n, useT } from '@/i18n';

import { countedFoodDays, marksByDate } from '../day-marks';
import { marksBetweenQuery } from '../day-marks.repo';
import { foodStreak, STREAK_WINDOW_DAYS, weekStrip } from '../streak';
import { loggedDaysQuery } from '../streak.repo';

type Props = { userId: string; today: string };

/**
 * The diary's habit, one quiet line under the day's totals (after FatSecret's "log food every
 * day this week"): this week's seven days, Monday first, a filled dot on each day food was logged
 * and a ring on the rest — a shape, never colour alone; today's letter underlined, the days still
 * to come dashed — and how many days in a row, said positively. Nothing is red, nothing failed.
 * A day counts as the reports count it (`countedFoodDays`): a fast is logged, a day marked
 * unknown is not.
 */
export const FoodStreak = ({ userId, today }: Props) => {
  const t = useT();
  const { locale } = useI18n();
  const from = addDays(today, -STREAK_WINDOW_DAYS);
  const to = addDays(today, 7);
  // Deps are load-bearing: the user resolves after mount and the day turns over.
  const { data } = useLiveQuery(loggedDaysQuery(userId, from, to), [userId, from, to]);
  const { data: marked } = useLiveQuery(marksBetweenQuery(userId, from, to), [userId, from, to]);
  const logged = useMemo(
    () =>
      countedFoodDays(
        data.map((d) => d.date),
        marksByDate(marked),
      ),
    [data, marked],
  );
  const streak = foodStreak(logged, today);
  const week = weekStrip(logged, today);

  const line =
    streak === 0
      ? t('foodStreak.none')
      : logged.has(today)
        ? streak === 1
          ? t('foodStreak.first')
          : t('foodStreak.days', { n: streak })
        : streak === 1
          ? t('foodStreak.keepOne')
          : t('foodStreak.keep', { n: streak });
  const names = week.filter((d) => d.logged).map((d) => t(WEEKDAY_KEY[d.weekday]));
  const weekLabel = names.length
    ? t('foodStreak.weekA11y', { days: names.join(', ') })
    : t('foodStreak.weekNone');

  return (
    <View className="mt-3 flex-row items-center">
      <View accessible accessibilityLabel={weekLabel} className="flex-row gap-1.5">
        {week.map((d) => (
          <View key={d.date} className="w-[18px] items-center">
            <Text
              maxFontSizeMultiplier={CONTROL_FONT_SCALE}
              className={`${META_TEXT} ${d.isToday ? 'font-sans-bold underline' : ''}`}
            >
              {weekdayLetter(locale, d.weekday)}
            </Text>
            <View
              className={[
                'mt-1 h-3 w-3 rounded-full',
                d.logged
                  ? 'bg-lime-400'
                  : d.future
                    ? 'border border-dashed border-ink-600'
                    : 'border border-ink-400',
              ].join(' ')}
            />
          </View>
        ))}
      </View>
      <Text className={`ml-3 min-w-0 flex-1 ${HINT_TEXT}`}>{line}</Text>
    </View>
  );
};
