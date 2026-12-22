import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useWatch } from 'react-hook-form';
import { Pressable, Text, View } from 'react-native';

import { ControlledInput, useOpenKey, useSaveForm } from '@/components/form';
import { ChevronRightIcon, XIcon } from '@/components/icons';
import {
  Button,
  cardSlice,
  ChipRow,
  EmptyState,
  Input,
  Sheet,
  SHEET_END,
  SHEET_GUTTER,
  SheetForm,
  useSheetBleed,
} from '@/components/ui';
import { CONTROL_FONT_SCALE, LABEL_TEXT, META_TEXT } from '@/components/ui/typography';
import { useLiveQuery } from '@/db/useLiveQuery';
import { OnlineConsentSheet } from '@/features/online/OnlineConsentSheet';
import { useI18n, useT } from '@/i18n';
import { FRESH_LIST } from '@/lib/fresh-list';
import { useDebounced } from '@/lib/useDebounced';
import { useTheme } from '@/theme/theme-context';

import { GRAM_UNIT, sameWeight, unitChoices, unitOf } from '../amounts';
import { useBuiltInFoods } from '../built-in';
import { searchableFoods } from '../catalog';
import { scale } from '../diary';
import { foodTitle, servingsFor, servingText, unitLabel } from '../food-log';
import { draftGrams, withUnit } from '../food-lines';
import { customFoodsQuery } from '../food-log.repo';
import { fromCustom, searchFoods, sortFoods, type Food } from '../foods';
import type { FoodLine } from '../saved-meals.repo';
import { usePickOnlineFood } from '../usePickOnlineFood';
import { MacroStats } from './MacroStats';
import { OnlineFoodResults } from './OnlineFoodResults';

/** A food picked at an amount: a line of a recipe or a saved meal. */
type PickedLine = FoodLine & { grams: number };

type Props = {
  visible: boolean;
  onClose: () => void;
  userId: string;
  /** What the sheet adds to ("Add an ingredient", "Add a food"). */
  title: string;
  /** Under the amount: what it means here (raw, for a recipe). */
  gramsHint?: string;
  /** A food not to offer: a recipe's own food, which cannot be its own ingredient. */
  exclude?: string | null;
  onAdd: (line: PickedLine) => void;
};

const SEARCH_DEBOUNCE_MS = 150;

/**
 * A food and its amount, for a recipe's ingredients or a saved meal's foods: the add sheet's own
 * search (the lifter's foods, metri's while listed, then online), then the amount — one of the
 * food's serving to start with — counted in grams, its serving or a household portion (a chip
 * row: the food's own equivalences, `amounts.ts`) and what that amount holds. One sheet, two
 * steps — never a second sheet over it.
 */
export const FoodSearchSheet = ({ visible, onClose, title, ...props }: Props) => {
  const openKey = useOpenKey(visible);
  const [consent, setConsent] = useState(false);
  const close = () => {
    setConsent(false);
    onClose();
  };
  return (
    <>
      <Sheet
        visible={visible}
        onClose={close}
        title={title}
        snapPoints={['80%', '100%']}
        fill
        openFull
      >
        <Body key={openKey} {...props} onDone={close} onConsent={() => setConsent(true)} />
      </Sheet>
      <OnlineConsentSheet
        feature="foodSearch"
        visible={consent}
        onClose={() => setConsent(false)}
      />
    </>
  );
};

const Body = ({
  userId,
  gramsHint,
  exclude,
  onAdd,
  onDone,
  onConsent,
}: Omit<Props, 'visible' | 'onClose' | 'title'> & {
  onDone: () => void;
  onConsent: () => void;
}) => {
  const [picked, setPicked] = useState<Food | null>(null);
  if (picked) {
    return (
      <AmountForm
        food={picked}
        hint={gramsHint}
        onBack={() => setPicked(null)}
        onAdd={(grams, unitG) => {
          onAdd({ foodId: picked.id, name: picked.name, grams, unitG, ...scale(picked, grams) });
          onDone();
        }}
      />
    );
  }
  return (
    <SearchList
      userId={userId}
      exclude={exclude ?? null}
      onPick={setPicked}
      onConsent={onConsent}
    />
  );
};

