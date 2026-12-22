import { useState } from 'react';
import { Text, View } from 'react-native';

import { SegmentedControl } from '@/components/ui';
import { BODY_TEXT, HINT_TEXT, LABEL_TEXT } from '@/components/ui/typography';
import { SetSuggestionLine } from '@/features/training/components/SetSuggestionLine';
import { groupIntensity, targetLine } from '@/features/training/labels';
import { weightText } from '@/features/training/set-prefill';
import { rowPlanOf, suggestSet } from '@/features/training/set-suggestion';
import { useT } from '@/i18n';
import { parseDecimal } from '@/lib/numbers';
import { useNumberFormat } from '@/lib/useNumberFormat';
import { useEquipmentUnits } from '@/lib/useUnits';

import {
  DEMO_GROUP,
  DEMO_REST_SECONDS,
  demoLadder,
  LAST_SESSIONS,
  sampleKg,
  sampleSession,
  type LastSession,
} from './fixtures';
import type { DemoProps } from './registry';

const WHY = {
  up: 'demo.suggestion.whyUp',
  hold: 'demo.suggestion.whyHold',
  down: 'demo.suggestion.whyDown',
} as const;

/**
 * The live row's suggestion (`suggestSet`, the session's own) for the first
 * set of 3 × 8–10 at 1–2 reps in reserve, after three versions of last
 * session: over the range, in it, under it. Use fills what it suggests.
 *
 * @public Required lazily by `registry.ts`, which knip cannot follow.
 */
export const SuggestionDemo = (_: DemoProps) => {
  const t = useT();
  const { style } = useNumberFormat();
  const { units } = useEquipmentUnits();
  const [now] = useState(() => Date.now());
  const [last, setLast] = useState<LastSession>('up');
  const [filled, setFilled] = useState<{ weight: string; reps: string } | null>(null);

  const row = rowPlanOf(DEMO_GROUP);
  const sets = LAST_SESSIONS[last];
  const session = sampleSession('demo-last', 4, sets, units, now);
  const suggestion = suggestSet({
    row,
    anchorRow: null,
    anchorNumber: null,
    today: [],
    history: { sessions: [session], lastEver: { at: session.finishedAt, set: session.sets[0] } },
    priorToday: 0,
    plannedRestSeconds: DEMO_REST_SECONDS,
    loadless: false,
    sameWeightCue: false,
    machineKind: null,
    loads: demoLadder(units),
    now,
  });
  const lastText = `${weightText(sampleKg(units, sets[0].kg, sets[0].lb), units, style)} ${units} × ${sets
    .map((s) => s.reps)
    .join('/')}`;

  return (
    <>
      <SegmentedControl
        size="sm"
        label={t('demo.suggestion.lastLabel')}
        value={last}
        segments={[
          { value: 'up', label: t('demo.suggestion.up') },
          { value: 'hold', label: t('demo.suggestion.hold') },
          { value: 'down', label: t('demo.suggestion.down') },
        ]}
        onChange={(next) => {
          setLast(next);
          setFilled(null);
        }}
      />
      <Text className={`mt-3 ${BODY_TEXT}`}>{t('demo.suggestion.last', { sets: lastText })}</Text>
      <Text className={`mt-1 ${HINT_TEXT}`}>
        {targetLine(
          {
            reps: DEMO_GROUP.reps,
            repsMax: DEMO_GROUP.repsMax,
            intensity: groupIntensity(DEMO_GROUP, t),
            groupName: null,
          },
          t,
        )}
      </Text>
      <View className="mt-4 rounded-field border border-brand/40 bg-ink-850 px-3 pt-2.5">
        <Text className={`mb-1 ${LABEL_TEXT}`}>{t('training.setN', { n: 1 })}</Text>
        <SetSuggestionLine
          suggestion={suggestion}
          row={row}
          mode="rir"
          unit={units}
          onFill={setFilled}
        />
      </View>
      <Text className={`mt-3 ${BODY_TEXT}`}>
        {filled
          ? t('demo.suggestion.filled', {
              weight: parseDecimal(filled.weight) ?? 0,
              unit: units,
              reps: Number(filled.reps),
            })
          : t(WHY[last])}
      </Text>
    </>
  );
};
