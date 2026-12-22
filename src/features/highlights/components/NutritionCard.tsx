import { Text } from 'react-native';

import { SectionLabel } from '@/components/ui';
import { BODY_TEXT } from '@/components/ui/typography';
import { useT } from '@/i18n';
import { useNumberFormat } from '@/lib/useNumberFormat';

import type { Highlights } from '../highlights';
import { HighlightCard } from './HighlightCard';

/** The diary against its targets, and the days it does not know. */
export const NutritionCard = ({ h }: { h: Highlights }) => {
  const t = useT();
  const { num } = useNumberFormat();
  const n = h.nutrition;
  if (!n) return null;
  const kcal = t('highlights.kcalLine', { kcal: Math.round(n.avgKcal) });
  const kcalTarget =
    n.targetKcal != null ? t('highlights.targetKcal', { target: Math.round(n.targetKcal) }) : null;
  const protein = t('highlights.proteinLine', { g: Math.round(n.avgProteinG) });
  const proteinTarget =
    n.targetProteinG != null
      ? t('highlights.targetProtein', { target: Math.round(n.targetProteinG) })
      : null;
  const unknown =
    n.daysUnknown === 0
      ? null
      : n.daysUnknown === 1
        ? t('highlights.unknownDaysOne')
        : t('highlights.unknownDays', { n: n.daysUnknown });
  return (
    <>
      <SectionLabel label={t('highlights.nutrition')} />
      <HighlightCard
        eyebrow={t('highlights.daysLoggedTitle')}
        value={num(n.daysLogged)}
        unit={n.daysLogged === 1 ? t('highlights.daysUnitOne') : t('highlights.daysUnit')}
        body={[
          [kcal, kcalTarget].filter(Boolean).join(' · '),
          [protein, proteinTarget].filter(Boolean).join(' · '),
        ].join('\n')}
      >
        {unknown ? <Text className={`mt-2 ${BODY_TEXT}`}>{unknown}</Text> : null}
      </HighlightCard>
    </>
  );
};
