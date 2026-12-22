import { useCallback } from 'react';
import { View } from 'react-native';

import { EmptyState, SectionLabel } from '@/components/ui';
import { HowItWorksLink } from '@/features/docs/HowItWorksLink';
import { EffortCheckList } from '@/features/training/components/EffortCheckList';
import { exerciseDisplayName } from '@/features/training/labels';
import { useActiveEffort } from '@/features/training/useActiveEffort';
import { useI18n, useT } from '@/i18n';
import { useFocusRead } from '@/lib/useFocusRead';
import { useTodayKey } from '@/lib/useTodayKey';
import { useEquipmentUnits } from '@/lib/useUnits';

import { buildHighlights, type Period } from '../highlights';
import { highlightSources } from '../highlights.repo';
import { BodyCards } from './BodyCards';
import { NutritionCard } from './NutritionCard';
import { OtherWay } from './OtherWay';
import { TrainingCards } from './TrainingCards';

/**
 * The period's highlights, one idea per card, top to bottom: the training it
 * held, its best month (a year) and its biggest session, consistency, the
 * records and the strongest gains, the body (weight against the phase, the
 * tape's most improved site), the first and last photos behind the privacy
 * lock, the diary against its targets, what went the other way, and the
 * effort anomalies last with what to do. Every card hides without its data.
 * Read once on mount and again after each focus (`useFocusRead`).
 */
export const HighlightsBody = ({ userId, period }: { userId: string; period: Period }) => {
  const t = useT();
  const { locale } = useI18n();
  const today = useTodayKey();
  const effort = useActiveEffort(userId);
  const failureByDesign = effort.failureByDesign;
  const read = useCallback(() => {
    const sources = highlightSources(userId, period, { today, locale, failureByDesign });
    return { h: buildHighlights(sources), names: sources.names };
  }, [userId, period, today, locale, failureByDesign]);
  const { h, names } = useFocusRead(read);
  const gymUnit = useEquipmentUnits().units;
  const nameOf = (id: string) => exerciseDisplayName({ id, name: names.get(id) ?? id }, locale);

  if (h.empty)
    return (
      <View>
        <EmptyState hint={t('highlights.empty')} />
        <HowItWorksLink docId="how-metrics-reports#your-highlights" center />
      </View>
    );
  return (
    <>
      <TrainingCards h={h} nameOf={nameOf} />
      <BodyCards h={h} />
      <NutritionCard h={h} />
      <OtherWay h={h} nameOf={nameOf} />
      {h.anomalies.length ? (
        <>
          <SectionLabel label={t('highlights.anomalies')} hint={t('effortCheck.periodHint')} />
          <EffortCheckList
            anomalies={h.anomalies}
            nameOf={nameOf}
            unit={gymUnit}
            mode={effort.mode}
          />
        </>
      ) : null}
    </>
  );
};
