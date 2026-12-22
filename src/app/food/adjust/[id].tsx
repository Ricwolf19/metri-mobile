import { useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { useWatch } from 'react-hook-form';
import { View } from 'react-native';

import { useSaveForm } from '@/components/form';
import { TopBar } from '@/components/TopBar';
import { Button, EmptyState, Screen, ScreenLead, SectionLabel, useToast } from '@/components/ui';
import type { Meal, Recipe, RecipeItem } from '@/db/schema';
import { useLiveQuery } from '@/db/useLiveQuery';
import { useAuth } from '@/features/auth/auth-context';
import { FoodLinesCard } from '@/features/nutrition/components/FoodLinesCard';
import { FoodSearchSheet } from '@/features/nutrition/components/FoodSearchSheet';
import { MacroStats } from '@/features/nutrition/components/MacroStats';
import { mealOf, sumTotals } from '@/features/nutrition/diary';
import { addMealEntries, replaceEntries } from '@/features/nutrition/food-log.repo';
import {
  draftFromLine,
  lineFromDraft,
  linesFromDrafts,
  scaleLines,
  withAmount,
  withUnit,
  type LineDraft,
} from '@/features/nutrition/food-lines';
import { dishWeight, RECIPE_LIMIT } from '@/features/nutrition/recipe';
import { ingredientOf, recipeItemsQuery, recipeQuery } from '@/features/nutrition/recipes.repo';
import { useFoodUnits } from '@/features/nutrition/useFoodUnits';
import { usePhaseTargets } from '@/features/nutrition/useDiary';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { parseDecimal } from '@/lib/numbers';

type Params = {
  id: string;
  date: string;
  meal: string;
  /** The amount of the dish it starts from, in grams. */
  grams: string;
  /** The logged rows it takes the place of, comma-separated; none for a dish not logged yet. */
  entries?: string;
};

/**
 * A recipe as it was eaten THIS time: more turkey, no potatoes. Its ingredients at the amount
 * eaten, each to change, drop or add, the totals moving with them. It lands in the diary as those
 * ingredients, each its own entry (as a saved meal's foods do), so any of them can still be
 * corrected tomorrow. The recipe itself is never written.
 */
const AdjustScreen = () => {
  const t = useT();
  const { user } = useAuth();
  const { id, date, meal, grams, entries } = useLocalSearchParams<Params>();
  const userId = user?.id ?? '';
  // Deps: the user resolves after mount (`useLiveQuery`'s rule).
  const { data: rows } = useLiveQuery(recipeQuery(userId, id ?? ''), [userId, id]);
  const { data: items } = useLiveQuery(recipeItemsQuery(userId, id ?? ''), [userId, id]);
  const recipe = rows[0];
  const eaten = parseDecimal(grams ?? '');

  if (!user) return null;
  if (!recipe || !items.length || !date || eaten == null || !(eaten > 0)) {
    return (
      <Screen contentClassName="px-5" header={<TopBar showBack title={t('recipe.adjustTitle')} />}>
        <View className="mt-8">
          <EmptyState hint={t('recipe.gone')} />
        </View>
      </Screen>
    );
  }
  return (
    <AdjustForm
      key={recipe.id}
      userId={user.id}
      recipe={recipe}
      items={items}
      grams={eaten}
      to={{ date, meal: mealOf(meal) }}
      replaces={entries ? entries.split(',') : []}
    />
  );
};

const AdjustForm = ({
  userId,
  recipe,
  items,
  grams,
  to,
  replaces,
}: {
  userId: string;
  recipe: Recipe;
  items: RecipeItem[];
  grams: number;
  to: { date: string; meal: Meal };
  replaces: string[];
}) => {
  const t = useT();
  const router = useRouter();
  const toast = useToast();
  const targets = usePhaseTargets(userId);
  const unitsOf = useFoodUnits(userId);
  const [picking, setPicking] = useState(false);
  const added = useRef(0);
  const mealName = t(`diary.meal.${to.meal}`);

  const form = useSaveForm<{ items: LineDraft[] }>({
    // `create`: what is shown is logged once per press, changed or not.
    kind: 'create',
    defaultValues: {
      items: scaleLines(items.map(ingredientOf), grams / dishWeight(items, recipe.cookedG)).map(
        (line, i) => draftFromLine(line, `i${i}`, unitsOf(line.foodId)),
      ),
    },
    onSave: (v) => {
      const lines = linesFromDrafts(v.items);
      if (!lines) return false;
      if (replaces.length) replaceEntries(userId, replaces, to, lines);
      else addMealEntries(userId, { ...to, items: lines });
      haptic('confirm');
      // The diary it lands in is behind this screen.
      toast.success(
        replaces.length
          ? t('recipe.adjusted', { meal: mealName })
          : t('foodLog.addedTo', { meal: mealName }),
      );
      router.back();
    },
  });
  const lines = useWatch({ control: form.control, name: 'items' });
  const ready = linesFromDrafts(lines) != null;
  const setLines = (next: LineDraft[]) =>
    form.setValue('items', next, { shouldDirty: true, shouldValidate: true });

  return (
    <Screen
      scroll
      contentClassName="px-5 pb-10"
      header={<TopBar showBack title={t('recipe.adjustTitle')} subtitle={recipe.name} />}
      footer={
        <Button
          label={
            replaces.length
              ? t('recipe.adjustSave', { meal: mealName })
              : t('diary.addTo', { meal: mealName })
          }
          variant="brand"
          fullWidth
          disabled={!form.canSave || !ready}
          onPress={() => form.submit()}
        />
      }
    >
      <ScreenLead text={t('recipe.adjustLead')} />

      <SectionLabel
        label={t('recipe.adjustAte')}
        hint={t('recipe.adjustAteHint', { g: Math.round(grams) })}
        className="mt-2"
      />
      {lines.length ? (
        <FoodLinesCard
          lines={lines}
          unitsOf={unitsOf}
          onAmount={(i, text) => setLines(lines.map((d, j) => (j === i ? withAmount(d, text) : d)))}
          onUnit={(i, unitG) => setLines(lines.map((d, j) => (j === i ? withUnit(d, unitG) : d)))}
          onRemove={(i) => setLines(lines.filter((_, j) => j !== i))}
        />
      ) : (
        <EmptyState hint={t('recipe.noIngredients')} />
      )}
      {lines.length < RECIPE_LIMIT.items ? (
        <View className="mt-3">
          <Button
            label={t('savedMeal.addFood')}
            variant="secondary"
            onPress={() => setPicking(true)}
          />
        </View>
      ) : null}

      <SectionLabel label={t('food.totals')} rule />
      <MacroStats
        macros={ready ? sumTotals(lines.flatMap((d) => lineFromDraft(d) ?? [])) : null}
        targets={targets}
      />

      <FoodSearchSheet
        visible={picking}
        onClose={() => setPicking(false)}
        userId={userId}
        title={t('savedMeal.addFood')}
        onAdd={(line) => {
          added.current += 1;
          setLines([...lines, draftFromLine(line, `a${added.current}`, unitsOf(line.foodId))]);
        }}
      />
    </Screen>
  );
};

export default AdjustScreen;
