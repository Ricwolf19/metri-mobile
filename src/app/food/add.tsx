import { useLocalSearchParams, useRouter } from 'expo-router';
import { View } from 'react-native';

import { TopBar } from '@/components/TopBar';
import { Screen } from '@/components/ui';
import type { Meal } from '@/db/schema';
import { useAuth } from '@/features/auth/auth-context';
import { ManualButton } from '@/features/manuals/ManualButton';
import { FoodLogger } from '@/features/nutrition/components/FoodLogger';
import { MEALS } from '@/features/nutrition/diary';
import { NUTRITION_MANUALS } from '@/features/nutrition/manuals';
import { useT } from '@/i18n';
import { useTodayKey } from '@/lib/useTodayKey';

/**
 * Adding food as a screen — Home's meal buttons and the "Log food" app-icon shortcut land here;
 * the Nutrition tab opens the same `FoodLogger` as a sheet over the diary. The search stays
 * pinned under the bar and everything under it is one virtualized list, so the screen does not
 * scroll itself.
 */
const AddFood = () => {
  const t = useT();
  const router = useRouter();
  const { user } = useAuth();
  const today = useTodayKey();
  const params = useLocalSearchParams<{ meal?: string; date?: string }>();
  const meal: Meal = MEALS.includes(params.meal as Meal) ? (params.meal as Meal) : 'snack';
  const date = typeof params.date === 'string' ? params.date : today;

  if (!user) return null;

  return (
    <Screen
      contentClassName="px-5"
      header={
        <TopBar
          showBack
          title={t('diary.addTitle')}
          right={<ManualButton manual={NUTRITION_MANUALS.logger} />}
        />
      }
    >
      <View className="flex-1 pt-2">
        <FoodLogger
          userId={user.id}
          date={date}
          initialMeal={meal}
          onDone={() => router.back()}
          onLeave={(href) => router.push(href)}
        />
      </View>
    </Screen>
  );
};

export default AddFood;
