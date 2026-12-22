import { useState } from 'react';
import { Text, View } from 'react-native';

import { Button } from '@/components/ui';
import { HINT_TEXT } from '@/components/ui/typography';
import { ExerciseTrendCard } from '@/features/training/components/ExerciseTrendCard';
import { buildExerciseSeries } from '@/features/training/exercise-trend';
import { useT } from '@/i18n';
import { announce } from '@/lib/announce';
import { useEquipmentUnits } from '@/lib/useUnits';

import { sampleSession, TREND_NEXT, TREND_WEEKS } from './fixtures';
import type { DemoProps } from './registry';

/**
 * An exercise's trend card (Metrics → Exercises) over eight sample weeks of
 * bench press: the line, the estimated max, the best set and the records each
 * session set. "Log a heavier session" adds a ninth, and the records move.
 *
 * @public Required lazily by `registry.ts`, which knip cannot follow.
 */
export const TrendDemo = (_: DemoProps) => {
  const t = useT();
  const { units } = useEquipmentUnits();
  const [now] = useState(() => Date.now());
  const [more, setMore] = useState(false);

  const weeks = more ? [...TREND_WEEKS, TREND_NEXT] : TREND_WEEKS;
  const sessions = weeks.map((sets, i) =>
    sampleSession(`demo-week-${i}`, (weeks.length - 1 - i) * 7 + 1, sets, units, now),
  );
  const points = buildExerciseSeries(sessions, { loadless: false });

  return (
    <>
      <Text className={`mb-3 ${HINT_TEXT}`}>{t('demo.trend.lead')}</Text>
      <ExerciseTrendCard points={points} unit={units} />
      <View className="mt-3">
        <Button
          variant="brandSoft"
          size="sm"
          label={t(more ? 'demo.trend.logged' : 'demo.trend.log')}
          disabled={more}
          onPress={() => {
            setMore(true);
            announce(t('demo.trend.logged'));
          }}
        />
      </View>
    </>
  );
};
