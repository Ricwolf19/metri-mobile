import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Text, View } from 'react-native';

import { TopBar } from '@/components/TopBar';
import {
  ChipRow,
  EmptyState,
  Screen,
  SCREEN_GUTTER,
  SectionLabel,
  TextLink,
} from '@/components/ui';
import { META_TEXT } from '@/components/ui/typography';
import { CalcChart } from '@/features/calculators/components/CalcChart';
import type { CalcChart as Chart } from '@/features/calculators/types';
import { catalogFood } from '@/features/nutrition/catalog';
import { NutritionLabel } from '@/features/nutrition/components/NutritionLabel';
import { scale } from '@/features/nutrition/diary';
import { portionLabels, servingsFor, servingText } from '@/features/nutrition/food-log';
import { fromCatalog } from '@/features/nutrition/foods';
import { MEAL_SEEDS, mealName } from '@/features/nutrition/meals';
import { C } from '@/features/calculators/_shared';
import { useI18n, useT } from '@/i18n';

/**
 * A catalogue food's card: its nutrition label for a portion and per 100 g (the same label the
 * food detail shows when logging), where its energy comes from, and which meal ideas use it.
 * Reached from the knowledge base's food pages.
 */
const FoodDetail = () => {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useT();
  const { locale } = useI18n();
  const router = useRouter();

  const food = useMemo(() => {
    const raw = catalogFood(id);
    return raw ? { raw, view: fromCatalog(raw, locale) } : null;
  }, [id, locale]);
  const [grams, setGrams] = useState(food?.raw.servingG ?? 100);

  const usedIn = useMemo(
    () => MEAL_SEEDS.filter((m) => m.ingredients.some((i) => i.foodId === id)),
    [id],
  );

  if (!food) {
    return (
      <Screen contentClassName="px-5" header={<TopBar showBack />}>
        <View className="mt-8">
          <EmptyState hint={t('food.notFound')} />
        </View>
      </Screen>
    );
  }

  const { view } = food;
  const portion = scale(view, grams);
  // The serving, the household portions ("1 cup (240 g)") and 100 g, as the food search offers them.
  const portions = servingsFor(food.raw.servingG, null, portionLabels(food.raw.portions, locale));
  const kcalFrom = {
    protein: view.proteinG * 4,
    carbs: view.carbsG * 4,
    fat: view.fatG * 9,
  };
  const chart: Chart = {
    kind: 'split',
    segments: [
      { labelKey: 'calc.result.protein', value: kcalFrom.protein, color: C.lime },
      { labelKey: 'calc.result.carbs', value: kcalFrom.carbs, color: C.blue },
      { labelKey: 'calc.result.fat', value: kcalFrom.fat, color: C.amber },
    ],
  };

  return (
    <Screen
      scroll
      contentClassName="px-5 pb-10"
      header={
        <TopBar showBack title={view.name} subtitle={t(`food.category.${food.raw.category}`)} />
      }
    >
      <SectionLabel
        label={t('foodLog.nutrition')}
        hint={t('foodLog.nutritionHint')}
        className="mt-2"
      />
      <ChipRow
        items={portions.map((p) => ({ value: String(p.grams), label: servingText(p, t) }))}
        value={String(grams)}
        onChange={(g) => setGrams(Number(g))}
        bleed={SCREEN_GUTTER}
        accessibilityLabel={t('food.portion')}
      />
      <View className="mt-3">
        <NutritionLabel
          grams={grams}
          totals={portion}
          fiber={portion.fiberG}
          per100={view}
          extras={view.extras}
        />
      </View>

      {/* One food, one page: the label is its table (one card); the chart and the links are
          each their heading's only block, so they sit on the page (owner's call, 2026-12-03). */}
      <SectionLabel label={t('food.energySplit')} hint={t('food.energySplitHint')} />
      <CalcChart chart={chart} />

      {usedIn.length ? (
        <>
          {/* After the chart on the bare page, a line; the label's card needs none. */}
          <SectionLabel label={t('food.usedIn')} rule />
          {/* Each link a 44 dp row: a 12 dp line of text left most of a thumb outside it. */}
          {usedIn.map((m) => (
            <TextLink
              key={m.id}
              label={mealName(m, locale)}
              onPress={() => router.push({ pathname: '/food/meal/[id]', params: { id: m.id } })}
              className="min-h-11 justify-center"
            />
          ))}
        </>
      ) : null}

      <Text className={`mt-6 text-center ${META_TEXT}`}>{t('diary.dataCredit')}</Text>
    </Screen>
  );
};

export default FoodDetail;
