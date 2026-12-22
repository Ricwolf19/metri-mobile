import { useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { Controller, useWatch } from 'react-hook-form';
import { View } from 'react-native';

import {
  ControlledInput,
  ControlledSegmentedControl,
  ControlledSelect,
  useSaveForm,
} from '@/components/form';
import { TopBar } from '@/components/TopBar';
import {
  Button,
  DatePicker,
  RangeField,
  Screen,
  ScreenLead,
  useUnsavedGuard,
} from '@/components/ui';
import { INJURY_REGIONS, INJURY_SIDES, type InjuryRegion, type InjurySide } from '@/db/schema';
import { useAuth } from '@/features/auth/auth-context';
import { dateFromKey, localDateKey } from '@/features/training/dates';
import { DateTrigger } from '@/features/training/injuries/components/DateTrigger';
import { createInjury, getInjury, updateInjury } from '@/features/training/injuries/injuries.repo';
import { hasSides, REGION_KEY } from '@/features/training/injuries/regions';
import { useT } from '@/i18n';
import { announce } from '@/lib/announce';
import { useDateFormat } from '@/lib/useDateFormat';
import { useTodayKey } from '@/lib/useTodayKey';

type Draft = {
  region?: string;
  /** '' = not said (a region with no sides always). */
  side: string;
  startedOn: string;
  pain: number;
  triggers: string;
  notes: string;
};

const isRegion = (v: string | undefined): v is InjuryRegion =>
  INJURY_REGIONS.includes(v as InjuryRegion);

const normalize = (d: Draft): Draft => ({
  ...d,
  side: isRegion(d.region) && hasSides(d.region) ? d.side : '',
  triggers: d.triggers.trim(),
  notes: d.notes.trim(),
});

/**
 * Recording a problem (owner's call, 2026-12-10), or editing one (`?id=`):
 * where (a region, and its side where it has two), since when, the pain then
 * (0–10), what sets it off and notes. It never diagnoses; it marks the
 * exercises that load the area. A new one lands on its own page.
 */
const InjuryForm = () => {
  const t = useT();
  const router = useRouter();
  const { user } = useAuth();
  const userId = user?.id ?? '';
  const today = useTodayKey();
  const { dateKey } = useDateFormat();
  const { id } = useLocalSearchParams<{ id?: string }>();
  // Read once: the form's baseline (AGENTS.md, "Forms").
  const [editing] = useState(() => (id ? getInjury(userId, id) : null));
  const [pickingDate, setPickingDate] = useState(false);
  const created = useRef<string | null>(null);

  const form = useSaveForm<Draft>({
    kind: editing ? 'edit' : 'create',
    defaultValues: editing
      ? {
          region: editing.region,
          side: editing.side ?? '',
          startedOn: editing.startedOn,
          pain: editing.pain,
          triggers: editing.triggers ?? '',
          notes: editing.notes ?? '',
        }
      : { region: undefined, side: '', startedOn: today, pain: 3, triggers: '', notes: '' },
    normalize,
    onSave: (draft) => {
      if (!isRegion(draft.region)) return false;
      const input = {
        region: draft.region,
        side: (draft.side || null) as InjurySide | null,
        startedOn: draft.startedOn,
        pain: draft.pain,
        triggers: draft.triggers,
        notes: draft.notes,
      };
      if (editing) {
        updateInjury(userId, editing.id, input);
        announce(t('injury.saved'));
      } else {
        created.current = createInjury(userId, input).id;
        announce(t('injury.recorded'));
      }
    },
  });
  const guard = useUnsavedGuard({ dirty: form.isDirty, onSave: form.saveNow });
  const region = useWatch({ control: form.control, name: 'region' });

  if (!user || (id && !editing)) return null;

  const save = () => {
    if (!form.saveNow()) return;
    guard.leave(() => {
      if (created.current) {
        router.replace({ pathname: '/training/injury/[id]', params: { id: created.current } });
      } else {
        router.back();
      }
    });
  };

  return (
    <Screen
      scroll
      contentClassName="px-5 pb-10"
      header={<TopBar showBack title={editing ? t('injury.editTitle') : t('injury.record')} />}
      footer={
        <Button
          label={editing ? t('editor.save') : t('injury.save')}
          variant="brand"
          fullWidth
          disabled={!form.canSave || !isRegion(region)}
          onPress={save}
        />
      }
    >
      <ScreenLead text={t('injury.formLead')} note={t('injury.formDisclaimer')} />

      {/* Every field names itself (its label), one style for the whole form: a SectionLabel
          heads a section, never a field. */}
      <View className="gap-5">
        <View>
          <ControlledSelect
            control={form.control}
            name="region"
            label={t('injury.whereLabel')}
            items={INJURY_REGIONS.map((r) => ({ value: r, label: t(REGION_KEY[r]) }))}
          />
          {isRegion(region) && hasSides(region) ? (
            <View className="mt-4">
              <ControlledSegmentedControl
                control={form.control}
                name="side"
                label={t('injury.sideLabel')}
                segments={INJURY_SIDES.map((s) => ({
                  value: s,
                  label: t(`injury.sideOpt.${s}`),
                }))}
              />
            </View>
          ) : null}
        </View>

        <Controller
          control={form.control}
          name="startedOn"
          render={({ field }) => (
            <View>
              <DateTrigger
                label={t('injury.startedLabel')}
                value={dateKey(field.value)}
                expanded={pickingDate}
                onPress={() => setPickingDate((v) => !v)}
              />
              {pickingDate ? (
                <View className="mt-3">
                  <DatePicker
                    value={dateFromKey(field.value)}
                    // No problem starts tomorrow: the wheel clamps to today.
                    onChange={(next) => {
                      const key = localDateKey(next);
                      field.onChange(key > today ? today : key);
                    }}
                    yearsBack={10}
                  />
                </View>
              ) : null}
            </View>
          )}
        />

        <Controller
          control={form.control}
          name="pain"
          render={({ field }) => (
            <RangeField
              label={t('injury.painLabel')}
              hint={t('injury.painHint')}
              value={field.value}
              onChange={field.onChange}
              min={0}
              max={10}
              step={1}
            />
          )}
        />

        <ControlledInput
          control={form.control}
          name="triggers"
          label={t('injury.triggersLabel')}
          hint={t('injury.triggersHint')}
          maxLength={200}
          multiline
        />

        <ControlledInput
          control={form.control}
          name="notes"
          label={t('injury.notesLabel')}
          hint={t('injury.notesHint')}
          maxLength={1000}
          multiline
        />
      </View>
    </Screen>
  );
};

export default InjuryForm;
