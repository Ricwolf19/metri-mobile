import { Pressable, Text, View } from 'react-native';

import { MinusIcon, PlusIcon } from '@/components/icons';
import { CONTROL_FONT_SCALE } from '@/components/ui/typography';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { useNumberFormat } from '@/lib/useNumberFormat';
import { useTheme } from '@/theme/theme-context';

import { readStepAction, stepActions, stepSign } from '../step-presets';

type Props = {
  /** What this pair changes, for screen readers, e.g. "Weight (kg)". */
  accessibilityLabel: string;
  /**
   * What it changes, in a word under the preset ("kg", "reps"): the docked bar
   * sits away from the fields it drives, so the pair names its own number.
   */
  legend?: string;
  /** The preset: what a tap on − / + moves the number by. */
  step: number;
  /** The values a hold offers (`step-presets.ts`). */
  steps: readonly number[];
  onBump: (delta: number) => void;
  /** A value kept as the preset — here, from a screen reader's action. */
  onKeep: (step: number) => void;
  /** A hold on − (−1) or + (1): the owner lays the strip of values in the pair's place. */
  onHold: (sign: 1 | -1) => void;
};

/** 44 dp tall at least: the bar sits under a thumb mid-set. */
const BTN =
  'min-h-11 flex-1 items-center justify-center rounded-field border border-ink-700 bg-ink-800';

/**
 * A −/+ pair with its preset written small between the buttons, its legend
 * under it. A tap moves the number by the preset; a hold opens the strip of
 * values (`StepStrip`, laid by the owner): a tap there applies one once, a hold
 * keeps it as the preset. A screen reader cannot hold, so each button carries
 * the same choices as named actions (`stepActions`). The middle is as wide as
 * the widest value on offer, whatever the preset, so the buttons never resize.
 */
export const StepGroup = ({
  accessibilityLabel: label,
  legend,
  step,
  steps,
  onBump,
  onKeep,
  onHold,
}: Props) => {
  const t = useT();
  const { num } = useNumberFormat();
  const { brand, muted } = useTheme();
  const widest = steps
    .map((n) => num(n))
    .reduce((a, b) => (b.length > a.length ? b : a), num(step));

  const button = (sign: 1 | -1) => {
    const mark = stepSign(sign);
    return (
      <Pressable
        onPress={() => onBump(sign * step)}
        onLongPress={() => {
          haptic('tick');
          onHold(sign);
        }}
        accessibilityRole="button"
        accessibilityLabel={`${label} ${mark}${num(step)}`}
        accessibilityActions={stepActions(steps, step, {
          once: (n) => t('training.stepOnce', { delta: `${mark}${num(n)}` }),
          keep: (n) => t('training.stepKeep', { n: num(n) }),
        })}
        onAccessibilityAction={(e) => {
          const action = readStepAction(e.nativeEvent.actionName);
          if (action?.kind === 'once') onBump(sign * action.step);
          else if (action) onKeep(action.step);
        }}
        className={BTN}
      >
        {sign > 0 ? <PlusIcon color={brand} size={15} /> : <MinusIcon color={muted} size={15} />}
      </Pressable>
    );
  };

  return (
    <View className="flex-1 flex-row items-center gap-1">
      {button(-1)}

      {/* Read by the buttons' own names ("Weight (kg) +2.5"), so hidden from screen readers. */}
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        className="min-h-11 items-center justify-center px-0.5"
      >
        {/* The widest value, never seen: it holds the middle's width. */}
        <Text
          maxFontSizeMultiplier={CONTROL_FONT_SCALE}
          className="h-0 text-xs font-sans-bold opacity-0"
        >
          {widest}
        </Text>
        <Text
          maxFontSizeMultiplier={CONTROL_FONT_SCALE}
          className="text-xs font-sans-bold text-brand"
        >
          {num(step)}
        </Text>
        {legend ? (
          <Text
            numberOfLines={1}
            maxFontSizeMultiplier={CONTROL_FONT_SCALE}
            className="font-mono-medium text-xs uppercase leading-4 tracking-wider text-ink-300"
          >
            {legend}
          </Text>
        ) : null}
      </View>

      {button(1)}
    </View>
  );
};