const SearchList = ({
  userId,
  exclude,
  onPick,
  onConsent,
}: {
  userId: string;
  exclude: string | null;
  onPick: (food: Food) => void;
  /** The online search's consent sheet, from its invite. */
  onConsent: () => void;
}) => {
  const t = useT();
  const { locale } = useI18n();
  const { muted } = useTheme();
  const { inset: bleed } = useSheetBleed(true);
  const { data: custom } = useLiveQuery(customFoodsQuery(userId), [userId]);
  // The add sheet's own list while the own foods are the same (`searchableFoods`), so the search's
  // index outlives the sheet: the excluded food leaves the results, never the list, which would
  // be a second list and a second index.
  const { on: builtIn } = useBuiltInFoods();
  const foods = useMemo(
    () => searchableFoods(custom.map(fromCustom), locale, builtIn),
    [custom, locale, builtIn],
  );
  const online = usePickOnlineFood(userId, onPick);
  const [query, setQuery] = useState('');
  const settled = useDebounced(query.trim(), SEARCH_DEBOUNCE_MS);
  const rows = useMemo(() => {
    const found = settled ? searchFoods(foods, settled) : sortFoods(foods);
    return exclude ? found.filter((f) => f.id !== exclude) : found;
  }, [foods, settled, exclude]);
  // A new word is a new list: it starts at its best matches, as the add sheet's does.
  const list = useRef<FlashListRef<Food>>(null);
  useEffect(() => {
    list.current?.scrollToOffset({ offset: 0, animated: false });
  }, [settled]);

  return (
    <View className="px-5" style={{ flex: 1, marginBottom: -bleed }}>
      <Input
        value={query}
        onChangeText={setQuery}
        search={t('foodLog.search')}
        autoCorrect={false}
        maxLength={40}
        rightSlot={
          query ? (
            <Pressable
              onPress={() => setQuery('')}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel={t('foodLog.clearSearch')}
            >
              <XIcon color={muted} size={18} />
            </Pressable>
          ) : undefined
        }
      />
      <FlashList
        ref={list}
        data={rows}
        maintainVisibleContentPosition={FRESH_LIST}
        keyExtractor={(f) => f.id}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
        overScrollMode="never"
        contentContainerStyle={{ paddingTop: 12, paddingBottom: SHEET_END + bleed }}
        ListEmptyComponent={
          <EmptyState hint={t(builtIn || settled ? 'foodPick.noResults' : 'foodBase.clean')} />
        }
        ListFooterComponent={
          settled || !builtIn ? (
            <OnlineFoodResults
              query={settled}
              alone={!builtIn}
              onPick={online.pick}
              saving={online.saving}
              onLearnMore={onConsent}
            />
          ) : null
        }
        renderItem={({ item, index }) => {
          const title = foodTitle(item.name);
          const [serving] = servingsFor(item.servingG);
          const amount = serving ? servingText(serving, t) : '';
          const kcal = serving ? t('foodLog.kcal', { n: scale(item, serving.grams).kcal }) : '';
          return (
            <View className={cardSlice(index, rows.length)}>
              <Pressable
                onPress={() => onPick(item)}
                accessibilityRole="button"
                accessibilityLabel={`${item.name}, ${amount}, ${kcal}`}
                className={[
                  'min-h-11 flex-row items-center py-3',
                  index > 0 ? 'border-t border-ink-700' : '',
                ].join(' ')}
              >
                <View className="min-w-0 flex-1 pr-3">
                  <Text className="text-base text-ink-50" numberOfLines={2}>
                    {title.name}
                    {title.variant ? (
                      <Text className="text-ink-400"> ({title.variant})</Text>
                    ) : null}
                    {item.source === 'custom' ? (
                      <Text className="text-ink-400"> · {t('diary.mine')}</Text>
                    ) : null}
                  </Text>
                  <Text maxFontSizeMultiplier={CONTROL_FONT_SCALE} className={`mt-1 ${META_TEXT}`}>
                    {amount} · {kcal}
                  </Text>
                </View>
                <ChevronRightIcon color={muted} size={16} />
              </Pressable>
            </View>
          );
        }}
      />
    </View>
  );
};

