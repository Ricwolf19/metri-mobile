import { Text, View } from 'react-native';

import { ITEM_TITLE, META_TEXT } from '@/components/ui/typography';
import { fromKgHalf } from '@/features/training/progression';
import { useT } from '@/i18n';
import { useNumberFormat } from '@/lib/useNumberFormat';
import { useEquipmentUnits } from '@/lib/useUnits';

import type { LiftChange } from '../highlights';
import { pct } from '../highlight-format';

/** Each lift's estimated max, first and last, and the change. */
export const LiftRows = ({
  changes,
  nameOf,
}: {
  changes: readonly LiftChange[];
  nameOf: (id: string) => string;
}) => {
  const t = useT();
  const { num, signed } = useNumberFormat();
  const unit = useEquipmentUnits().units;
  return (
    <>
      {changes.map((c) => (
        <View key={c.exerciseId} className="mt-3 border-t border-ink-700 pt-3">
          <Text className={ITEM_TITLE} numberOfLines={2}>
            {nameOf(c.exerciseId)}
          </Text>
          <Text className={`mt-0.5 ${META_TEXT}`}>
            {t('highlights.liftLine', {
              pct: `${signed(pct(c.change))}%`,
              from: num(fromKgHalf(c.firstKg, unit)),
              to: num(fromKgHalf(c.lastKg, unit)),
              unit,
            })}
          </Text>
        </View>
      ))}
    </>
  );
};
