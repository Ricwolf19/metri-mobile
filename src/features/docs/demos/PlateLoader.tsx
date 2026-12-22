import { Text, View } from 'react-native';

import { META_TEXT, VALUE_TEXT } from '@/components/ui/typography';
import type { LoadDetail } from '@/db/schema';
import { lbToKg } from '@/features/bmr/calc';
import { BarbellLoadForm } from '@/features/training/components/load/BarbellLoadForm';
import {
  addPlate,
  barInUnit,
  barLabel,
  barsFor,
  platesToSide,
  removePlate,
  totalFromSide,
} from '@/features/training/plate-math';
import { useT } from '@/i18n';
import type { Units } from '@/lib/storage';
import { useNumberFormat } from '@/lib/useNumberFormat';

/** A bar and the plates on ONE side, in the display unit. */
export type PlateValue = { barId: string; plates: number[] };

const barOf = (value: PlateValue, unit: Units) =>
  barsFor(unit).find((b) => b.id === value.barId) ?? barsFor(unit)[0];

/** The bar and both sides, in the display unit. */
export const plateTotal = (value: PlateValue, unit: Units): number =>
  totalFromSide(platesToSide(value.plates), barInUnit(barOf(value, unit), unit));

/** The picture as a set stores it (kg), so the row's summary names the plates. */
export const plateLoad = (value: PlateValue, unit: Units): LoadDetail => ({
  kind: 'barbell',
  barKg: barOf(value, unit).kg,
  platesKg: value.plates.map((p) => (unit === 'lb' ? lbToKg(p) : p)),
});

/**
 * The session's plates form (`BarbellLoadForm`, the load sheet's own) on local
 * state, with the total it adds up to: tap a plate on, its − takes it off, the
 * bar chips change the bar. The other side always matches.
 */
export const PlateLoader = ({
  unit,
  value,
  onChange,
}: {
  unit: Units;
  value: PlateValue;
  onChange: (next: PlateValue) => void;
}) => {
  const t = useT();
  const { style, num } = useNumberFormat();
  const barItems = barsFor(unit).map((b) => ({
    value: b.id,
    label: b.kg === 0 ? t('training.barNone') : `${barLabel(b, unit, style)} ${unit}`,
  }));
  const total = plateTotal(value, unit);
  return (
    <View>
      <View accessible className="flex-row flex-wrap items-baseline gap-x-2">
        <Text className={`text-2xl ${VALUE_TEXT}`}>{`${num(total)} ${unit}`}</Text>
        <Text className={META_TEXT}>
          {t('load.perSideCaption', { value: platesToSide(value.plates), unit })}
        </Text>
      </View>
      <BarbellLoadForm
        unit={unit}
        barItems={barItems}
        barId={barOf(value, unit).id}
        onBar={(barId) => onChange({ ...value, barId })}
        hasBar={barOf(value, unit).kg > 0}
        plates={value.plates}
        onAddPlate={(p) => onChange({ ...value, plates: addPlate(value.plates, p) })}
        onRemovePlate={(p) => onChange({ ...value, plates: removePlate(value.plates, p) })}
      />
    </View>
  );
};
