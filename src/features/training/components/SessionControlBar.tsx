import { useState, type RefObject } from 'react';
import { View } from 'react-native';

import type { EffortMode } from '@/db/schema';
import { keepsKeyboard } from '@/components/ui';
import { useT } from '@/i18n';
import { settings, type Units } from '@/lib/storage';
import { useNumberFormat } from '@/lib/useNumberFormat';

import { REPS_STEPS, WEIGHT_STEPS } from '../step-presets';
import type { Effort } from '../workout-drafts';
import { EffortChip } from './EffortChip';
import { StepGroup } from './StepGroup';
import { StepStrip } from './StepStrip';
import { useStepPreset } from './useStepPreset';

/**
 * What the bar knows of the row it drives, published by the card in view
 * (`ExerciseCard`'s `onFocusRow`): the live row, or the set under correction.
 */
export type FocusedRow = {
  /** The exercise in view (its snapshot slot): set 1 of the next one is another row. */
  slotId: string;
  /** The set's ordinal on the exercise, 1-based, as its row header reads it. */
  setNumber: number;
  /** A logged set reopened for a correction, not the live row. */
  editing: boolean;
  effort: Effort | null;
  /** The row's prescription measures effort: the empty chip is tinted to say so. */
  wantsEffort: boolean;
};

/** What the bar does to that row: the card's own handlers (`useImperativeHandle`). */
export type RowControls = {
  bump: (field: 'weight' | 'reps', delta: number) => void;
  pickEffort: () => void;
};

type Props = {
  row: FocusedRow;
  /** Filled by the card in view; read only when a button is pressed. */
  controlsRef: RefObject<RowControls | null>;
  unit: Units;
  effortMode: EffortMode;
};

type Field = 'weight' | 'reps';
/** The strip a hold opened: which pair, which way, and on which row. */
type OpenStrip = { field: Field; sign: 1 | -1; row: string };

/**
 * The session's ± weight, ± reps and effort pick, docked at the bottom of the
 * workout screen (owner's call, 2026-12-01): always in reach, and one bar for
 * whichever row has focus, the live one or a correction. ONE row at the 44 dp
 * floor and nothing over it: the row in the card names its own set, so the
 * caption that repeated it went (owner's call, 2026-12-01). A hold on a ± lays
 * the strip of values over the whole row, at its height (`StepStrip`), and the
 * presets are device settings, remembered across sets and sessions.
 */
export const SessionControlBar = ({ row, controlsRef, unit, effortMode }: Props) => {
  const t = useT();
  const { num } = useNumberFormat();
  const weight = useStepPreset(
    () => settings.getWeightStep(),
    (n) => settings.setWeightStep(n),
    num,
  );
  const reps = useStepPreset(
    () => settings.getRepsStep(),
    (n) => settings.setRepsStep(n),
    num,
  );
  // A strip belongs to the row it was opened on: focus moving to another set
  // (logged, paged to another exercise, a correction opened or closed) folds it
  // away, read in render. The slot is part of it: paging lands on set 1 of the
  // next exercise as often as not, which the set number alone took for the same row.
  const rowKey = `${row.slotId}:${row.editing ? 'edit' : 'live'}:${row.setNumber}`;
  const [strip, setStrip] = useState<OpenStrip | null>(null);
  const open = strip?.row === rowKey ? strip : null;

  const pairs = {
    weight: {
      label: `${t('training.weight')} (${unit})`,
      legend: unit,
      steps: WEIGHT_STEPS,
      preset: weight,
    },
    reps: {
      label: t('training.reps'),
      legend: t('training.repsShort'),
      steps: REPS_STEPS,
      preset: reps,
    },
  };
  const bump = (field: Field, delta: number) => controlsRef.current?.bump(field, delta);
  const group = (field: Field) => {
    const pair = pairs[field];
    return (
      <StepGroup
        accessibilityLabel={pair.label}
        legend={pair.legend}
        steps={pair.steps}
        step={pair.preset.preset}
        onBump={(delta) => bump(field, delta)}
        onKeep={pair.preset.keep}
        onHold={(sign) => setStrip({ field, sign, row: rowKey })}
      />
    );
  };

  // The ± step the very field being typed in: a tap here keeps its keyboard
  // (`KeyboardTapAway`). The effort chip opens a sheet, which waits for the
  // keyboard to hide before it rises (`usePresentAfterKeyboard`).
  return (
    <View {...keepsKeyboard} className="px-4 py-1.5">
      {open ? (
        <StepStrip
          steps={pairs[open.field].steps}
          preset={pairs[open.field].preset.preset}
          sign={open.sign}
          stepText={num}
          accessibilityLabel={pairs[open.field].label}
          legend={pairs[open.field].legend}
          onApply={(delta) => bump(open.field, delta)}
          onKeep={pairs[open.field].preset.keep}
          onClose={() => setStrip(null)}
        />
      ) : (
        <View className="flex-row items-center gap-2">
          {/* Under the row's fields, in their order: the weight, then the reps. */}
          {group('weight')}
          <View className="w-px self-stretch bg-ink-800" />
          {group('reps')}
          <View className="w-px self-stretch bg-ink-800" />
          <EffortChip
            effort={row.effort}
            wantsEffort={row.wantsEffort}
            effortMode={effortMode}
            onPress={() => controlsRef.current?.pickEffort()}
          />
        </View>
      )}
    </View>
  );
};
