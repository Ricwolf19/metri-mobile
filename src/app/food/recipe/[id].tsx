import { useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { useWatch } from 'react-hook-form';
import { Text, View } from 'react-native';

import { ControlledInput, useSaveForm } from '@/components/form';
import { TopBar } from '@/components/TopBar';
import {
  Button,
  EmptyState,
  HoldButton,
  Input,
  Screen,
  ScreenLead,
  SectionLabel,
  useToast,
  useUnsavedGuard,
} from '@/components/ui';
import { LEAD_TEXT } from '@/components/ui/typography';
import type { Recipe, RecipeItem } from '@/db/schema';
import { useLiveQuery } from '@/db/useLiveQuery';
import { useAuth } from '@/features/auth/auth-context';
import { FoodLinesCard } from '@/features/nutrition/components/FoodLinesCard';
import { FoodSearchSheet } from '@/features/nutrition/components/FoodSearchSheet';
import { MacroStats } from '@/features/nutrition/components/MacroStats';
import {
  draftFromLine,
  lineFromDraft,
  linesFromDrafts,
  scaleDrafts,
  settledDraft,
  withAmount,
  withUnit,
  type LineDraft,
} from '@/features/nutrition/food-lines';
import { dishWeight, perServing, RECIPE_LIMIT, servingGrams } from '@/features/nutrition/recipe';
import {
  deleteRecipe,
  ingredientOf,
  recipeItemsQuery,
  recipeQuery,
  saveRecipe,
} from '@/features/nutrition/recipes.repo';
import { useFoodUnits } from '@/features/nutrition/useFoodUnits';
import { useT } from '@/i18n';
import { announce } from '@/lib/announce';
import { parseDecimal } from '@/lib/numbers';

type Draft = { name: string; servings: string; cooked: string; items: LineDraft[] };

/** Servings typed as a whole number in range, or null. */
const servingsOf = (raw: string): number | null => {
  const n = parseDecimal(raw);
  return n != null && Number.isInteger(n) && n >= 1 && n <= RECIPE_LIMIT.servings ? n : null;
};

/** A cooked weight: empty is none (the raw sum counts); anything typed must be a real weight. */
const cookedOf = (raw: string): number | null | undefined => {
  if (!raw.trim()) return null;
  const g = parseDecimal(raw);
  return g != null && g > 0 && g <= RECIPE_LIMIT.cookedG ? Math.round(g * 10) / 10 : undefined;
};

/**
 * A recipe: its name, the servings the whole pot makes, its cooked weight when weighed, and its
 * raw ingredients (picked from the catalogue and the lifter's own foods), each in grams, the
 * food's serving or one of its household portions. One serving's calories and macros are worked
 * out as it is typed (`recipe.ts`). "Make more or less" scales the pot to another number of
 * servings: every ingredient and the cooked weight in proportion, one serving unchanged. Saving
 * writes the recipe and the own food it is logged through (`saveRecipe`); `id` is `new` for a new
 * one.
 */
const RecipeScreen = () => {
  const t = useT();
  const { user } = useAuth();
  const { id } = useLocalSearchParams<{ id: string }>();
  const userId = user?.id ?? '';
  const isNew = !id || id === 'new';
  const key = isNew ? '' : id;
  // Deps: the user resolves after mount (`useLiveQuery`'s rule).
  const { data: rows } = useLiveQuery(recipeQuery(userId, key), [userId, key]);
  const { data: items } = useLiveQuery(recipeItemsQuery(userId, key), [userId, key]);
  // The recipe as last seen: deleting it here must not unmount the form mid-leave.
  const [kept, setKept] = useState<{ recipe: Recipe; items: RecipeItem[] } | null>(null);
  if (rows[0] && rows[0] !== kept?.recipe) setKept({ recipe: rows[0], items });

  if (!user) return null;
  const recipe = isNew ? null : (rows[0] ?? kept?.recipe ?? null);
  if (!isNew && !recipe) {
    return (
      <Screen contentClassName="px-5" header={<TopBar showBack title={t('recipe.editTitle')} />}>
        <Text className="mt-8 text-sm text-ink-300">{t('recipe.gone')}</Text>
      </Screen>
    );
  }
  return (
    <RecipeForm
      key={recipe?.id ?? 'new'}
      userId={user.id}
      recipe={recipe}
      items={recipe && rows[0] ? items : (kept?.items ?? [])}
    />
  );
};

const RecipeForm = ({
  userId,
  recipe,
  items,
}: {
  userId: string;
  recipe: Recipe | null;
  items: RecipeItem[];
}) => {
  const t = useT();
  const router = useRouter();
  const toast = useToast();
  const [picking, setPicking] = useState(false);
  const added = useRef(0);
  const unitsOf = useFoodUnits(userId);
  // The servings to scale the pot to: a tool, not a field of the recipe.
  const [scaleRaw, setScaleRaw] = useState('');

  const form = useSaveForm<Draft>({
    kind: recipe ? 'edit' : 'create',
    defaultValues: {
      name: recipe?.name ?? '',
      servings: recipe ? String(recipe.servings) : '1',
      cooked: recipe?.cookedG != null ? String(recipe.cookedG) : '',
      items: items.map((item, i) =>
        draftFromLine(ingredientOf(item), `i${i}`, unitsOf(item.foodId)),
      ),
    },
    // The row keys are the screen's, not the recipe's: a line removed and added back is no change.
    normalize: (v) => ({
      ...v,
      name: v.name.trim(),
      items: v.items.map(settledDraft),
    }),
    onSave: (v) => {
      const lines = linesFromDrafts(v.items);
      const servings = servingsOf(v.servings);
      const cookedG = cookedOf(v.cooked);
      if (!lines || servings == null || cookedG === undefined) return false;
      saveRecipe(userId, recipe?.id ?? null, {
        name: v.name,
        servings,
        cookedG,
        items: lines.map((l) => ({ ...l, grams: l.grams ?? 0 })),
      });
      if (recipe) announce(t('recipe.updated'));
      // A new recipe lands in the add sheet's My foods, out of sight from where it was made.
      else toast.success(t('recipe.saved'));
      guard.leave(() => router.back());
    },
  });
  const guard = useUnsavedGuard({ dirty: recipe != null && form.isDirty, onSave: form.saveNow });

  const [lines, servingsRaw, cookedRaw] = useWatch({
    control: form.control,
    name: ['items', 'servings', 'cooked'],
  });
  const stored = lines.flatMap((d) => {
    const line = lineFromDraft(d);
    return line?.grams != null ? [{ ...line, grams: line.grams }] : [];
  });
  const ready = linesFromDrafts(lines) != null;
  const servings = servingsOf(servingsRaw);
  const cooked = cookedOf(cookedRaw);
  const serving = ready && servings != null ? perServing(stored, servings) : null;
  const portion =
    ready && servings != null && cooked !== undefined
      ? servingGrams(stored, servings, cooked)
      : null;

  const setLines = (next: LineDraft[]) =>
    form.setValue('items', next, { shouldDirty: true, shouldValidate: true });

  // "Make more or less": every ingredient and the cooked weight times target / servings, so one
  // serving holds what it did. Lands in the draft right here, so it is spoken, not toasted.
  const scaleTarget = servingsOf(scaleRaw);
  const scaled =
    scaleTarget != null && servings != null && scaleTarget !== servings && cooked !== undefined
      ? scaleDrafts(lines, scaleTarget / servings)
      : null;
  const scaleIt = () => {
    if (!scaled || scaleTarget == null || servings == null) return;
    const factor = scaleTarget / servings;
    setLines(scaled);
    form.setValue('servings', String(scaleTarget), { shouldDirty: true, shouldValidate: true });
    if (cooked != null) {
      const next = Math.round(cooked * factor * 10) / 10;
      form.setValue('cooked', String(Math.min(next, RECIPE_LIMIT.cookedG)), {
        shouldDirty: true,
        shouldValidate: true,
      });
    }
    setScaleRaw('');
    announce(t('recipe.scaled', { n: scaleTarget }));
  };

  return (
    <Screen
      scroll
      contentClassName="px-5 pb-10"
      header={<TopBar showBack title={recipe ? t('recipe.editTitle') : t('recipe.new')} />}
      footer={
        <Button
          label={t('editor.save')}
          variant="brand"
          fullWidth
          // The ingredients are checked here: a list has no field of its own to hold a rule.
          disabled={!form.canSave || !ready}
          onPress={() => form.submit()}
        />
      }
    >
      <ScreenLead text={t('recipe.lead')} />

      {/* A form: the screen is its container, its fields and the serving's numbers on the page;
          the ingredients, a list, are one card (owner's call, 2026-12-03). */}
      <SectionLabel label={t('recipe.name')} className="mt-2" />
      <View className="gap-3">
        <ControlledInput
          control={form.control}
          name="name"
          rules={{ validate: (v) => v.trim().length >= 2 }}
          accessibilityLabel={t('recipe.name')}
          maxLength={60}
        />
        {/* Stacked full width: side by side, the Spanish labels wrapped to different heights. */}
        <ControlledInput
          control={form.control}
          name="servings"
          rules={{ validate: (v) => servingsOf(v) != null }}
          label={t('recipe.servings')}
          hint={t('recipe.servingsHint')}
          keyboardType="number-pad"
          maxLength={3}
        />
        <ControlledInput
          control={form.control}
          name="cooked"
          rules={{ validate: (v) => cookedOf(v) !== undefined }}
          label={t('recipe.cooked')}
          hint={t('recipe.cookedHint')}
          keyboardType="decimal-pad"
          maxLength={7}
        />
      </View>

      {/* Each section past the first is ruled: every one ends on the bare page, under a field,
          a button or the stats (owner's request, 2026-12-21). */}
      <SectionLabel label={t('recipe.ingredients')} hint={t('recipe.ingredientsHint')} rule />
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
            label={t('recipe.addIngredient')}
            variant="secondary"
            onPress={() => setPicking(true)}
          />
        </View>
      ) : null}

      {lines.length ? (
        <>
          <SectionLabel label={t('recipe.scale')} hint={t('recipe.scaleHint')} rule />
          <View className="flex-row items-end gap-2">
            <View className="flex-1">
              <Input
                value={scaleRaw}
                onChangeText={setScaleRaw}
                label={t('recipe.scaleTo')}
                keyboardType="number-pad"
                maxLength={3}
              />
            </View>
            <Button
              label={t('recipe.scaleAction')}
              variant="secondary"
              disabled={!scaled}
              onPress={scaleIt}
            />
          </View>
        </>
      ) : null}

      <SectionLabel
        rule
        label={t('recipe.perServing')}
        hint={
          portion != null
            ? t('recipe.perServingHint', {
                g: portion,
                total: dishWeight(stored, cooked ?? null),
              })
            : undefined
        }
      />
      <MacroStats macros={serving} />

      {recipe ? (
        <>
          <Text className={`mt-6 ${LEAD_TEXT}`}>{t('foodLines.deleteNote')}</Text>
          <View className="mt-4">
            <HoldButton
              label={t('recipe.delete')}
              onComplete={() => {
                deleteRecipe(userId, recipe.id);
                announce(t('recipe.deleted'));
                guard.leave(() => router.back());
              }}
            />
          </View>
        </>
      ) : null}

      <FoodSearchSheet
        visible={picking}
        onClose={() => setPicking(false)}
        userId={userId}
        title={t('recipe.addIngredient')}
        gramsHint={t('foodPick.gramsHint')}
        exclude={recipe?.foodId ?? null}
        onAdd={(line) => {
          added.current += 1;
          setLines([...lines, draftFromLine(line, `a${added.current}`, unitsOf(line.foodId))]);
        }}
      />
    </Screen>
  );
};

export default RecipeScreen;
