import { ControlledInput, useOpenKey, useSaveForm } from '@/components/form';
import { Sheet, SheetForm } from '@/components/ui';
import { useT } from '@/i18n';

import { MAX_WATER_ML, parseWaterMl, WATER_STEP_ML } from '../water';

type Props = {
  visible: boolean;
  onClose: () => void;
  onConfirm: (ml: number) => void;
};

/** Any amount of water, typed in ml — a bottle, a big glass — for when the quick add's glass is not it. */
export const WaterAmountSheet = ({ visible, onClose, onConfirm }: Props) => {
  const t = useT();
  // A fresh, empty field on every opening.
  const openKey = useOpenKey(visible);
  return (
    <Sheet visible={visible} onClose={onClose} title={t('water.amountTitle')}>
      <WaterAmountForm key={openKey} onConfirm={onConfirm} />
    </Sheet>
  );
};

const WaterAmountForm = ({ onConfirm }: Pick<Props, 'onConfirm'>) => {
  const t = useT();
  // `create`: one drink per opening — a second tap while the sheet falls logged it twice.
  const form = useSaveForm<{ ml: string }>({
    kind: 'create',
    defaultValues: { ml: '' },
    onSave: ({ ml }) => {
      const amount = parseWaterMl(ml);
      if (amount == null) return false;
      onConfirm(amount);
    },
  });

  return (
    <SheetForm
      onApply={() => form.submit()}
      applyLabel={t('diary.add')}
      applyDisabled={!form.canSave}
      dirty={form.isDirty}
    >
      <ControlledInput
        control={form.control}
        name="ml"
        rules={{ validate: (v) => parseWaterMl(v) != null }}
        label={t('water.amountLabel')}
        hint={t('water.amountHint', { glass: WATER_STEP_ML, max: MAX_WATER_ML })}
        keyboardType="number-pad"
        maxLength={4}
      />
    </SheetForm>
  );
};