const AmountForm = ({
  food,
  hint,
  onBack,
  onAdd,
}: {
  food: Food;
  hint?: string;
  onBack: () => void;
  onAdd: (grams: number, unitG: number) => void;
}) => {
  const t = useT();
  const { locale } = useI18n();
  const choices = unitChoices(food);
  // One of the food's serving to start with, in the unit that weighs it ("1 cup (158 g)").
  const [start] = useState(() => {
    const grams = food.servingG > 0 ? food.servingG : 100;
    const unitG = unitOf(grams, null, choices).unitG;
    return withUnit({ amount: String(grams), unitG: GRAM_UNIT, exact: null }, unitG);
  });
  // The grams a unit switch wrote its amount from: exact until typed over (`withUnit`).
  const [exact, setExact] = useState(start.exact);
  // `create`: one line per pick — a double tap on Add must not add it twice.
  const form = useSaveForm<{ amount: string; unit: string }>({
    kind: 'create',
    defaultValues: { amount: start.amount, unit: String(start.unitG) },
    onSave: ({ amount, unit }) => {
      const g = draftGrams({ amount, unitG: Number(unit), exact });
      if (g == null) return false;
      onAdd(g, Number(unit));
    },
  });
  const [amount, unit] = useWatch({ control: form.control, name: ['amount', 'unit'] });
  const grams = draftGrams({ amount, unitG: Number(unit), exact });
  const switchUnit = (next: string) => {
    const moved = withUnit({ amount, unitG: Number(unit), exact }, Number(next));
    setExact(moved.exact);
    form.setValue('unit', next, { shouldDirty: true });
    form.setValue('amount', moved.amount, { shouldDirty: true, shouldValidate: true });
  };
  return (
    <SheetForm
      onApply={() => form.submit()}
      applyLabel={t('foodPick.add')}
      applyDisabled={!form.canSave}
      dirty={form.isDirty}
    >
      <Text className="text-2xl font-sans-bold text-ink-50">{food.name}</Text>
      <View className="mt-4">
        <ControlledInput
          control={form.control}
          name="amount"
          rules={{
            validate: (v, all) => draftGrams({ amount: v, unitG: Number(all.unit), exact }) != null,
          }}
          label={t('foodLog.amount')}
          hint={
            sameWeight(Number(unit), GRAM_UNIT) || grams == null
              ? hint
              : [t('foodLog.gramsAmount', { g: grams }), hint].filter(Boolean).join(' · ')
          }
          keyboardType="decimal-pad"
          maxLength={7}
          selectTextOnFocus
        />
      </View>
      {choices.length > 1 ? (
        <View className="mt-4">
          <Text className={`mb-1.5 ${LABEL_TEXT}`}>{t('foodLog.countIn')}</Text>
          <ChipRow
            items={choices.map((c) => ({ value: String(c.unitG), label: unitLabel(c, t, locale) }))}
            value={unit}
            onChange={switchUnit}
            bleed={SHEET_GUTTER}
            accessibilityLabel={t('foodLog.countIn')}
          />
        </View>
      ) : null}
      <MacroStats
        className="mt-5"
        macros={grams == null ? null : scale(food, grams)}
        targets={null}
      />
      <View className="mt-5">
        <Button label={t('foodPick.back')} variant="ghost" fullWidth onPress={onBack} />
      </View>
    </SheetForm>
  );
};
