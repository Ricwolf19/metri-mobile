import type { Href } from 'expo-router';
import { useState } from 'react';
import { useWatch } from 'react-hook-form';
import { Text, View } from 'react-native';

import { ControlledInput, useOpenKey, useSaveForm } from '@/components/form';
import { StarIcon, StarOutlineIcon } from '@/components/icons';
import {
  Button,
  ChipRow,
  HoldButton,
  IconButton,
  SectionLabel,
  SegmentedControl,
  Select,
  SHEET_GUTTER,
  Sheet,
  SheetForm,
  TextLink,
} from '@/components/ui';
import { HINT_TEXT, ITEM_TITLE, LABEL_TEXT, LEAD_TEXT } from '@/components/ui/typography';
import type { FoodLog, Meal } from '@/db/schema';
import { useLiveQuery } from '@/db/useLiveQuery';
import { useI18n, useT } from '@/i18n';
import { announce } from '@/lib/announce';
import { haptic } from '@/lib/haptics';
import { parseDecimal, trimFloat } from '@/lib/numbers';
import { useTheme } from '@/theme/theme-context';

import { GRAM_UNIT, sameWeight } from '../amounts';
import { catalogFood } from '../catalog';
import { MEALS, mealOf, scale, type Totals } from '../diary';
import { favoriteQuery, setFavorite } from '../favorites.repo';
import { entryBasis, gramsFor, knownFiber, portionLabels, type AmountUnit } from '../food-log';
import { customFoodQuery, removeEntry, saveEntry, updateEntry } from '../food-log.repo';
import type { DiaryEntry } from '../food-merge';
import { entryLabel, fromCatalog, fromCustom, type Food } from '../foods';
import { packagedFood, packagedProductById } from '../packaged';
import { recipeForFoodQuery } from '../recipes.repo';
import { usePhaseTargets } from '../useDiary';
import { CopyEntriesSheet } from './CopyDaysSheet';
import { MacroStats } from './MacroStats';
import { NutritionLabel } from './NutritionLabel';
import { OffCredit } from './OffCredit';
import { OnlineSourceCredit } from './OnlineSourceCredit';
import { QuickAddSheet } from './QuickAddSheet';

/** What the detail shows: a food about to be logged, or an entry already in the diary — as the
 * diary lists it, maybe with rows of the same food read into it (`groupEntries`). */
export type DetailTarget =
  | { kind: 'food'; food: Food; grams: number }
  | { kind: 'entry'; entry: FoodLog & Partial<Pick<DiaryEntry, 'merged'>> };

type Props = {
  userId: string;
  /** Null closes the sheet. */
  target: DetailTarget | null;
  /** The meal a food is logged to (the picker's); an entry carries its own. */
  meal: Meal;
  /** The day a food is logged to; left out where the host only takes an amount. */
  date?: string;
  onClose: () => void;
  /** A food's Add: the host writes it, then closes. `unitG` is the unit it was counted in
   * (`amounts.ts`): the same food added again in it joins the entry. */
  onLog?: (food: Food, grams: number, unitG: number) => void;
  /**
   * A food's button, when it does not add to the meal: a described meal's draft only takes the
   * amount ("Use this amount"). Default "Add to <meal>".
   */
  confirmLabel?: string;
  /** Off to another screen (editing a food): the host closes its sheets first. */
  onLeave: (href: Href) => void;
};

/** What the amount counts: the food's serving, one of its household portions (`p<index>`), or grams. */
type UnitKey = AmountUnit | `p${number}`;

type Draft = { amount: string; unit: UnitKey; meal: Meal };

/**
 * One food, or one logged entry, the way a food diary opens it: its name, the amount (in
 * servings or grams) and Save, its calories and macros as shares of the day's targets, and its
 * nutrition label. An entry can change its amount and its meal, be copied to other days, or go
 * (held); a quick add keeps the numbers it was typed with, which its own sheet edits. A food can
 * be starred (it then leads the add sheet's History). A food's label is edited where it lives:
 * the lifter's own food on its form, a recipe's in the recipe, a catalogue or packaged food only
 * as a copy — the USDA rows and the Open Food Facts products stay as published. A packaged food
 * (scanned) shows its brand above its name and the credit its licence asks for. A full-height
 * sheet, so over the add sheet the search stays where it was.
 */
