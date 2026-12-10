import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Button, SectionLabel, SegmentedControl } from '@/components/ui';
import { INJURY_TRENDS, type InjuryTrend } from '@/db/schema';
import { useLiveQuery } from '@/db/useLiveQuery';
import { useT } from '@/i18n';
import { announce } from '@/lib/announce';
import { useTodayKey } from '@/lib/useTodayKey';

import { activeInjuriesQuery, addInjuryUpdate, deleteInjuryUpdate } from '../injuries.repo';
import { problemName } from '../locks';

/**
 * The summary's quick check after a finish (owner's call, 2026-12-10): "Any pain
 * or discomfort?" Each active problem takes better / same / worse in one tap
 * (an update for today; a second pick replaces it), "Something new hurts" opens
 * the form, and "All good" puts the check away. Nothing is asked twice and
 * nothing has to be answered.
 */
export const PainCheck = ({ userId }: { userId: string }) => {
  const t = useT();
  const router = useRouter();
  const today = useTodayKey();
  const { data: active } = useLiveQuery(activeInjuriesQuery(userId), [userId]);
  // The update each pick wrote, so a changed mind replaces it instead of adding one.
  const [answered, setAnswered] = useState<Record<string, { trend: InjuryTrend; id: string }>>({});
  const [done, setDone] = useState(false);
  if (done) return null;

  const pick = (problemId: string, trend: InjuryTrend) => {
    const before = answered[problemId];
    if (before?.trend === trend) return;
    if (before) deleteInjuryUpdate(userId, before.id);
    const row = addInjuryUpdate(userId, problemId, { date: today, trend, pain: null });
    if (!row) return;
    setAnswered({ ...answered, [problemId]: { trend, id: row.id } });
    announce(t('injury.checkNoted', { trend: t(`injury.trend.${trend}`) }));
  };

  return (
    <>
      <SectionLabel label={t('injury.checkTitle')} hint={t('injury.checkHint')} />
      {active.map((problem) => (
        <View key={problem.id} className="mb-4">
          <SegmentedControl
            label={problemName(problem, t)}
            segments={INJURY_TRENDS.map((v) => ({ value: v, label: t(`injury.trend.${v}`) }))}
            value={answered[problem.id]?.trend}
            onChange={(trend) => pick(problem.id, trend)}
          />
        </View>
      ))}
      <View className="flex-row flex-wrap gap-3">
        <Button
          label={t('injury.checkNew')}
          variant="secondary"
          onPress={() => router.push('/training/injury/new')}
        />
        {!active.length ? (
          <Button
            label={t('injury.checkNone')}
            variant="ghost"
            onPress={() => {
              setDone(true);
              announce(t('injury.checkAllGood'));
            }}
          />
        ) : null}
      </View>
    </>
  );
};
