import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { ChevronRightIcon, CopyIcon, MoreIcon, PlusIcon } from '@/components/icons';
import { Card, IconButton } from '@/components/ui';
import { CARD_TITLE, ITEM_TITLE, META_TEXT } from '@/components/ui/typography';
import type { FoodLog, Meal } from '@/db/schema';
import { addDays } from '@/features/body/weekly';
import { useI18n, useT } from '@/i18n';
import { announce } from '@/lib/announce';
import { haptic } from '@/lib/haptics';
import { useDateFormat } from '@/lib/useDateFormat';
import { useNumberFormat } from '@/lib/useNumberFormat';
import { useTodayKey } from '@/lib/useTodayKey';
import { useTheme } from '@/theme/theme-context';

import { readAmount } from '../amounts';
import { catalogUnits, useCatalogLookup } from '../catalog';
import { mealColor } from '../colors';
import { sumTotals } from '../diary';
import { copyEntries } from '../food-copy.repo';
import { amountText } from '../food-log';
import type { DiaryEntry } from '../food-merge';
import { entryLabel } from '../foods';
import { AddFoodSheet } from './AddFoodSheet';
import { FoodDetailSheet, type DetailTarget } from './FoodDetailSheet';
import { MealMenuSheet } from './MealMenuSheet';

type Props = {
  meal: Meal;
  /** As the diary lists them (`useDiary`, `groupEntries`): the same food in the same unit is one
   * entry, whose `merged` rows its detail writes back as one. */
  entries: (FoodLog & Partial<Pick<DiaryEntry, 'merged'>>)[];
  userId: string;
  date: string;
  /** The same meal the day before: offered as one tap while this one is still empty. */
  previous?: readonly FoodLog[];
};

/** One meal: its running calories, what was logged, and the way to add more. Its dot is the
 * meal's colour in the week's split by meal. An entry reads its amount in the unit it was
 * counted in ("2 × 1 slice (214 g)", `readAmount`): the same food added twice is one row. The +
 * opens the food search over the diary (`AddFoodSheet`); an entry opens its own detail — its
 * label, its amount and meal to change, and the hold that removes it. A logged meal's ⋯ (or a
 * long press on its name) copies it to other days or saves it as a meal; an empty one offers the
 * day before's in one tap. */
export const MealBlock = ({ meal, entries, userId, date, previous = [] }: Props) => {
  const t = useT();
  const { locale } = useI18n();
  const lookup = useCatalogLookup();
  const { num } = useNumberFormat();
  const { dateKey } = useDateFormat();
  const today = useTodayKey();
  const { brand, muted } = useTheme();
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const [menu, setMenu] = useState(false);
  const [open, setOpen] = useState<DetailTarget | null>(null);
  const kcal = Math.round(sumTotals(entries).kcal);
  const mealName = t(`diary.meal.${meal}`);

  const offer = entries.length === 0 && previous.length > 0;
  const before = addDays(date, -1);
  const offerLine =
    previous.length === 1
      ? t('foodCopy.sourceLineOne', { kcal: Math.round(sumTotals(previous).kcal) })
      : t('foodCopy.sourceLine', {
          n: previous.length,
          kcal: Math.round(sumTotals(previous).kcal),
        });
  const copyBefore = () => {
    copyEntries(userId, previous, [date]);
    haptic('confirm');
    // It lands right here, in this meal: spoken, not toasted.
    announce(t('foodCopy.copied', { meal: mealName }));
  };

  return (
    <Card className="gap-0 py-3">
      <View className="flex-row items-center justify-between">
        <View
          className="mr-2.5 h-2.5 w-2.5 rounded-full"
          style={{ backgroundColor: mealColor(meal) }}
        />
        {/* A long press on the name opens the menu too: a shortcut, the ⋯ being the way in. */}
        <Pressable
          onLongPress={entries.length ? () => setMenu(true) : undefined}
          accessible={false}
          className="min-w-0 flex-1 pr-3"
        >
          <Text className={CARD_TITLE}>{mealName}</Text>
        </Pressable>
        <View className="shrink-0 flex-row items-center gap-3">
          {entries.length ? <Text className={META_TEXT}>{num(kcal)} kcal</Text> : null}
          {entries.length ? (
            <IconButton
              tone="ghost"
              icon={<MoreIcon color={muted} size={18} />}
              onPress={() => setMenu(true)}
              accessibilityLabel={t('foodCopy.mealMenu', { meal: mealName })}
            />
          ) : null}
          <Pressable
            onPress={() => setAdding(true)}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={t('diary.addTo', { meal: mealName })}
            className="h-8 w-8 items-center justify-center rounded-full border border-brand/30 bg-brand/10"
          >
            <PlusIcon color={brand} size={16} />
          </Pressable>
        </View>
      </View>

      {entries.map((e) => {
        const name = entryLabel(e, lookup, locale);
        const kcalText = num(Math.round(e.kcal));
        const amount = readAmount(e, e.foodId ? catalogUnits(lookup, e.foodId) : null);
        return (
          <Pressable
            key={e.id}
            onPress={() => setOpen({ kind: 'entry', entry: e })}
            accessibilityRole="button"
            accessibilityLabel={t('foodLog.entryA11y', { food: name, kcal: kcalText })}
            className="mt-2 min-h-11 flex-row items-center border-t border-ink-700 pt-2 active:opacity-80"
          >
            <View className="min-w-0 flex-1 pr-2">
              <Text className="text-sm text-ink-50" numberOfLines={1}>
                {name}
              </Text>
              <Text className={META_TEXT}>
                {amount ? `${amountText(amount, t, locale)} · ` : ''}
                {t('diary.macroLine', {
                  p: Math.round(e.proteinG),
                  c: Math.round(e.carbsG),
                  f: Math.round(e.fatG),
                })}
              </Text>
            </View>
            <Text className="mr-2 text-sm font-sans-semibold text-ink-50">{kcalText}</Text>
            <ChevronRightIcon color={muted} size={16} />
          </Pressable>
        );
      })}

      {offer ? (
        <Pressable
          onPress={copyBefore}
          accessibilityRole="button"
          accessibilityLabel={t('foodCopy.sameA11y', {
            meal: mealName,
            date: dateKey(before),
            line: offerLine,
          })}
          className="mt-2 min-h-11 flex-row items-center border-t border-ink-700 pt-2 active:opacity-80"
        >
          <CopyIcon color={brand} size={18} />
          <View className="ml-3 min-w-0 flex-1">
            <Text className={ITEM_TITLE}>
              {date === today
                ? t('foodCopy.sameAsYesterday')
                : t('foodCopy.sameAsDay', { date: dateKey(before) })}
            </Text>
            <Text className={META_TEXT}>{offerLine}</Text>
          </View>
        </Pressable>
      ) : null}

      <MealMenuSheet
        visible={menu}
        onClose={() => setMenu(false)}
        userId={userId}
        date={date}
        meal={meal}
        entries={entries}
      />
      <AddFoodSheet
        visible={adding}
        onClose={() => setAdding(false)}
        userId={userId}
        date={date}
        meal={meal}
      />
      <FoodDetailSheet
        userId={userId}
        target={open}
        meal={meal}
        onClose={() => setOpen(null)}
        onLeave={(href: Href) => {
          setOpen(null);
          router.push(href);
        }}
      />
    </Card>
  );
};
