import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { TopBar } from '@/components/TopBar';
import {
  Button,
  Card,
  EmptyState,
  NavRow,
  Screen,
  SectionLabel,
  SegmentedControl,
  useToast,
  type Segment,
} from '@/components/ui';
import { HINT_TEXT } from '@/components/ui/typography';
import type { Meal } from '@/db/schema';
import { useAuth } from '@/features/auth/auth-context';
import { MacroStats } from '@/features/nutrition/components/MacroStats';
import { MEALS, sumTotals } from '@/features/nutrition/diary';
import { addMealEntries } from '@/features/nutrition/food-log.repo';
import { MEAL_GLYPH } from '@/features/nutrition/meal-glyphs';
import { mealById, mealName } from '@/features/nutrition/meals';
import { fitIngredients, planById, planFactor, planName } from '@/features/nutrition/plans';
import { usePhaseTargets } from '@/features/nutrition/useDiary';
import { useOnePress } from '@/features/nutrition/useOnePress';
import { useI18n, useT } from '@/i18n';
import { useNumberFormat } from '@/lib/useNumberFormat';
import { useTodayKey } from '@/lib/useTodayKey';

/**
 * A meal idea: what is in it, what it adds up to, and one tap to log it. Opened from a day
 * plan (`plan`) with a phase running, its amounts are the plan's fitted ones — the same
 * factor the plan's day took (`planFactor`), so the meal reads as it did there.
 */
const MealDetail = () => {
  const {
    id,
    slot,
    plan: planId,
  } = useLocalSearchParams<{
    id: string;
    slot?: string;
    plan?: string;
  }>();
  const t = useT();
  const { locale } = useI18n();
  const { num } = useNumberFormat();
  const router = useRouter();
  const toast = useToast();
  const { user } = useAuth();
  const today = useTodayKey();
  const targets = usePhaseTargets(user?.id ?? '');
  const once = useOnePress();

  const meal = mealById(String(id));
  const plan = planId ? planById(String(planId)) : undefined;
  const [target, setTarget] = useState<Meal>(
    MEALS.includes(slot as Meal) ? (slot as Meal) : (meal?.slots[0] ?? 'lunch'),
  );

  if (!meal || !user) {
    return (
      <Screen contentClassName="px-5" header={<TopBar showBack />}>
        <View className="mt-8">
          <EmptyState hint={t('food.notFound')} />
        </View>
      </Screen>
    );
  }

  // Fitted only inside a plan the phase fits; a meal idea on its own stays as written.
  const fittedTo = plan && targets ? targets.kcal : null;
  const items = fitIngredients(meal, plan ? planFactor(plan, fittedTo) : 1);
  const totals = sumTotals(items.map((i) => i.totals));
  const slotSegments: Segment<Meal>[] = MEALS.map((m) => ({
    value: m,
    label: t(`diary.meal.${m}`),
    icon: MEAL_GLYPH[m],
  }));

  // Once per press: a double tap logged the meal twice.
  const logIt = () =>
    once(() => {
      addMealEntries(user.id, {
        date: today,
        meal: target,
        items: items.map((i) => ({
          foodId: i.food.id,
          name: locale === 'es' ? i.food.es : i.food.en,
          grams: i.grams,
          ...i.totals,
        })),
      });
      toast.success(t(fittedTo != null ? 'food.mealLoggedFitted' : 'food.mealLogged'));
      router.back();
    });

  return (
    <Screen
      scroll
      contentClassName="px-5 pb-10"
      header={
        <TopBar
          showBack
          title={mealName(meal, locale)}
          subtitle={
            plan ? t('food.mealInPlan', { plan: planName(plan, locale) }) : t('food.mealIdea')
          }
        />
      }
      footer={<Button label={t('food.logMeal')} variant="brand" fullWidth onPress={logIt} />}
    >
      {/* One meal, one page: its totals are their heading's only block and sit on the page;
          the ingredients, a list of rows to open, keep a card (owner's call, 2026-12-03). */}
      <SectionLabel label={t('food.totals')} className="mt-2" />
      <MacroStats macros={totals} wholeGrams />
      <Text className={`mt-4 ${HINT_TEXT}`}>
        {plan && fittedTo != null
          ? t('food.mealFittedNote', {
              kcal: num(Math.round(fittedTo)),
              plan: planName(plan, locale),
            })
          : t('food.exampleNote')}
      </Text>

      <SectionLabel label={t('food.ingredients')} />
      <Card className="gap-0 py-1">
        {items.map((i, index) => (
          <NavRow
            key={i.food.id}
            title={locale === 'es' ? i.food.es : i.food.en}
            line={`${num(i.grams)} g · ${num(i.totals.kcal)} kcal`}
            lineRole="meta"
            onPress={() => router.push({ pathname: '/food/[id]', params: { id: i.food.id } })}
            className={index > 0 ? 'border-t border-ink-700' : undefined}
          />
        ))}
      </Card>

      <SectionLabel label={t('food.logAs')} />
      <SegmentedControl value={target} segments={slotSegments} onChange={setTarget} />
    </Screen>
  );
};

export default MealDetail;
