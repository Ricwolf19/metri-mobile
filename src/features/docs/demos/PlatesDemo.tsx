import { useState } from 'react';
import { Text } from 'react-native';

import { HINT_TEXT } from '@/components/ui/typography';
import { useT } from '@/i18n';
import { useEquipmentUnits } from '@/lib/useUnits';

import { DEMO_SIDE_PLATES, demoBar } from './fixtures';
import { PlateLoader, type PlateValue } from './PlateLoader';
import type { DemoProps } from './registry';

/**
 * Plate maths: a bar loaded one side at a time, the total and each side's weight as it changes.
 *
 * @public Required lazily by `registry.ts`, which knip cannot follow.
 */
export const PlatesDemo = (_: DemoProps) => {
  const t = useT();
  const { units } = useEquipmentUnits();
  const [value, setValue] = useState<PlateValue>(() => ({
    barId: demoBar(units).id,
    plates: DEMO_SIDE_PLATES[units],
  }));
  return (
    <>
      <Text className={`mb-3 ${HINT_TEXT}`}>{t('demo.plates.lead')}</Text>
      <PlateLoader unit={units} value={value} onChange={setValue} />
    </>
  );
};
