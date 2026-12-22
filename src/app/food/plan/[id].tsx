import { useLocalSearchParams, useRouter } from 'expo-router';
import { View } from 'react-native';

import { TopBar } from '@/components/TopBar';
import {
  Button,
  Card,
  ClampedText,
  EmptyState,
  NavRow,
  Screen,
  SectionLabel,
  useToast,
} from '@/components/ui';
import { BODY_TEXT } from '@/components/ui/typography';
import { useAuth } from '@/features/auth/auth-context';
import { PlanTotals } from '@/features/nutrition/components/PlanTotals';
import { addMealsEntries } from '@/features/nutrition/food-log.repo';
import { mealName } from '@/features/nutrition/meals';
import { fitPlan, planById, planDescription, planName } from '@/features/nutrition/plans';
import { usePhaseTargets } from '@/features/nutrition/useDiary';
import { useOnePress } from '@/features/nutrition/useOnePress';
import { useI18n, useT } from '@/i18n';
import { useNumberFormat } from '@/lib/useNumberFormat';
import { useTodayKey } from '@/lib/useTodayKey';

/**
 * A day plan: its meals, what the day adds up to, and one tap to log all of it. With a phase
 * running, every amount is fitted to its calories (`fitPlan`) — what is shown is what gets
 * logged — and the day is read against its targets; without one it is the example as written.
 */
const PlanDetail = () => {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useT();
  const { locale } = useI18n();
  const { num } = useNumberFormat();
  const router = useRouter();
  const toast = useToast();
  const { user } = useAuth();
  const today = useTodayKey();
  const targets = usePhaseTargets(user?.id ?? '');
  const once = useOnePress();

  const plan = planById(String(id));
  if (!plan || !user) {
    return (
      <Screen contentClassName="px-5" header={<TopBar showBack />}>
        <View className="mt-8">
          <EmptyState hint={t('food.notFound')} />
        </View>
      </Screen>
    );
  }

  const fitted = fitPlan(plan, targets?.kcal ?? null);

  // Once per press (a double tap logged the day twice), every meal in one transaction.
  const logDay = () =>
    once(() => {
      addMealsEntries(
        user.id,
        fitted.meals.map(({ slot, items }) => ({
          date: today,
          meal: slot,
          items: items.map((i) => ({
            foodId: i.food.id,
            name: locale === 'es' ? i.food.es : i.food.en,
            grams: i.grams,
            ...i.totals,
          })),
        })),
      );
      toast.success(
        targets
          ? t('food.planLoggedFitted', { kcal: num(Math.round(targets.kcal)) })
          : t('food.planLogged'),
      );
      router.back();
    });

  return (
    <Screen
      scroll
      contentClassName="px-5 pb-10"
      header={<TopBar showBack title={planName(plan, locale)} subtitle={t('food.planSubtitle')} />}
      footer={<Button label={t('food.logPlan')} variant="brand" fullWidth onPress={logDay} />}
    >
      {/* One plan, one page: its description and totals sit on it; only the meals, a list of
          rows to open, keep a card (owner's call, 2026-12-03). */}
      <ClampedText lines={4} className={`mt-2 ${BODY_TEXT}`}>
        {planDescription(plan, locale)}
      </ClampedText>

      <SectionLabel label={t('food.dayTotals')} />
      <PlanTotals fitted={fitted} targets={targets} />

      <SectionLabel label={t('food.theDay')} />
      <Card className="gap-0 py-1">
        {fitted.meals.map(({ slot, meal, totals }, i) => (
          <NavRow
            key={`${slot}-${meal.id}`}
            overline={t(`diary.meal.${slot}`)}
            title={mealName(meal, locale)}
            line={`${num(totals.kcal)} kcal`}
            lineRole="meta"
            onPress={() =>
              router.push({
                pathname: '/food/meal/[id]',
                // The meal opens at this plan's amounts, fitted the same way.
                params: { id: meal.id, slot, plan: plan.id },
              })
            }
            className={i > 0 ? 'border-t border-ink-700' : undefined}
          />
        ))}
      </Card>
    </Screen>
  );
};

export default PlanDetail;
