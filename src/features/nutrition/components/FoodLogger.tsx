import type { Href } from 'expo-router';
import { useState } from 'react';

import { ChatIcon, CutleryIcon, EditIcon, ScanBarcodeIcon, ZapIcon } from '@/components/icons';
import { useToast } from '@/components/ui';
import type { Meal } from '@/db/schema';
import { OnlineConsentSheet } from '@/features/online/OnlineConsentSheet';
import { useT } from '@/i18n';
import { announce } from '@/lib/announce';
import { haptic } from '@/lib/haptics';
import { captureError } from '@/lib/telemetry';

import { namedUnit } from '../amounts';
import { loggedText } from '../food-log';
import { addEntry, addMealEntries, logFood } from '../food-log.repo';
import { fromCustom, type Food } from '../foods';
import { fetchUsdaFood, isQuietFailure } from '../online/client';
import type { OnlineFood } from '../online/types';
import { saveOnlineFood } from '../online-foods.repo';
import { usePhaseTargets } from '../useDiary';
import { FoodDetailSheet, type DetailTarget } from './FoodDetailSheet';
import { FoodPicker, type QuickAction } from './FoodPicker';
import { MealTextSheet } from './MealTextSheet';
import { OnlineFoodResults } from './OnlineFoodResults';
import { QuickAddSheet } from './QuickAddSheet';

type Props = {
  userId: string;
  /** The diary day an entry goes to. */
  date: string;
  /** The meal it starts on (the + that opened it); the picker's header switches it. */
  initialMeal: Meal;
  /** In the add sheet (`AddFoodSheet`), as its body; else on the `/food/add` screen. */
  inSheet?: boolean;
  /** Logged from the detail or a quick add: the sheet closes, the screen goes back. */
  onDone: () => void;
  /** Off to another screen (a new food, the meal ideas, a food's own form): the host closes first. */
  onLeave: (href: Href) => void;
};

/**
 * Adding food to a meal, wherever it is opened: the picker, the food's detail over it, and the
 * quick add. Shared by the add sheet over the Nutrition tab and the `/food/add` screen (Home's
 * meal buttons, the "Log food" app-icon shortcut), so both log the same way. A row's + logs and
 * stays — several foods to one meal in a row — while the detail's Add and a quick add are done.
 */
