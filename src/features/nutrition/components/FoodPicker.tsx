import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { useEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';

import { ChevronDownIcon, XIcon, type IconProps } from '@/components/icons';
import {
  Button,
  ChipRow,
  EmptyState,
  Input,
  OptionSheet,
  SegmentedControl,
  SHEET_END,
  useSheetBleed,
} from '@/components/ui';
import { CONTROL_FONT_SCALE, HINT_TEXT } from '@/components/ui/typography';
import type { Meal, SavedMeal } from '@/db/schema';
import { useLiveQuery } from '@/db/useLiveQuery';
import { useI18n, useT, type TranslationKey } from '@/i18n';
import { announce } from '@/lib/announce';
import { FRESH_LIST } from '@/lib/fresh-list';
import { useDateFormat } from '@/lib/useDateFormat';
import { useDebounced } from '@/lib/useDebounced';
import { fold } from '@/lib/text';
import { useTodayKey } from '@/lib/useTodayKey';
import { useTheme } from '@/theme/theme-context';

import { phoneFood, useBuiltInFoods } from '../built-in';
import { searchableFoods } from '../catalog';
import { MEALS } from '../diary';
import { favoritesQuery } from '../favorites.repo';
import { catalogOnly, resultSource, sourceFilters, type SourceFilter } from '../food-sources';
import { portionLabels, recentFoods, servingsFor } from '../food-log';
import { customFoodsQuery, recentEntriesQuery } from '../food-log.repo';
import { fromCustom, prepareSearch, searchFoods, sortFoods, type Food } from '../foods';
import { recipesQuery } from '../recipes.repo';
import { lineOf, savedMealItemsQuery, savedMealsQuery, type FoodLine } from '../saved-meals.repo';
import { FoodRow } from './FoodRow';
import { SavedMealRow } from './SavedMealRow';
import { SOURCE_CHIP, SOURCE_ICON } from './source-labels';

/** The tiles a search with no result offers: make the missing food, or log its numbers. */
const NO_RESULT_ACTIONS: ReadonlySet<string> = new Set(['new', 'quick']);

/** A tile over the list: a way to log that is not a food from the list. */
export type QuickAction = {
  key: string;
  label: string;
  Icon: ComponentType<IconProps>;
  onPress: () => void;
};

type Tab = 'history' | 'search' | 'mine';

/** What My foods shows: the lifter's own foods, their saved meals, or their recipes. */
type Mine = 'foods' | 'meals' | 'recipes';

const MINE_HINT: Record<Mine, TranslationKey> = {
  foods: 'foodMine.whatFoods',
  meals: 'foodMine.whatMeals',
  recipes: 'foodMine.whatRecipes',
};

type Props = {
  userId: string;
  date: string;
  /** The meal an entry goes to; the header switches it. */
  meal: Meal;
  onMealChange: (meal: Meal) => void;
  /** The phase's calories, for each row's share; null with no phase. */
  targetKcal: number | null;
  actions: readonly QuickAction[];
  /** A row tapped: the food's detail, at the amount the row shows. */
  onOpen: (food: Food, grams: number) => void;
  /** A row's +: log that amount now. */
  onLog: (food: Food, grams: number) => void;
  /** A saved meal's +: log every food of it now. */
  onLogMeal: (items: readonly FoodLine[]) => void;
  /** A saved meal tapped: its own screen. */
  onOpenMeal: (id: string) => void;
  /** New recipe, from My foods' recipes. */
  onNewRecipe: () => void;
  /**
   * The opt-in online results for the settled query (`OnlineFoodResults`, built by `FoodLogger`):
   * AFTER the offline ones on the Search tab's All while a word is typed, and `alone` on its
   * Online filter, where every state says what it is.
   */
  online?: (query: string, alone: boolean) => ReactNode;
  /**
   * Inside a `<Sheet fill>`, as its last child: the list runs through the sheet's bottom safe
   * area to the physical edge (`sheet-bottom.tsx`), as `ExerciseList inSheet` does.
   */
  inSheet?: boolean;
};

/** Foods the History tab offers, newest first: enough for a fortnight of usual meals. */
const HISTORY_SIZE = 30;
/** The search re-filters after this pause in the typing. */
const SEARCH_DEBOUNCE_MS = 150;
/** How long a row's + reads as a check after logging. */
const LOGGED_MS = 1500;
/** The search's index is built this long after the picker mounts: once the sheet has risen, before
 * the first word is typed. */
const PREPARE_MS = 400;

type Row =
  | { kind: 'food'; food: Food; last: number | null; favorite?: boolean }
  | { kind: 'meal'; meal: SavedMeal; items: FoodLine[] };

const keyOf = (row: Row): string => (row.kind === 'food' ? row.food.id : `meal:${row.meal.id}`);

/** A food's plain row, one per food object: a keystroke over thousands of hits makes no new rows. */
const PLAIN_ROWS = new WeakMap<Food, Row>();
const plainRow = (food: Food): Row => {
  let row = PLAIN_ROWS.get(food);
  if (!row) {
    row = { kind: 'food', food, last: null };
    PLAIN_ROWS.set(food, row);
  }
  return row;
};
const asRows = (list: readonly Food[]): Row[] => list.map(plainRow);

/**
 * Choosing what was eaten, as a food diary's search does: the meal it goes to (▾ switches it),
 * the search, the ways to log without a list (`actions`), then History (the lifter's favorites
 * first, starred, then what they logged, newest first, at the amount they had), Search (their own
 * foods, and metri's while listed, A to Z until a word is typed) and My foods — their own foods,
 * their saved meals or their recipes, picked by a chip row under the tabs (2026-12-02:
 * three tabs stay three, uncluttered; a fourth and fifth segment would not fit "Mis alimentos" in
 * Spanish). Everything under the search is ONE virtualized list, so the picker must sit in a
 * bounded parent: a non-scroll `Screen` or a `<Sheet fill>` (`inSheet`).
 */
export const FoodPicker = ({
  userId,
  date,
  meal,
  onMealChange,
  targetKcal,
  actions,
  onOpen,
  onLog,
  onLogMeal,
  onOpenMeal,
  onNewRecipe,
  online,
  inSheet = false,
}: Props) => {
  const t = useT();
  const { locale } = useI18n();
  const { dateKey } = useDateFormat();
  const today = useTodayKey();
  const { brand, muted } = useTheme();
  const { inset: bleed } = useSheetBleed(inSheet);

  const { data: custom } = useLiveQuery(customFoodsQuery(userId), [userId]);
  const { data: stars } = useLiveQuery(favoritesQuery(userId), [userId]);
  const { data: recipes } = useLiveQuery(recipesQuery(userId), [userId]);
  const { data: saved } = useLiveQuery(savedMealsQuery(userId), [userId]);
  const { data: savedItems } = useLiveQuery(savedMealItemsQuery(userId), [userId]);
  // Live: a row's + logs and stays, and History must show it at once.
  const { data: latest } = useLiveQuery(recentEntriesQuery(userId, HISTORY_SIZE), [userId]);
  const recent = useMemo(() => recentFoods(latest, HISTORY_SIZE), [latest]);

  const mine = useMemo(() => custom.map(fromCustom), [custom]);
  const recipeFoods = useMemo(() => new Set(recipes.flatMap((r) => r.foodId ?? [])), [recipes]);
  // The lifter's own foods, and the whole catalogue while they list it: the same list on the next
  // opening while neither changes (`searchableFoods`), so the search's index and the A to Z order
  // are built once.
  const { on: builtIn, set: setBuiltIn } = useBuiltInFoods();
  const foods = useMemo(() => searchableFoods(mine, locale, builtIn), [mine, locale, builtIn]);
  // Ready before the first word: built after the sheet has risen, not on the first keystroke.
  useEffect(() => {
    const timer = setTimeout(() => prepareSearch(foods), PREPARE_MS);
    return () => clearTimeout(timer);
  }, [foods]);
  const history = useMemo<Row[]>(() => {
    const byId = new Map(foods.map((f) => [f.id, f]));
    // A scanned product, or a catalogue food while the catalogue is not listed: logged or starred
    // is enough to show here.
    const find = (id: string) => byId.get(id) ?? phoneFood(id, locale);
    const lastOf = new Map(recent.map((r) => [r.foodId, r.grams]));
    // The favorites lead, each once; a star on a food that is gone shows nothing.
    const starred = stars.flatMap(({ foodId }): Row[] => {
      const food = find(foodId);
      return food ? [{ kind: 'food', food, last: lastOf.get(foodId) ?? null, favorite: true }] : [];
    });
    const shown = new Set(stars.map((s) => s.foodId));
    const rest = recent.flatMap((r): Row[] => {
      const food = find(r.foodId);
      return food && !shown.has(r.foodId) ? [{ kind: 'food', food, last: r.grams }] : [];
    });
    return [...starred, ...rest];
  }, [foods, recent, stars, locale]);
  const meals = useMemo<Row[]>(
    () =>
      saved.flatMap((m): Row[] => {
        const items = savedItems.filter((i) => i.savedMealId === m.id).map(lineOf);
        return items.length ? [{ kind: 'meal', meal: m, items }] : [];
      }),
    [saved, savedItems],
  );

  const [tab, setTab] = useState<Tab>(() => (history.length ? 'history' : 'search'));
  const [kind, setKind] = useState<Mine>('foods');
  const [pickedSource, setSource] = useState<SourceFilter>('all');
  const source = pickedSource === 'catalog' && !builtIn ? 'all' : pickedSource;
  const [query, setQuery] = useState('');
  const settled = useDebounced(query.trim(), SEARCH_DEBOUNCE_MS);
  const [choosingMeal, setChoosingMeal] = useState(false);
  /** Each row's amount, as an index into its `servingsFor`, per tab. */
  const [picks, setPicks] = useState<Record<string, number>>({});
  const [logged, setLogged] = useState<string | null>(null);
  const loggedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (loggedTimer.current) clearTimeout(loggedTimer.current);
    },
    [],
  );

  // The saved meals a word names: every word in the meal's name.
  const mealsNamed = useMemo(() => {
    if (!settled) return meals;
    const words = fold(settled).split(/\s+/);
    return meals.filter(
      (r) => r.kind === 'meal' && words.every((w) => fold(r.meal.name).includes(w)),
    );
  }, [meals, settled]);

  const rows = useMemo<Row[]>(() => {
    if (tab === 'history') {
      if (!settled) return history;
      const pool = history.flatMap((r) => (r.kind === 'food' ? [r.food] : []));
      const hits = new Set(searchFoods(pool, settled).map((f) => f.id));
      return history.filter((r) => r.kind === 'food' && hits.has(r.food.id));
    }
    if (tab === 'mine' && kind === 'meals') return mealsNamed;
    if (tab === 'mine') {
      const pool = mine.filter((f) => recipeFoods.has(f.id) === (kind === 'recipes'));
      const found = settled ? searchFoods(pool, settled) : pool;
      if (kind !== 'recipes') return asRows(found);
      // A recipe opens at the amount eaten last time (owner): nobody serves themselves an exact
      // share, and asking for it on every log would be one question too many.
      const lastOf = new Map(recent.map((r) => [r.foodId, r.grams]));
      return found.map((food) => ({ kind: 'food', food, last: lastOf.get(food.id) ?? null }));
    }
    // Search, by source (owner's request, 2026-12-21). Online's answers are not rows: they stand
    // alone in the list's empty slot.
    if (source === 'online') return [];
    if (source === 'catalog') {
      return asRows(
        settled
          ? searchFoods(foods, settled).filter((f) => resultSource(f) === 'catalog')
          : catalogOnly(sortFoods(foods)),
      );
    }
    if (source === 'mine') {
      return [...mealsNamed, ...asRows(settled ? searchFoods(mine, settled) : sortFoods(mine))];
    }
    // All: a saved meal the words name leads (it is the lifter's own, and a whole meal), then
    // every food, A to Z until a word is typed: sorted once per list (`sortFoods`), not on every
    // rows change.
    return settled
      ? [...mealsNamed, ...asRows(searchFoods(foods, settled))]
      : asRows(sortFoods(foods));
  }, [tab, kind, source, settled, history, mealsNamed, mine, recipeFoods, recent, foods]);

  // A new word, tab, chip or source is a new list: it starts at its first rows, wherever the last
  // one was scrolled to (owner's call, 2026-12-10). It holds only with the list's own anchoring
  // off (`FRESH_LIST`, owner's report 2026-12-21).
  const list = useRef<FlashListRef<Row>>(null);
  useEffect(() => {
    list.current?.scrollToOffset({ offset: 0, animated: false });
  }, [settled, tab, kind, source]);

  const type = (text: string) => {
    // Typing is looking for something new: History holds only what was eaten before.
    if (!query.trim() && text.trim() && tab === 'history') setTab('search');
    setQuery(text);
  };

  const flash = (key: string) => {
    setLogged(key);
    if (loggedTimer.current) clearTimeout(loggedTimer.current);
    loggedTimer.current = setTimeout(() => setLogged(null), LOGGED_MS);
  };

  const mealName = t(`diary.meal.${meal}`);
  const searching = settled.length > 0;
  const showsMine = tab === 'mine';

  /** The tiles a search with no result offers (`NO_RESULT_ACTIONS`), the new food's first,
   * under its own name where the words make it read better ("Create it"). */
  const noResultActions = (createLabel?: string) => (
    <View className="flex-row gap-2">
      {actions
        .filter((a) => NO_RESULT_ACTIONS.has(a.key))
        .map((a) => (
          <View key={a.key} className="flex-1">
            <Button
              label={a.key === 'new' && createLabel ? createLabel : a.label}
              variant="secondary"
              onPress={a.onPress}
            />
          </View>
        ))}
    </View>
  );

  const empty = () => {
    if (tab === 'history' && !searching) return <EmptyState hint={t('diary.noRecent')} />;
    if (showsMine && !searching) {
      const hint =
        kind === 'meals'
          ? t('foodMine.noMeals')
          : kind === 'recipes'
            ? t('foodMine.noRecipes')
            : t('foodLog.noMine');
      return <EmptyState hint={hint} />;
    }
    if (tab === 'search' && source === 'online') {
      return online ? <View>{online(settled, true)}</View> : null;
    }
    if (tab === 'search' && source === 'mine') {
      if (!searching) return <EmptyState hint={t('foodLog.noMine')} />;
      return (
        <View className="gap-3">
          <EmptyState hint={t('foodSource.noMine', { query: settled })} />
          {noResultActions(t('foodSource.createIt'))}
        </View>
      );
    }
    if (tab === 'search' && !builtIn) {
      // A clean base says what it is and every way to fill it (owner): searched online, one's own,
      // or metri's list. With a word typed, the online section is the list's footer.
      return (
        <View className="gap-3">
          <EmptyState hint={t(searching ? 'foodBase.noMatch' : 'foodBase.clean')} />
          {searching ? noResultActions() : online?.('', true)}
          <Button
            label={t('foodBase.turnOn')}
            variant="ghost"
            onPress={() => {
              setBuiltIn(true);
              announce(t('foodBase.turnedOn'));
            }}
          />
        </View>
      );
    }
    return (
      <View className="gap-3">
        <EmptyState
          hint={
            tab === 'search' && source === 'catalog'
              ? t('foodSource.noCatalog', { query: settled })
              : t('diary.noResults')
          }
        />
        {/* Nothing matched: what makes the food that is missing, or logs its numbers. */}
        {noResultActions()}
      </View>
    );
  };

  return (
    <View style={bleed ? { flex: 1, marginBottom: -bleed } : { flex: 1 }}>
      <View className="mb-3 flex-row items-center">
        <Pressable
          onPress={() => setChoosingMeal(true)}
          accessibilityRole="button"
          accessibilityLabel={t('foodLog.mealSwitch', { meal: mealName })}
          className="min-h-11 min-w-0 shrink flex-row items-center"
        >
          <Text
            numberOfLines={1}
            maxFontSizeMultiplier={CONTROL_FONT_SCALE}
            className="shrink text-xl font-sans-bold text-ink-50"
          >
            {mealName}
          </Text>
          <View className="ml-1.5">
            <ChevronDownIcon color={brand} size={20} />
          </View>
        </Pressable>
        <Text
          numberOfLines={1}
          maxFontSizeMultiplier={CONTROL_FONT_SCALE}
          className="ml-auto shrink-0 pl-3 text-sm text-ink-400"
        >
          {date === today ? t('diary.today') : dateKey(date)}
        </Text>
      </View>

      <Input
        value={query}
        onChangeText={type}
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

      <View className="mt-3">
        <SegmentedControl
          segments={[
            { value: 'history', label: t('foodLog.tabHistory') },
            { value: 'search', label: t('foodLog.tabSearch') },
            { value: 'mine', label: t('foodLog.tabMine') },
          ]}
          value={tab}
          onChange={setTab}
        />
      </View>
      {tab === 'search' ? (
        // Where the results come from, one at a time or All (owner's request, 2026-12-21).
        <View className="mt-3">
          <ChipRow
            items={sourceFilters(builtIn).map((value) => ({
              value,
              label: t(SOURCE_CHIP[value]),
              icon: value === 'all' ? undefined : SOURCE_ICON[value],
            }))}
            value={source}
            onChange={setSource}
            accessibilityLabel={t('foodSource.filter')}
          />
        </View>
      ) : null}
      {showsMine ? (
        <View className="mt-3">
          <ChipRow
            items={[
              { value: 'foods', label: t('foodMine.foods') },
              { value: 'meals', label: t('foodMine.meals') },
              { value: 'recipes', label: t('foodMine.recipes') },
            ]}
            value={kind}
            onChange={setKind}
            accessibilityLabel={t('foodMine.filter')}
          />
          {/* What the three are, since the words alone do not say it (owner). */}
          <Text className={`mt-2 ${HINT_TEXT}`}>{t(MINE_HINT[kind])}</Text>
        </View>
      ) : null}

      <FlashList
        ref={list}
        data={rows}
        maintainVisibleContentPosition={FRESH_LIST}
        keyExtractor={keyOf}
        getItemType={(r) => r.kind}
        extraData={{ picks, logged, targetKcal, mealName }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
        // No stretch overscroll: while it relaxes it takes the next touch (docs/ui.md "Screens").
        overScrollMode="never"
        contentContainerStyle={{ paddingBottom: (inSheet ? SHEET_END : 40) + bleed }}
        ListHeaderComponent={
          <>
            {searching ? (
              <View className="h-3" />
            ) : (
              // The ways to log without the list (`actions`, built by `FoodLogger`), three to a
              // row: a sixth tile lands on a second row instead of squeezing the labels.
              <View className="mb-3 mt-3 flex-row flex-wrap gap-2">
                {actions.map(({ key, label, Icon, onPress }) => (
                  <Pressable
                    key={key}
                    onPress={onPress}
                    accessibilityRole="button"
                    className="min-h-16 grow basis-[30%] items-center justify-center rounded-card border border-ink-600 bg-ink-800 px-2 py-3 active:bg-ink-700"
                  >
                    <Icon color={brand} size={22} />
                    <Text
                      maxFontSizeMultiplier={CONTROL_FONT_SCALE}
                      className="mt-1.5 text-center text-sm font-sans-semibold text-ink-100"
                    >
                      {label}
                    </Text>
                  </Pressable>
                ))}
              </View>
            )}
            {showsMine && kind === 'recipes' ? (
              <View className="mb-3">
                <Button label={t('recipe.new')} variant="secondary" onPress={onNewRecipe} />
              </View>
            ) : null}
          </>
        }
        ListEmptyComponent={empty()}
        ListFooterComponent={
          <>
            {/* The catalogue's credit, wherever its foods are listed. */}
            {tab !== 'mine' &&
            rows.some((r) => r.kind === 'food' && r.food.source === 'catalog') ? (
              <Text className="mt-6 text-center text-xs leading-4 text-ink-400">
                {t('diary.dataCredit')}
              </Text>
            ) : null}
            {/* On a clean base it is half the search, so every state of it speaks. */}
            {online && tab === 'search' && searching && source === 'all'
              ? online(settled, !builtIn)
              : null}
          </>
        }
        renderItem={({ item, index }) => {
          const key = `${tab}:${keyOf(item)}`;
          if (item.kind === 'meal') {
            return (
              <SavedMealRow
                name={item.meal.name}
                items={item.items}
                mealName={mealName}
                targetKcal={targetKcal}
                onOpen={() => onOpenMeal(item.meal.id)}
                onLog={() => {
                  onLogMeal(item.items);
                  flash(key);
                }}
                logged={logged === key}
                tagged={tab === 'search'}
                index={index}
                count={rows.length}
              />
            );
          }
          const servings = servingsFor(
            item.food.servingG,
            item.last,
            portionLabels(item.food.portions, locale),
          );
          const at = (picks[key] ?? 0) % servings.length;
          const serving = servings[at];
          return (
            <FoodRow
              food={item.food}
              serving={serving}
              canCycle={servings.length > 1}
              onCycle={() => setPicks((p) => ({ ...p, [key]: at + 1 }))}
              targetKcal={targetKcal}
              onOpen={() => onOpen(item.food, serving.grams)}
              onLog={() => {
                onLog(item.food, serving.grams);
                flash(key);
              }}
              logged={logged === key}
              favorite={item.favorite}
              // Tagged where sources mix; My foods is one source, its tab says so.
              source={tab === 'mine' ? undefined : resultSource(item.food)}
              index={index}
              count={rows.length}
            />
          );
        }}
      />

      <OptionSheet
        visible={choosingMeal}
        onClose={() => setChoosingMeal(false)}
        label={t('foodLog.mealPick')}
        items={MEALS.map((m) => ({ value: m, label: t(`diary.meal.${m}`) }))}
        value={meal}
        onChange={onMealChange}
      />
    </View>
  );
};
