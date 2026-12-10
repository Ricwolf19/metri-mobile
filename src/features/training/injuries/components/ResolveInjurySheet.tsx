import { useState } from 'react';
import { Controller } from 'react-hook-form';
import { Pressable, Text, View } from 'react-native';

import { ControlledInput, useOpenKey, useSaveForm } from '@/components/form';
import { Button, DatePicker, Sheet, SheetForm } from '@/components/ui';
import { CARD_TITLE, LABEL_TEXT } from '@/components/ui/typography';
import { useT } from '@/i18n';
import { announce } from '@/lib/announce';
import { useDateFormat } from '@/lib/useDateFormat';
import { useTodayKey } from '@/lib/useTodayKey';

import { dateFromKey, localDateKey } from '../../dates';
import { resolveInjury } from '../injuries.repo';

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
      <Text className={`mb-1 ${LABEL_TEXT}`}>{t('injury.resolvedOnLabel')}</Text>
      <Controller
        control={form.control}
        name="resolvedOn"
        render={({ field }) => (
          <>
            <Pressable
              onPress={() => setPicking((v) => !v)}
              accessibilityRole="button"
              accessibilityLabel={`${t('injury.resolvedOnLabel')}: ${dateKey(field.value)}`}
              className="min-h-11 flex-row items-center gap-3"
            >
              <Text className={`min-w-0 flex-1 ${CARD_TITLE}`}>{dateKey(field.value)}</Text>
              <Text className="shrink-0 text-sm text-brand">
                {picking ? t('common.done') : t('injury.changeDate')}
              </Text>
            </Pressable>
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