export const FoodLogger = ({ userId, date, initialMeal, inSheet, onDone, onLeave }: Props) => {
  const t = useT();
  const toast = useToast();
  const targets = usePhaseTargets(userId);
  const [meal, setMeal] = useState(initialMeal);
  const [detail, setDetail] = useState<DetailTarget | null>(null);
  const [quick, setQuick] = useState(false);
  const [describing, setDescribing] = useState(false);
  const [consent, setConsent] = useState(false);
  /** The online result being saved (`source:ref`): one pick at a time. */
  const [saving, setSaving] = useState<string | null>(null);
  const mealName = t(`diary.meal.${meal}`);

  // A row's + logs one of the amount it shows, counted in the unit that amount is (a second +
  // grows the same entry); the detail says its own unit.
  const log = (food: Food, grams: number, unitG = namedUnit(grams, food)) => {
    const { joined } = logFood(userId, { date, meal }, food, grams, unitG);
    haptic('confirm');
    // Behind the sheet: the diary that would show it is out of sight.
    announce(loggedText(t, joined, food.name, mealName));
  };

  // Sheets over this one close with it, rather than vanish when it is gone.
  const finish = () => {
    setDetail(null);
    setQuick(false);
    setDescribing(false);
    setConsent(false);
    onDone();
  };
  const leave = (href: Href) => {
    setDetail(null);
    setQuick(false);
    setDescribing(false);
    setConsent(false);
    onLeave(href);
  };

  // An online result is logged only as one of the lifter's own foods: saved first (a USDA
  // food's per 100 g read through metrifitness.com on the way), then its detail opens at its
  // serving — and from then on it is found and logged offline.
  const pickOnline = async (food: OnlineFood) => {
    if (saving) return;
    setSaving(`${food.source}:${food.ref}`);
    try {
      const per = food.per100
        ? { per100: food.per100, servingG: food.servingG }
        : await fetchUsdaFood(food.ref);
      if (!per) {
        toast.info(t('foodOnline.noWeight'));
        return;
      }
      const saved = fromCustom(saveOnlineFood(userId, food, per));
      setDetail({ kind: 'food', food: saved, grams: saved.servingG > 0 ? saved.servingG : 100 });
      // News the list cannot show under the detail: it is the lifter's own now, offline too.
      toast.success(t('foodOnline.saved'));
    } catch (error) {
      // No signal, a refusal or a timeout is an answer, not a defect (root AGENTS.md).
      if (!isQuietFailure(error)) captureError(error);
      toast.error(t('foodOnline.saveFailed'));
    } finally {
      setSaving(null);
    }
  };

  // The tiles over the list, the quickest ways first (owner's call, 2026-12-02, after
  // FatSecret's scan tiles): a package's barcode, then a meal said in words. The barcode scan
  // looks up OFFLINE (the bundled Open Food Facts extract); the opt-in online search adds its
  // results under the list's (`OnlineFoodResults`, `features/nutrition/AGENTS.md`).
  const actions: QuickAction[] = [
    {
      key: 'scan',
      label: t('barcode.action'),
      Icon: ScanBarcodeIcon,
      onPress: () => leave({ pathname: '/food/scan', params: { meal, date } }),
    },
    {
      key: 'describe',
      label: t('mealText.action'),
      Icon: ChatIcon,
      onPress: () => setDescribing(true),
    },
    { key: 'quick', label: t('diary.quickAdd'), Icon: ZapIcon, onPress: () => setQuick(true) },
    { key: 'new', label: t('diary.newFood'), Icon: EditIcon, onPress: () => leave('/food/new') },
    {
      key: 'ideas',
      label: t('foodLog.ideas'),
      Icon: CutleryIcon,
      onPress: () => leave('/food/ideas'),
    },
  ];

  return (
    <>
      <FoodPicker
        userId={userId}
        date={date}
        meal={meal}
        onMealChange={setMeal}
        targetKcal={targets?.kcal ?? null}
        actions={actions}
        onOpen={(food, grams) => setDetail({ kind: 'food', food, grams })}
        onLog={log}
        onLogMeal={(items) => {
          // A saved meal lands as its foods, each its own entry to change or drop later.
          addMealEntries(userId, { date, meal, items: [...items] });
          haptic('confirm');
          announce(t('foodLog.addedTo', { meal: mealName }));
        }}
        onOpenMeal={(id) => leave({ pathname: '/food/saved/[id]', params: { id, date, meal } })}
        onNewRecipe={() => leave({ pathname: '/food/recipe/[id]', params: { id: 'new' } })}
        online={(query, alone) => (
          <OnlineFoodResults
            query={query}
            alone={alone}
            onPick={(food) => void pickOnline(food)}
            saving={saving}
            onLearnMore={() => setConsent(true)}
            onCreateAccount={() => leave('/(auth)/sign-up')}
          />
        )}
        inSheet={inSheet}
      />
      <FoodDetailSheet
        userId={userId}
        target={detail}
        meal={meal}
        onClose={() => setDetail(null)}
        onLog={(food, grams, unitG) => {
          log(food, grams, unitG);
          finish();
        }}
        onLeave={leave}
      />
      <QuickAddSheet
        visible={quick}
        onClose={() => setQuick(false)}
        onConfirm={(name, totals) => {
          addEntry(userId, { date, meal, foodId: null, name, grams: null, ...totals });
          announce(t('foodLog.addedTo', { meal: mealName }));
          finish();
        }}
      />
      <OnlineConsentSheet
        feature="foodSearch"
        visible={consent}
        onClose={() => setConsent(false)}
      />
      <MealTextSheet
        visible={describing}
        onClose={() => setDescribing(false)}
        userId={userId}
        date={date}
        meal={meal}
        onLogged={finish}
        onLeave={leave}
      />
    </>
  );
};
