import { Text, View } from 'react-native';

import { ControlledInput, useOpenKey, useSaveForm } from '@/components/form';
import { Sheet, SheetForm } from '@/components/ui';
import { HINT_TEXT } from '@/components/ui/typography';
import { useT } from '@/i18n';

import type { Totals } from '../diary';

type Typed = Pick<Totals, 'kcal' | 'proteinG' | 'carbsG' | 'fatG'>;

type Props = {
  visible: boolean;
  onClose: () => void;
  onConfirm: (name: string, totals: Totals) => void;
  /** A quick add already logged, to correct its numbers: Save then needs a change. */
  initial?: Typed & { name: string };
};

type QuickDraft = { name: string; kcal: string; protein: string; carbs: string; fat: string };

const n = (raw: string): number => {
  const v = Number(raw.replace(',', '.'));
  return Number.isFinite(v) && v > 0 ? v : 0;
};

/** A stored number back as field text: empty for a 0 nobody typed. */
const text = (v: number): string => (v > 0 ? String(v) : '');

/**
 * Calories typed straight in — a restaurant meal, a label, a rough guess. The
 * escape hatch that keeps a day logged when the exact food is not in the list;
 * a roughly-right entry beats a gap in the average.
 */
export const QuickAddSheet = ({ visible, onClose, onConfirm, initial }: Props) => {
  const t = useT();
  // A fresh form on every opening (what the old reset-on-close did).
  const openKey = useOpenKey(visible);
  return (
    <Sheet visible={visible} onClose={onClose} title={t('diary.quickAdd')}>
      <QuickAddForm key={openKey} onConfirm={onConfirm} initial={initial} />
    </Sheet>
  );
};

const QuickAddForm = ({ onConfirm, initial }: Pick<Props, 'onConfirm' | 'initial'>) => {
  const t = useT();
  // `create`: one entry per opening — the screen pops after the first, and a
  // second tap during the transition logged the meal twice. A correction is an
  // `edit`: Save waits for a real change.
  const form = useSaveForm<QuickDraft>({
    kind: initial ? 'edit' : 'create',
    defaultValues: initial
      ? {
          name: initial.name,
          kcal: text(Math.round(initial.kcal)),
          protein: text(initial.proteinG),
          carbs: text(initial.carbsG),
          fat: text(initial.fatG),
        }
      : { name: '', kcal: '', protein: '', carbs: '', fat: '' },
    onSave: (v) =>
      onConfirm(v.name.trim() || t('diary.quickAdd'), {
        kcal: Math.round(n(v.kcal)),
        proteinG: n(v.protein),
        carbsG: n(v.carbs),
        fatG: n(v.fat),
        fiberG: 0,
      }),
  });

  const macro = (label: string, name: 'protein' | 'carbs' | 'fat') => (
    <View className="flex-1">
      <ControlledInput
        control={form.control}
        name={name}
        label={`${label} g`}
        keyboardType="decimal-pad"
        maxLength={4}
      />
    </View>
  );

  return (
    <SheetForm
      onApply={() => form.submit()}
      applyLabel={initial ? t('editor.save') : t('diary.add')}
      applyDisabled={!form.canSave}
      dirty={form.isDirty}
    >
      <Text className={`mb-4 ${HINT_TEXT}`}>{t('diary.quickAddHint')}</Text>
      <View className="gap-3">
        <ControlledInput
          control={form.control}
          name="name"
          label={t('diary.nameOptional')}
          maxLength={60}
        />
        <ControlledInput
          control={form.control}
          name="kcal"
          rules={{ validate: (v) => n(v) > 0 }}
          label={t('goal.kcal')}
          keyboardType="decimal-pad"
          maxLength={5}
        />
        <View className="flex-row gap-2">
          {macro(t('goal.protein'), 'protein')}
          {macro(t('goal.carbs'), 'carbs')}
          {macro(t('goal.fat'), 'fat')}
        </View>
      </View>
    </SheetForm>
  );
};
