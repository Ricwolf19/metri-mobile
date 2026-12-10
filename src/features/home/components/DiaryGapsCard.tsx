import { Pressable, Text, View } from 'react-native';

import { ChevronRightIcon, CutleryIcon, DropletIcon } from '@/components/icons';
import { cardSlice, SectionLabel } from '@/components/ui';
import { HINT_TEXT, ITEM_TITLE } from '@/components/ui/typography';
import { addDays } from '@/features/body/weekly';
import { waterColor } from '@/features/nutrition/colors';
import type { DayToFill } from '@/features/nutrition/day-marks';
import { useT, type TranslationKey } from '@/i18n';
import { useDateFormat } from '@/lib/useDateFormat';
import { useTheme } from '@/theme/theme-context';
import { PRESS_RIPPLE } from '@/theme/tokens';

const RIPPLE = { color: PRESS_RIPPLE };

type Wanted = NonNullable<DayToFill['food']>;

const FOOD: Record<Wanted, TranslationKey> = {
  unlogged: 'diaryGaps.foodUnlogged',
  open: 'diaryGaps.foodOpen',
  unknown: 'diaryGaps.foodUnknown',
};

const WATER: Record<Wanted, TranslationKey> = {
  unlogged: 'diaryGaps.waterUnlogged',
  open: 'diaryGaps.waterOpen',
  unknown: 'diaryGaps.waterUnknown',
};

type Props = {
  /** The days still to fill, newest first (`useDiaryGaps`). */
  days: readonly DayToFill[];
  today: string;
  /** Opens Nutrition on that day. */
  onOpen: (date: string) => void;
};

/**
 * Home's "to fill" card (owner's call, 2026-12-10): which of the last seven days — today once
 * evening comes — still have food or water not logged, or marked unknown, each a tap to that day
 * in Nutrition to fill it in or mark it. Only the kinds the lifter keeps are asked about
 * (`followedSince`), so someone who never logs water is never told it is missing. Nothing to
 * fill, nothing drawn. What a day lacks is said in words beside its glyph, never colour alone.
 */
export const DiaryGapsCard = ({ days, today, onOpen }: Props) => {
  const t = useT();
  const { dateKey } = useDateFormat();
  const { brand, muted } = useTheme();
  if (!days.length) return null;

  const dayName = (date: string) =>
    date === today
      ? t('diary.today')
      : date === addDays(today, -1)
        ? t('timeline.yesterday')
        : dateKey(date);

  return (
    <View>
      <SectionLabel label={t('diaryGaps.title')} hint={t('diaryGaps.hint')} />
      {days.map((day, i) => {
        const food = day.food ? t(FOOD[day.food]) : null;
        const water = day.water ? t(WATER[day.water]) : null;
        const name = dayName(day.date);
        return (
          <View key={day.date} className={cardSlice(i, days.length)}>
            <Pressable
              onPress={() => onOpen(day.date)}
              android_ripple={RIPPLE}
              accessibilityRole="button"
              accessibilityLabel={[name, food, water].filter(Boolean).join('. ')}
              accessibilityHint={t('diaryGaps.a11yHint')}
              className={[
                'min-h-11 flex-row items-center gap-3 py-3',
                i > 0 ? 'border-t border-ink-700' : '',
              ].join(' ')}
            >
              <View className="min-w-0 flex-1">
                <Text className={ITEM_TITLE}>{name}</Text>
                {food ? (
                  <View className="mt-1 flex-row items-center gap-2">
                    <CutleryIcon color={brand} size={14} />
                    <Text className={`min-w-0 flex-1 ${HINT_TEXT}`}>{food}</Text>
                  </View>
                ) : null}
                {water ? (
                  <View className="mt-1 flex-row items-center gap-2">
                    <DropletIcon color={waterColor()} size={14} />
                    <Text className={`min-w-0 flex-1 ${HINT_TEXT}`}>{water}</Text>
                  </View>
                ) : null}
              </View>
              <ChevronRightIcon color={muted} size={18} />
            </Pressable>
          </View>
        );
      })}
    </View>
  );
};
