import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { GridIcon, LeafIcon } from '@/components/icons';
import { TopBar } from '@/components/TopBar';
import {
  Button,
  Card,
  ClampedText,
  NavRow,
  Screen,
  SectionLabel,
  SegmentedControl,
  type Segment,
} from '@/components/ui';
import { BODY_TEXT, CARD_TITLE, CONTROL_FONT_SCALE, META_TEXT } from '@/components/ui/typography';
import { useAuth } from '@/features/auth/auth-context';
import { MEAL_GLYPH } from '@/features/nutrition/meal-glyphs';
import { mealTotals, mealName, MEAL_SEEDS, type MealSeed } from '@/features/nutrition/meals';
import { fitPlan, planDescription, planName, PLAN_SEEDS } from '@/features/nutrition/plans';
import { usePhaseTargets } from '@/features/nutrition/useDiary';
import { useI18n, useT } from '@/i18n';
import { useNumberFormat } from '@/lib/useNumberFormat';

type Filter = 'all' | 'breakfast' | 'lunch' | 'dinner' | 'vegan';

/**
 * Meal ideas and day plans. Worked examples: they show what a balanced plate
 * and a balanced day look like, and log in one tap — the amounts are then the
 * lifter's to adjust. With a phase running, each day plan is fitted to its
 * calories (`fitPlan`, owner's call 2026-12-02), its total the card's key number;
 * without one, the plans are the examples as written and the page says how to fit
 * them.
 */
const FoodIdeas = () => {
  const t = useT();
  const { locale } = useI18n();
  const { num } = useNumberFormat();
  const { user } = useAuth();
  const targets = usePhaseTargets(user?.id ?? '');
  const router = useRouter();
  const [filter, setFilter] = useState<Filter>('all');

  const segments: Segment<Filter>[] = [
    { value: 'all', label: t('common.all'), icon: GridIcon },
    { value: 'breakfast', label: t('diary.meal.breakfast'), icon: MEAL_GLYPH.breakfast },
    { value: 'lunch', label: t('diary.meal.lunch'), icon: MEAL_GLYPH.lunch },
    { value: 'dinner', label: t('diary.meal.dinner'), icon: MEAL_GLYPH.dinner },
    { value: 'vegan', label: t('food.vegan'), icon: LeafIcon },
  ];

  const meals = MEAL_SEEDS.filter((m) =>
    filter === 'all' ? true : filter === 'vegan' ? m.vegan : m.slots.includes(filter),
  );

  const renderMeal = (meal: MealSeed, index: number) => {
    const totals = mealTotals(meal);
    return (
      <NavRow
        key={meal.id}
        title={mealName(meal, locale)}
        line={`${t('foodLog.kcal', { n: num(totals.kcal) })} · ${t('diary.macroLine', {
          p: Math.round(totals.proteinG),
          c: Math.round(totals.carbsG),
          f: Math.round(totals.fatG),
        })}`}
        lineRole="meta"
        onPress={() => router.push({ pathname: '/food/meal/[id]', params: { id: meal.id } })}
        className={index > 0 ? 'border-t border-ink-700' : undefined}
      />
    );
  };

  return (
    <Screen
      scroll
      contentClassName="px-5 pb-10"
      header={<TopBar showBack title={t('food.ideasTitle')} subtitle={t('food.ideasSubtitle')} />}
    >
      <SectionLabel
        label={t('food.plans')}
        hint={t(targets ? 'food.plansHintFitted' : 'food.plansHint')}
        className="mt-2"
      />
      <View className="gap-3">
        {/* Without a phase the plans are examples as written: say how to make them fit. On the
            page, not in a card: a card here is a plan to open, and this is the way to fit them. */}
        {targets ? null : (
          <View className="mb-3">
            <Text className={CARD_TITLE}>{t('food.fitTitle')}</Text>
            <Text className={`mt-1 ${BODY_TEXT}`}>{t('food.fitBody')}</Text>
            <View className="mt-4">
              <Button
                label={t('goal.setUp')}
                variant="brandSoft"
                onPress={() => router.push('/body/goal')}
              />
            </View>
          </View>
        )}
        {PLAN_SEEDS.map((plan) => {
          const fitted = fitPlan(plan, targets?.kcal ?? null);
          return (
            <Pressable
              key={plan.id}
              onPress={() => router.push({ pathname: '/food/plan/[id]', params: { id: plan.id } })}
              accessibilityRole="button"
            >
              <Card>
                <View className="flex-row items-start justify-between">
                  <Text className={`min-w-0 flex-1 pr-3 ${CARD_TITLE}`}>
                    {planName(plan, locale)}
                  </Text>
                  {/* The day's calories are the card's key number. */}
                  <View className="shrink-0 flex-row items-baseline">
                    <Text
                      maxFontSizeMultiplier={CONTROL_FONT_SCALE}
                      className="text-2xl font-sans-bold text-accent"
                    >
                      {num(Math.round(fitted.totals.kcal))}
                    </Text>
                    <Text className={`ml-1 ${META_TEXT}`}>{t('diary.kcal')}</Text>
                  </View>
                </View>
                <ClampedText
                  lines={3}
                  className={`mt-1 ${BODY_TEXT}`}
                  onReadMore={() =>
                    router.push({ pathname: '/food/plan/[id]', params: { id: plan.id } })
                  }
                >
                  {planDescription(plan, locale)}
                </ClampedText>
                <Text className={`mt-2 ${META_TEXT}`}>
                  {t('food.planMeals', { n: fitted.meals.length })} ·{' '}
                  {targets
                    ? t('food.planFitted', { kcal: num(Math.round(targets.kcal)) })
                    : t('food.planAsWritten')}
                </Text>
              </Card>
            </Pressable>
          );
        })}
      </View>

      <SectionLabel label={t('food.meals')} hint={t('food.mealsHint')} />
      <View className="mb-3">
        <SegmentedControl value={filter} segments={segments} onChange={setFilter} />
      </View>
      <Card className="gap-0 py-1">{meals.map((meal, i) => renderMeal(meal, i))}</Card>
    </Screen>
  );
};

export default FoodIdeas;
