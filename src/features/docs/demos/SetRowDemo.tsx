import { useState } from 'react';
import { Text, View } from 'react-native';

import { Button, Sheet } from '@/components/ui';
import { BODY_TEXT, HINT_TEXT } from '@/components/ui/typography';
import type { SetLog } from '@/db/schema';
import { ActiveSetRow } from '@/features/training/components/ActiveSetRow';
import { LoggedRow, PendingRow } from '@/features/training/components/SetRows';
import { groupIntensity, targetLine } from '@/features/training/labels';
import { unitToKg } from '@/features/training/load';
import { loadSummary } from '@/features/training/load-summary';
import { weightDraft } from '@/features/training/set-prefill';
import type { RowDraft } from '@/features/training/workout-drafts';
import { useT } from '@/i18n';
import { announce } from '@/lib/announce';
import { parseDecimal } from '@/lib/numbers';
import { useNumberFormat } from '@/lib/useNumberFormat';
import { useEquipmentUnits } from '@/lib/useUnits';

import { DEMO_GROUP, DEMO_SIDE_PLATES, demoBar, sampleSetLog } from './fixtures';
import { PlateLoader, plateLoad, plateTotal, type PlateValue } from './PlateLoader';
import type { DemoProps } from './registry';

/**
 * The session's set rows on local state: three planned sets, the live one with
 * the reps on the left and the load on the right (its weight field opens the
 * plates, as the session's load sheet does), its check logging the set, the
 * sets logged above it and the ones still to come below.
 *
 * @public Required lazily by `registry.ts`, which knip cannot follow.
 */
export const SetRowDemo = (_: DemoProps) => {
  const t = useT();
  const { style } = useNumberFormat();
  const { units } = useEquipmentUnits();
  const [plates, setPlates] = useState<PlateValue>(() => ({
    barId: demoBar(units).id,
    plates: DEMO_SIDE_PLATES[units],
  }));
  const startDraft = (value: PlateValue): RowDraft => ({
    weight: weightDraft(unitToKg(plateTotal(value, units), units), units),
    reps: '',
    effort: null,
    load: plateLoad(value, units),
  });
  const [draft, setDraft] = useState<RowDraft>(() => startDraft(plates));
  const [logged, setLogged] = useState<SetLog[]>([]);
  const [loading, setLoading] = useState(false);
  const [missing, setMissing] = useState(false);

  const legend = targetLine(
    {
      reps: DEMO_GROUP.reps,
      repsMax: DEMO_GROUP.repsMax,
      intensity: groupIntensity(DEMO_GROUP, t),
      groupName: null,
    },
    t,
  );
  const summary = loadSummary({
    mode: { mode: 'perSide', baseKg: demoBar(units).kg, sides: 2 },
    equipment: 'barbell',
    setting: null,
    draft,
    hands: 2,
    unilateral: false,
    unit: units,
    style,
    t,
  });

  const confirm = () => {
    const reps = parseDecimal(draft.reps);
    const weight = parseDecimal(draft.weight);
    if (reps == null || reps <= 0 || weight == null) {
      setMissing(true);
      announce(t('demo.setRow.needReps'));
      return;
    }
    const n = logged.length + 1;
    setLogged([...logged, sampleSetLog(n, unitToKg(weight, units), Math.round(reps), null)]);
    setDraft({ ...draft, reps: '' });
    setMissing(false);
    announce(t('demo.setRow.logged', { n }));
  };

  return (
    <>
      <Text className={`mb-3 ${HINT_TEXT}`}>{t('demo.setRow.lead')}</Text>
      <View className="gap-2">
        {Array.from({ length: DEMO_GROUP.sets }, (_, i) => {
          const set = logged[i];
          if (set)
            return (
              <LoggedRow
                key={set.id}
                label={String(i + 1)}
                logged={set}
                unit={units}
                effortMode="rir"
              />
            );
          if (i > logged.length)
            return <PendingRow key={i} label={String(i + 1)} legend={legend} />;
          return (
            <ActiveSetRow
              key={i}
              label={t('training.setN', { n: i + 1 })}
              legend={legend}
              draft={draft}
              unit={units}
              onChange={(patch) => {
                setDraft({ ...draft, ...patch });
                if (patch.reps) setMissing(false);
              }}
              onConfirm={confirm}
              onOpenLoad={() => setLoading(true)}
              summary={summary}
            />
          );
        })}
      </View>
      {missing ? <Text className={`mt-2 ${BODY_TEXT}`}>{t('demo.setRow.needReps')}</Text> : null}
      {logged.length >= DEMO_GROUP.sets ? (
        <Text className={`mt-3 ${BODY_TEXT}`}>{t('demo.setRow.done')}</Text>
      ) : null}

      <Sheet visible={loading} onClose={() => setLoading(false)} title={t('demo.setRow.loadTitle')}>
        <PlateLoader unit={units} value={plates} onChange={setPlates} />
        <View className="mt-5 pb-4">
          <Button
            variant="brand"
            label={t('training.applyWeight')}
            onPress={() => {
              setDraft({ ...startDraft(plates), reps: draft.reps });
              setLoading(false);
            }}
          />
        </View>
      </Sheet>
    </>
  );
};
