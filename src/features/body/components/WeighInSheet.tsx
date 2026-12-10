import { useWatch } from 'react-hook-form';
import { Text } from 'react-native';

import { ControlledInput, useOpenKey, useSaveForm } from '@/components/form';
import { Sheet, SheetForm, UnitSuffix } from '@/components/ui';
import { HINT_TEXT } from '@/components/ui/typography';
import { lbToKg } from '@/features/bmr/calc';
import { fromKg } from '@/features/training/progression';
import { useT } from '@/i18n';
import { announce } from '@/lib/announce';
import { settings } from '@/lib/storage';

import { saveBodyMetric } from '../body-metrics.repo';
import { isWaterJump } from '../weekly';

type Props = {
  visible: boolean;
  onClose: () => void;
  userId: string;
  date: string;
  /** Yesterday's (or the last) reading — prefill, and the water-jump reference. */
  previousKg: number | null;
};

const parseWeight = (raw: string): number | null => {
  const n = Number(raw.replace(',', '.'));
  return raw !== '' && Number.isFinite(n) && n > 0 ? n : null;
};

/** Today's weigh-in: one number, saved. The quick path the daily habit needs. */
export const WeighInSheet = ({ visible, ...props }: Props) => {
  const t = useT();
  const openKey = useOpenKey(visible);
  return (
    <Sheet visible={visible} onClose={props.onClose} title={t('body.weighIn')}>
      <WeighInForm key={openKey} {...props} />
    </Sheet>
  );
};

const WeighInForm = ({ onClose, userId, date, previousKg }: Omit<Props, 'visible'>) => {
  const t = useT();
  const units = settings.getUnits();
  const toKg = (typed: number) => (units === 'lb' ? lbToKg(typed) : typed);

  // `create`: one reading per opening, however fast Save is tapped.
  const form = useSaveForm<{ weight: string }>({
    kind: 'create',
    defaultValues: { weight: '' },
    onSave: ({ weight }) => {
      const typed = parseWeight(weight);
      if (typed == null) return false;
      saveBodyMetric(userId, date, { weightKg: Math.round(toKg(typed) * 100) / 100 });
      announce(t('body.weighInSaved'));
      onClose();
    },
  });
  const typed = parseWeight(useWatch({ control: form.control, name: 'weight' }));
  const kg = typed != null ? toKg(typed) : null;

  return (
    <SheetForm
      onApply={() => form.submit()}
      applyLabel={t('editor.save')}
      applyDisabled={!form.canSave}
      dirty={form.isDirty}
    >
      <Text className={`mb-4 ${HINT_TEXT}`}>{t('body.weighInHint')}</Text>
      <ControlledInput
        control={form.control}
        name="weight"
        rules={{ validate: (v) => parseWeight(v) != null }}
        // The header's title is its visible name; the unit rides inside the box.
        accessibilityLabel={`${t('body.weighIn')} (${units})`}
        rightSlot={<UnitSuffix label={units} />}
        hint={
          previousKg != null
            ? t('body.lastWeighIn', { value: fromKg(previousKg, units), unit: units })
            : undefined
        }
        keyboardType="decimal-pad"
        maxLength={6}
        autoFocus
      />
      {kg != null && isWaterJump(previousKg, kg) ? (
        <Text className={`mt-3 ${HINT_TEXT}`}>{t('body.waterNote')}</Text>
      ) : null}
    </SheetForm>
  );
};
