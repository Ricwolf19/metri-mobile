import { useState } from 'react';
import { Text, View } from 'react-native';

import { InfoCircleIcon } from '@/components/icons';
import { Button } from '@/components/ui';
import { BODY_TEXT, HINT_TEXT, LABEL_TEXT } from '@/components/ui/typography';
import { LoggedRow } from '@/features/training/components/SetRows';
import { liveEffortNote } from '@/features/training/effort-anomalies';
import { liveNoteCopy } from '@/features/training/effort-anomaly-copy';
import { useT } from '@/i18n';
import { announce } from '@/lib/announce';
import { useNumberFormat } from '@/lib/useNumberFormat';
import { useEquipmentUnits } from '@/lib/useUnits';
import { useTheme } from '@/theme/theme-context';

import { EFFORT_CHECK, sampleKg, sampleRated, sampleSetLog, type SampleSet } from './fixtures';
import type { DemoProps } from './registry';

const DAY_MS = 86_400_000;

const logOf = (n: number, s: SampleSet, unit: 'kg' | 'lb') =>
  sampleSetLog(n, sampleKg(unit, s.kg, s.lb), s.reps, s.rir);

/**
 * The session's effort check (`liveEffortNote`): last time's first set, then
 * today's — more weight for the same reps at the same reps in reserve. Once it
 * is logged, the note the exercise card shows says the effort may have been
 * underestimated. Information, never an alarm: the sky glyph and the words.
 *
 * @public Required lazily by `registry.ts`, which knip cannot follow.
 */
export const EffortCheckDemo = (_: DemoProps) => {
  const t = useT();
  const { style } = useNumberFormat();
  const { info } = useTheme();
  const { units } = useEquipmentUnits();
  const [now] = useState(() => Date.now());
  const [logged, setLogged] = useState(false);

  const before = EFFORT_CHECK.before;
  const today = EFFORT_CHECK.today;
  const note = logged
    ? liveEffortNote(
        { at: now - 4 * DAY_MS, sets: sampleRated([before], units, now - 4 * DAY_MS) },
        sampleRated([today], units, now),
        now,
      )
    : null;
  const copy = note ? liveNoteCopy(note, { t, unit: units, style, mode: 'rir' }) : null;

  return (
    <>
      <Text className={`mb-2 ${LABEL_TEXT}`}>{t('demo.effortCheck.lastTime')}</Text>
      <LoggedRow label="1" logged={logOf(1, before, units)} unit={units} effortMode="rir" />
      <Text className={`mb-2 mt-4 ${LABEL_TEXT}`}>{t('demo.effortCheck.today')}</Text>
      {logged ? (
        <LoggedRow label="1" logged={logOf(1, today, units)} unit={units} effortMode="rir" />
      ) : (
        <>
          <Text className={`mb-3 ${HINT_TEXT}`}>{t('demo.effortCheck.lead')}</Text>
          <Button
            variant="brandSoft"
            label={t('demo.effortCheck.log')}
            onPress={() => {
              setLogged(true);
              announce(t('demo.effortCheck.logged'));
            }}
          />
        </>
      )}
      {copy ? (
        <View className="mt-3 flex-row gap-2" testID="demo-effort-note">
          <View className="pt-1">
            <InfoCircleIcon color={info} size={16} />
          </View>
          <Text className={`min-w-0 flex-1 ${BODY_TEXT}`}>{copy}</Text>
        </View>
      ) : null}
    </>
  );
};
