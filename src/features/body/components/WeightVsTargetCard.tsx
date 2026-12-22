import { Text, View } from 'react-native';

import { BulletList, Card, EmptyState, Stat, StatRow } from '@/components/ui';
import { BODY_TEXT, CONTROL_FONT_SCALE, LABEL_TEXT } from '@/components/ui/typography';
import { fromKg } from '@/features/training/progression';
import { useT } from '@/i18n';
import { settings } from '@/lib/storage';
import { useNumberFormat } from '@/lib/useNumberFormat';

import { verdictFor, type CalendarRow } from '../calendar';
import { LEVERS, leverKey } from '../interpret';

/**
 * This week against the plan. When the week is behind, the levers come BEFORE
 * any talk of food — movement, training, sleep and stress are pulled first.
 */
export const WeightVsTargetCard = ({ row }: { row: CalendarRow | null }) => {
  const t = useT();
  const { num } = useNumberFormat();
  const units = settings.getUnits();

  if (!row || row.actualKg == null) return <EmptyState hint={t('goal.emptyWeek')} />;

  const verdict = verdictFor(row);
  return (
    <Card>
      <StatRow>
        <Stat label={t('goal.planned')} value={num(fromKg(row.targetKg, units))} unit={units} />
        <Stat label={t('body.weekAverage')} value={num(fromKg(row.actualKg, units))} unit={units} />
      </StatRow>
      <Text className={`mt-4 ${BODY_TEXT}`}>
        {verdict ? t(`goal.verdict.${verdict}`) : t('goal.verdict.thin')}
      </Text>
      {verdict === 'push' ? (
        <View className="mt-3 gap-1.5">
          <Text maxFontSizeMultiplier={CONTROL_FONT_SCALE} className={LABEL_TEXT}>
            {t('goal.leversTitle')}
          </Text>
          <BulletList items={LEVERS.map((lever) => t(leverKey(lever)))} />
        </View>
      ) : null}
    </Card>
  );
};
