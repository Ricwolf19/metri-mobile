import { useState } from 'react';
import { Controller } from 'react-hook-form';
import { View } from 'react-native';

import { ControlledInput, useOpenKey, useSaveForm } from '@/components/form';
import { Button, DatePicker, Sheet, SheetForm } from '@/components/ui';
import { useT } from '@/i18n';
import { announce } from '@/lib/announce';
import { useDateFormat } from '@/lib/useDateFormat';
import { useTodayKey } from '@/lib/useTodayKey';

import { dateFromKey, localDateKey } from '../../dates';
import { resolveInjury } from '../injuries.repo';
import { DateTrigger } from './DateTrigger';

type Props = {
  visible: boolean;
  onClose: () => void;
  userId: string;
  injuryId: string;
  /** The day it started: it cannot be resolved before. */
  startedOn: string;
};

/** Resolving a problem: when, and how it was handled. Its locks lift; its history stays. */
export const ResolveInjurySheet = ({ visible, ...props }: Props) => {
  const openKey = useOpenKey(visible);
  const t = useT();
  return (
    <Sheet visible={visible} onClose={props.onClose} title={t('injury.resolve')}>
      <ResolveForm key={openKey} {...props} />
    </Sheet>
  );
};

type Draft = { resolvedOn: string; resolution: string };

const ResolveForm = ({ onClose, userId, injuryId, startedOn }: Omit<Props, 'visible'>) => {
  const t = useT();
  const today = useTodayKey();
  const { dateKey } = useDateFormat();
  const [picking, setPicking] = useState(false);
  const form = useSaveForm<Draft>({
    kind: 'create',
    defaultValues: { resolvedOn: today < startedOn ? startedOn : today, resolution: '' },
    onSave: ({ resolvedOn, resolution }) => {
      resolveInjury(userId, injuryId, { resolvedOn, resolution });
      announce(t('injury.resolvedAnnounce'));
      onClose();
    },
  });

  return (
    <SheetForm>
      <Controller
        control={form.control}
        name="resolvedOn"
        render={({ field }) => (
          <>
            <DateTrigger
              label={t('injury.resolvedOnLabel')}
              value={dateKey(field.value)}
              expanded={picking}
              onPress={() => setPicking((v) => !v)}
            />
            {picking ? (
              <View className="mt-3">
                <DatePicker
                  value={dateFromKey(field.value)}
                  // Between the day it started and today.
                  onChange={(next) => {
                    const key = localDateKey(next);
                    field.onChange(key > today ? today : key < startedOn ? startedOn : key);
                  }}
                  yearsBack={10}
                />
              </View>
            ) : null}
          </>
        )}
      />
      <View className="mt-5">
        <ControlledInput
          control={form.control}
          name="resolution"
          label={t('injury.resolution')}
          hint={t('injury.resolutionHint')}
          maxLength={500}
          multiline
        />
      </View>
      <View className="mt-5">
        <Button
          label={t('injury.resolve')}
          variant="brand"
          fullWidth
          disabled={!form.canSave}
          onPress={() => form.submit()}
        />
      </View>
    </SheetForm>
  );
};
