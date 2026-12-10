import { Controller, useWatch } from 'react-hook-form';
import { Text, View } from 'react-native';

import {
  ControlledInput,
  ControlledSegmentedControl,
  useOpenKey,
  useSaveForm,
} from '@/components/form';
import { Button, RangeField, Sheet, SheetForm } from '@/components/ui';
import { HINT_TEXT } from '@/components/ui/typography';
import { INJURY_TRENDS, type InjuryTrend } from '@/db/schema';
import { useT } from '@/i18n';
import { announce } from '@/lib/announce';
import { useTodayKey } from '@/lib/useTodayKey';

import { addInjuryUpdate } from '../injuries.repo';

type Props = {
  visible: boolean;
  onClose: () => void;
  userId: string;
  injuryId: string;
  /** The pain as last recorded: where the scale opens. */
  lastPain: number;
};

const isTrend = (v: string): v is InjuryTrend => INJURY_TRENDS.includes(v as InjuryTrend);

/** How a problem is going today: better, same or worse, the pain now, a note. */
export const InjuryUpdateSheet = ({ visible, ...props }: Props) => {
  const openKey = useOpenKey(visible);
  const t = useT();
  return (
    <Sheet visible={visible} onClose={props.onClose} title={t('injury.updateTitle')}>
      <UpdateForm key={openKey} {...props} />
    </Sheet>
  );
};

type Draft = { trend: string; pain: number; note: string };

const UpdateForm = ({ onClose, userId, injuryId, lastPain }: Omit<Props, 'visible'>) => {
  const t = useT();
  const today = useTodayKey();
  // `create`: one update per opening, however fast Save is tapped.
  const form = useSaveForm<Draft>({
    kind: 'create',
    defaultValues: { trend: '', pain: lastPain, note: '' },
    onSave: ({ trend, pain, note }) => {
      if (!isTrend(trend)) return false;
      addInjuryUpdate(userId, injuryId, { date: today, trend, pain, note });
      announce(t('injury.updateSaved'));
      onClose();
    },
  });
  const trend = useWatch({ control: form.control, name: 'trend' });

  return (
    <SheetForm>
      <ControlledSegmentedControl
        control={form.control}
        name="trend"
        label={t('injury.trendLabel')}
        segments={INJURY_TRENDS.map((v) => ({ value: v, label: t(`injury.trend.${v}`) }))}
      />
      <View className="mt-5">
        <Controller
          control={form.control}
          name="pain"
          render={({ field }) => (
            <RangeField
              label={t('injury.painLabel')}
              value={field.value}
              onChange={field.onChange}
              min={0}
              max={10}
              step={1}
            />
          )}
        />
        <Text className={`mt-1 ${HINT_TEXT}`}>{t('injury.painHint')}</Text>
      </View>
      <View className="mt-5">
        <ControlledInput
          control={form.control}
          name="note"
          label={t('injury.noteLabel')}
          hint={t('injury.noteHint')}
          maxLength={500}
          multiline
        />
      </View>
      <View className="mt-5">
        <Button
          label={t('injury.updateSave')}
          variant="brand"
          fullWidth
          disabled={!form.canSave || !isTrend(trend)}
          onPress={() => form.submit()}
        />
      </View>
    </SheetForm>
  );
};