export const FoodDetailSheet = ({ target, onClose, ...props }: Props) => {
  const openKey = useOpenKey(target != null);
  // The last target stays drawn while the close plays.
  const [shown, setShown] = useState(target);
  if (target && target !== shown) setShown(target);
  return (
    <Sheet visible={target != null} onClose={onClose} snapPoints={['100%']}>
      {shown ? <DetailForm key={openKey} target={shown} onClose={onClose} {...props} /> : null}
    </Sheet>
  );
};

const DetailForm = ({
  userId,
  target,
  meal: hostMeal,
  date: hostDate,
  onClose,
  onLog,
  onLeave,
  confirmLabel,
}: Omit<Props, 'target'> & { target: DetailTarget }) => {
  const t = useT();
  const { locale } = useI18n();
  const targets = usePhaseTargets(userId);
  const { brand, muted } = useTheme();
  const [editingNumbers, setEditingNumbers] = useState(false);
  const [copying, setCopying] = useState(false);

  const entry = target.kind === 'entry' ? target.entry : null;
  const foodId = target.kind === 'food' ? target.food.id : (entry?.foodId ?? null);
  // The food behind it, read live so an edited own food shows its new label.
  const { data: own } = useLiveQuery(customFoodQuery(userId, foodId ?? ''), [userId, foodId]);
  const catalog = foodId ? (catalogFood(foodId) ?? null) : null;
  // A product of the bundled Open Food Facts extract (`off:<code>`); any other id never loads it.
  const packaged = foodId ? packagedProductById(foodId) : null;
  const food: Food | null =
    target.kind === 'food'
      ? target.food
      : catalog
        ? fromCatalog(catalog, locale)
        : packaged
          ? packagedFood(packaged)
          : own[0]
            ? fromCustom(own[0])
            : null;
  // The star and the recipe behind an own food. Deps: the food resolves with its query.
  const starKey = food?.id ?? '';
  const { data: star } = useLiveQuery(favoriteQuery(userId, starKey), [userId, starKey]);
  const starred = star.length > 0;
  const recipeKey = food?.source === 'custom' ? food.id : '';
  const { data: recipe } = useLiveQuery(recipeForFoodQuery(userId, recipeKey), [userId, recipeKey]);
  const recipeId = recipe[0]?.id ?? null;
  // A quick add (no weight) keeps the numbers it was typed with: nothing to scale.
  const weighed = target.kind === 'food' || entry?.grams != null;
  const basis =
    target.kind === 'food' ? target.food : entry && weighed ? entryBasis(entry, food) : null;
  const servingG = food && food.servingG > 0 ? food.servingG : null;
  // The food's household portions ("1 cup (240 g)"), offered as units beside the serving.
  const portions = servingG != null ? portionLabels(food?.portions, locale) : [];
  const startGrams = target.kind === 'food' ? target.grams : (entry?.grams ?? null);
  /** The unit a weight is one of: a household portion, else the serving; null for neither. */
  const keyOfWeight = (w: number): UnitKey | null => {
    const p = portions.findIndex((x) => sameWeight(x.grams, w));
    return p >= 0 ? `p${p}` : servingG != null && sameWeight(servingG, w) ? 'serving' : null;
  };
  // An entry opens in the unit it was counted in ("2" of "1 slice (107 g)"); one that never said
  // (logged before units were kept, imported), as a food does: the unit its weight is one of.
  const stored = entry?.unitG ?? null;
  const startUnit: UnitKey =
    startGrams == null
      ? 'g'
      : stored != null
        ? sameWeight(stored, GRAM_UNIT)
          ? 'g'
          : (keyOfWeight(stored) ?? 'g')
        : (keyOfWeight(startGrams) ?? 'g');
  /** The grams one of a unit weighs; null for grams themselves. */
  const unitGrams = (unit: UnitKey): number | null =>
    unit === 'g'
      ? null
      : unit === 'serving'
        ? (servingG ?? 100)
        : (portions[Number(unit.slice(1))]?.grams ?? null);
  const startPer = unitGrams(startUnit);
  const startAmount =
    startGrams == null
      ? ''
      : startPer == null
        ? String(startGrams)
        : String(trimFloat(startGrams / startPer, 2));

  // The grams a unit switch wrote its amount from. A switch rounds (100 g as 30 g servings is
  // "3.33"), so while that amount stands untouched it means these grams exactly: switching back
  // gives 100 g, not 99.9, and the form stays clean. An entry opened in its unit starts so.
  const [exact, setExact] = useState<{ unit: UnitKey; amount: string; grams: number } | null>(() =>
    startGrams != null && startPer != null
      ? { unit: startUnit, amount: startAmount, grams: startGrams }
      : null,
  );

  const toGrams = (v: Draft): number | null => {
    if (exact && exact.unit === v.unit && exact.amount === v.amount) return exact.grams;
    const per = unitGrams(v.unit);
    return gramsFor(parseDecimal(v.amount), per == null ? 'g' : 'serving', per ?? 100);
  };

  const form = useSaveForm<Draft>({
    kind: target.kind === 'food' ? 'create' : 'edit',
    defaultValues: {
      amount: startAmount,
      unit: startUnit,
      meal: entry ? entry.meal : hostMeal,
    },
    // An amount is its grams: "1 serving" and "158 g" are the same entry.
    normalize: (v) => {
      const grams = toGrams(v);
      return { amount: grams == null ? v.amount.trim() : String(grams), unit: 'g', meal: v.meal };
    },
    onSave: (v) => {
      const grams = basis ? parseDecimal(v.amount) : null;
      // `v` is normalized to grams: the unit it was counted in is the field's own.
      const unitG = unitGrams(form.getValues('unit')) ?? GRAM_UNIT;
      if (target.kind === 'food') {
        if (grams == null || !onLog) return false;
        onLog(target.food, grams, unitG);
        return;
      }
      if (!entry) return false;
      const patch: Parameters<typeof saveEntry>[1] = {};
      if (v.meal !== entry.meal) patch.meal = v.meal;
      if (basis && grams != null && grams !== entry.grams) {
        Object.assign(patch, { grams, unitG }, scale(basis, grams));
      }
      // Rows of this food read into the entry are written back as one with it.
      saveEntry(entry, patch);
      announce(t('foodLog.saved'));
      onClose();
    },
  });

  const [amount, unit, meal] = useWatch({
    control: form.control,
    name: ['amount', 'unit', 'meal'],
  });
  const grams = basis ? toGrams({ amount, unit, meal }) : null;
  // An entry at its logged amount reads its own snapshot: what was eaten stays as logged.
  const unchanged = entry != null && grams === entry.grams;
  const totals: Totals | null =
    entry && (unchanged || !basis) ? entry : basis && grams != null ? scale(basis, grams) : null;
  // A package that states no fiber reads "—", not the 0 it is stored as.
  const fiber =
    packaged && packaged.fiberG == null
      ? null
      : entry && (unchanged || !basis)
        ? knownFiber(entry)
        : (totals?.fiberG ?? null);

  const switchUnit = (next: UnitKey) => {
    if (next === unit || servingG == null) return;
    const g = toGrams({ amount, unit, meal });
    const per = unitGrams(next);
    form.setValue('unit', next, { shouldDirty: true });
    if (g != null) {
      const text = String(per == null ? g : trimFloat(g / per, 2));
      setExact({ unit: next, amount: text, grams: g });
      form.setValue('amount', text, { shouldDirty: true, shouldValidate: true });
    }
  };

  const title = entry ? entryLabel(entry, catalogFood, locale) : (food?.name ?? '');
  // The label's sugars, saturated fat and sodium: the catalogue's, for an amount that has a weight.
  const extras = basis ? (food?.extras ?? null) : null;
  const source = catalog
    ? t(`food.category.${catalog.category}`)
    : recipeId
      ? t('recipe.source')
      : food?.source === 'custom'
        ? t('foodLog.myFood')
        : food?.source === 'packaged'
          ? // The brand above the name, as a package prints it.
            (food.brand ?? t('barcode.packaged'))
          : entry && !weighed
            ? t('diary.quickAdd')
            : null;

  const toggleStar = () => {
    if (!food) return;
    setFavorite(userId, food.id, !starred);
    haptic('tick');
    announce(starred ? t('foodFav.removed') : t('foodFav.added'));
  };
  const adjustDate = entry ? entry.date : confirmLabel ? null : hostDate;
  const mealName = t(`diary.meal.${target.kind === 'food' ? hostMeal : meal}`);

  return (
    <>
      <SheetForm
        onApply={() => form.submit()}
        applyLabel={
          target.kind === 'food'
            ? (confirmLabel ?? t('diary.addTo', { meal: mealName }))
            : t('editor.save')
        }
        applyDisabled={!form.canSave}
        dirty={form.isDirty}
      >
        {source ? <Text className="text-sm text-ink-400">{source}</Text> : null}
        <View className="mt-0.5 flex-row items-start">
          <Text className="min-w-0 flex-1 pr-2 text-2xl font-sans-bold text-ink-50">{title}</Text>
          {food ? (
            <IconButton
              tone="ghost"
              icon={
                starred ? (
                  <StarIcon color={brand} size={22} />
                ) : (
                  <StarOutlineIcon color={muted} size={22} />
                )
              }
              onPress={toggleStar}
              accessibilityLabel={starred ? t('foodFav.remove') : t('foodFav.add')}
            />
          ) : null}
        </View>

        {basis ? (
          <View className="mt-5">
            <View className="flex-row items-start gap-3">
              <View className="flex-1">
                <ControlledInput
                  control={form.control}
                  name="amount"
                  rules={{
                    validate: (v, all) => toGrams({ ...all, amount: v }) != null,
                  }}
                  label={t('foodLog.amount')}
                  keyboardType="decimal-pad"
                  maxLength={7}
                  selectTextOnFocus
                />
              </View>
              {servingG != null && portions.length ? (
                <View className="flex-[1.4]">
                  <Select
                    label={t('foodLog.countIn')}
                    items={[
                      // The serving, unless a household portion already weighs as much.
                      ...(portions.some((p) => p.grams === servingG)
                        ? []
                        : [
                            {
                              value: 'serving' as const,
                              label: t('foodLog.unitServing', { g: servingG }),
                            },
                          ]),
                      ...portions.map((p, i) => ({
                        value: `p${i}` as const,
                        label: t('foodLog.portionAmount', { portion: p.label, g: p.grams }),
                      })),
                      { value: 'g', label: t('foodLog.unitGrams') },
                    ]}
                    value={unit}
                    onChange={switchUnit}
                  />
                </View>
              ) : servingG != null ? (
                <View className="flex-[1.4]">
                  <SegmentedControl
                    label={t('foodLog.countIn')}
                    segments={[
                      { value: 'serving', label: t('foodLog.unitServing', { g: servingG }) },
                      { value: 'g', label: t('foodLog.unitGrams') },
                    ]}
                    value={unit}
                    onChange={switchUnit}
                  />
                </View>
              ) : null}
            </View>
            <Text className={`mt-1.5 ${LEAD_TEXT}`}>
              {packaged?.perMl ? t('barcode.perMl') : t('diary.rawHint')}
            </Text>
          </View>
        ) : (
          <View className="mt-4">
            <Text className={LEAD_TEXT}>{t('foodLog.quickAddNote')}</Text>
            <View className="mt-3">
              <Button
                label={t('foodLog.editNumbers')}
                variant="secondary"
                onPress={() => setEditingNumbers(true)}
              />
            </View>
          </View>
        )}

        {entry ? (
          <View className="mt-4">
            <Text className={`mb-1.5 ${LABEL_TEXT}`}>{t('foodLog.meal')}</Text>
            <ChipRow
              items={MEALS.map((m) => ({ value: m, label: t(`diary.meal.${m}`) }))}
              value={meal}
              onChange={(m) => form.setValue('meal', m, { shouldDirty: true })}
              bleed={SHEET_GUTTER}
              accessibilityLabel={t('foodLog.meal')}
            />
          </View>
        ) : null}

        {entry ? (
          <View className="mt-5">
            <Button
              label={t('foodCopy.action')}
              variant="secondary"
              fullWidth
              onPress={() => setCopying(true)}
            />
          </View>
        ) : null}

        {/* A recipe rarely comes out the same twice: this time's ingredients, the recipe kept. */}
        {recipeId && adjustDate && grams != null ? (
          <View className="mt-5">
            <Button
              label={t('recipe.adjust')}
              variant="secondary"
              fullWidth
              onPress={() =>
                onLeave({
                  pathname: '/food/adjust/[id]',
                  params: {
                    id: recipeId,
                    date: adjustDate,
                    meal: entry ? entry.meal : hostMeal,
                    grams: String(grams),
                    ...(target.kind === 'entry'
                      ? { entries: [target.entry.id, ...(target.entry.merged ?? [])].join(',') }
                      : null),
                  },
                })
              }
            />
            <Text className={`mt-1.5 ${HINT_TEXT}`}>{t('recipe.adjustHint')}</Text>
          </View>
        ) : null}

        <MacroStats className="mt-6" macros={totals} targets={targets} />

        <SectionLabel label={t('foodLog.nutrition')} hint={t('foodLog.nutritionHint')} />
        {totals ? (
          <NutritionLabel
            grams={basis ? grams : null}
            totals={totals}
            fiber={fiber}
            per100={basis}
            extras={extras}
          />
        ) : null}

        {food ? (
          <View className="mt-6">
            <Text className={ITEM_TITLE}>{t('foodLog.accurate')}</Text>
            <Text className={`mb-2 mt-0.5 ${LEAD_TEXT}`}>
              {recipeId
                ? t('recipe.accurate')
                : food.source === 'custom'
                  ? t('foodLog.accurateMine')
                  : food.source === 'packaged'
                    ? t('barcode.accurate')
                    : t('foodLog.accurateCatalog')}
            </Text>
            <TextLink
              label={
                recipeId
                  ? t('recipe.edit')
                  : food.source === 'custom'
                    ? t('foodLog.editFood')
                    : t('foodLog.copyFood')
              }
              onPress={() =>
                onLeave(
                  recipeId
                    ? { pathname: '/food/recipe/[id]', params: { id: recipeId } }
                    : food.source === 'custom'
                      ? { pathname: '/food/new', params: { id: food.id } }
                      : { pathname: '/food/new', params: { from: food.id } },
                )
              }
            />
          </View>
        ) : null}

        {entry ? (
          <View className="mt-6">
            <HoldButton
              label={t('foodLog.removeEntry')}
              onComplete={() => {
                removeEntry(entry);
                announce(t('foodLog.removed'));
                onClose();
              }}
            />
          </View>
        ) : null}

        {catalog ? (
          <Text className="mt-6 text-center text-xs leading-4 text-ink-400">
            {t('diary.dataCredit')}
          </Text>
        ) : food?.source === 'packaged' ? (
          <OffCredit className="mt-6" />
        ) : food?.source === 'custom' && !recipeId ? (
          <OnlineSourceCredit userId={userId} foodId={food.id} />
        ) : null}
      </SheetForm>

      {/* Beside the form, not in its scroll: a sheet over this one (`DayDetailSheet`'s share). */}
      {/* An entry's alone: a food about to be logged has nothing to copy yet. */}
      {entry ? (
        <CopyEntriesSheet
          visible={copying}
          onClose={() => setCopying(false)}
          userId={userId}
          entries={[entry]}
          from={entry.date}
          lead={t('foodCopy.leadEntry', {
            food: title,
            meal: t(`diary.meal.${mealOf(entry.meal)}`),
          })}
        />
      ) : null}
      {entry && !weighed ? (
        <QuickAddSheet
          visible={editingNumbers}
          onClose={() => setEditingNumbers(false)}
          initial={entry}
          onConfirm={(name, typed) => {
            updateEntry(entry.id, {
              name,
              kcal: typed.kcal,
              proteinG: typed.proteinG,
              carbsG: typed.carbsG,
              fatG: typed.fatG,
            });
            announce(t('foodLog.saved'));
            setEditingNumbers(false);
            onClose();
          }}
        />
      ) : null}
    </>
  );
};
