import { useState } from 'react';
import { Text, View } from 'react-native';

import { SegmentedControl } from '@/components/ui';
import { BODY_TEXT, HINT_TEXT } from '@/components/ui/typography';
import { EffortChip } from '@/features/training/components/EffortChip';
import { EffortSheet } from '@/features/training/components/EffortSheet';
import { RIR_OPEN_END } from '@/features/training/effort-mode';
import { EFFORT_MODE_COPY, effortWords } from '@/features/training/labels';
import type { Effort } from '@/features/training/workout-drafts';
import { useT } from '@/i18n';
import { announce } from '@/lib/announce';

import type { DemoProps } from './registry';

type Mode = 'rir' | 'simple';

/** RPE is 10 minus the reps left; past the scale's open end ("5+") it names no single number. */
const rpeOf = (effort: Effort): number | null =>
  effort.failure ? 10 : effort.rir != null && effort.rir < RIR_OPEN_END ? 10 - effort.rir : null;

/**
 * The session's effort chip and its sheet in either way of logging it: the
 * professional scale (reps in reserve, with the RPE it equals) or the simple
 * bands. A pick reads back in the words the logged set would show.
 *
 * @public Required lazily by `registry.ts`, which knip cannot follow.
 */
export const EffortDemo = (_: DemoProps) => {
  const t = useT();
  const [mode, setMode] = useState<Mode>('rir');
  const [effort, setEffort] = useState<Effort | null>(null);
  const [open, setOpen] = useState(false);

  const words = effort
    ? effortWords({ rir: effort.rir, isFailure: effort.failure }, t, mode)
    : null;
  const rpe = effort && mode === 'rir' ? rpeOf(effort) : null;

  return (
    <>
      <SegmentedControl
        size="sm"
        label={t('demo.effort.modeLabel')}
        value={mode}
        segments={[
          { value: 'rir', label: t(EFFORT_MODE_COPY.rir.label) },
          { value: 'simple', label: t(EFFORT_MODE_COPY.simple.label) },
        ]}
        onChange={(next) => {
          setMode(next);
          setEffort(null);
        }}
      />
      <Text className={`mt-3 ${HINT_TEXT}`}>{t(EFFORT_MODE_COPY[mode].description)}</Text>
      <View className="mt-4 flex-row items-center gap-3">
        <EffortChip effort={effort} wantsEffort effortMode={mode} onPress={() => setOpen(true)} />
        <Text className={`min-w-0 flex-1 ${BODY_TEXT}`}>
          {words
            ? rpe != null
              ? t('demo.effort.pickedRpe', { effort: words, rpe })
              : t('demo.effort.picked', { effort: words })
            : t('demo.effort.tap')}
        </Text>
      </View>
      <EffortSheet
        visible={open}
        mode={mode}
        onClose={() => setOpen(false)}
        onPick={(picked) => {
          setEffort(picked);
          setOpen(false);
          const said = effortWords({ rir: picked.rir, isFailure: picked.failure }, t, mode);
          if (said) announce(t('demo.effort.picked', { effort: said }));
        }}
      />
    </>
  );
};
