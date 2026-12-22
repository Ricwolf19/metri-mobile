import { useState } from 'react';
import { Text, View } from 'react-native';

import { CheckIcon, PlusIcon } from '@/components/icons';
import { Button } from '@/components/ui';
import { HINT_TEXT } from '@/components/ui/typography';
import { DayTotalsCard } from '@/features/nutrition/components/DayTotalsCard';
import { scale, sumTotals } from '@/features/nutrition/diary';
import { useT } from '@/i18n';
import { announce } from '@/lib/announce';
import { useTheme } from '@/theme/theme-context';

import { DEMO_DAY, DEMO_TARGETS, SAMPLE_FOODS } from './fixtures';
import type { DemoProps } from './registry';

/**
 * Nutrition's day card (`DayTotalsCard`): the kcal ring and each macro against
 * a sample phase's targets, over a day that holds breakfast and lunch. Each
 * sample food adds once, and the ring and the bars move with it.
 *
 * @public Required lazily by `registry.ts`, which knip cannot follow.
 */
export const KcalMacrosDemo = (_: DemoProps) => {
  const t = useT();
  const { brand, muted } = useTheme();
  const [added, setAdded] = useState<readonly string[]>([]);
  const totals = sumTotals([
    DEMO_DAY,
    ...SAMPLE_FOODS.filter((f) => added.includes(f.id)).map((f) => scale(f.per100, f.grams)),
  ]);

  return (
    <>
      <Text className={`mb-3 ${HINT_TEXT}`}>{t('demo.kcal.lead')}</Text>
      <DayTotalsCard totals={totals} targets={DEMO_TARGETS} tense="today" logged />
      <View className="mt-3 gap-2">
        {SAMPLE_FOODS.map((food) => {
          const done = added.includes(food.id);
          const label = t('demo.kcal.add', { food: t(food.name), g: food.grams });
          return (
            <Button
              key={food.id}
              variant={done ? 'ghost' : 'brandSoft'}
              size="sm"
              label={label}
              disabled={done}
              accessibilityState={{ disabled: done }}
              leftIcon={
                done ? <CheckIcon color={muted} size={16} /> : <PlusIcon color={brand} size={16} />
              }
              onPress={() => {
                setAdded([...added, food.id]);
                announce(t('demo.kcal.added', { food: t(food.name) }));
              }}
            />
          );
        })}
      </View>
    </>
  );
};
