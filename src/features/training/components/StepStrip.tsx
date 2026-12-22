import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { XIcon } from '@/components/icons';
import { ScrollRow } from '@/components/ui';
import { CONTROL_FONT_SCALE } from '@/components/ui/typography';
import { useT } from '@/i18n';
import { useTheme } from '@/theme/theme-context';

import { stepSign } from '../step-presets';

type Props = {
  /** The values on offer, smallest first (`step-presets.ts`). */
  steps: readonly number[];
  /** The button's preset: tinted and dotted, and the strip opens centred on it. */
  preset: number;
  /** The button the hold opened it from: every value moves that way. */
  sign: 1 | -1;
  /** A value as the button writes it, unsigned ("2.5", "45 s"). */
  stepText: (step: number) => string;
  /** What the values move, for screen readers ("Weight (kg)", "Rest"). */
  accessibilityLabel: string;
  /** A word under the close glyph naming what moves ("kg", "reps"). */
  legend?: string;
  /** A tap on a value: that much, ONCE, in the strip's direction (signed). */
  onApply: (delta: number) => void;
  /** A hold on a value: it becomes the button's preset. */
  onKeep: (step: number) => void;
  onClose: () => void;
};

/**
 * The values a hold on a − / + opens (owner's call, 2026-12-01), laid in the
 * place of the controls it came from, at their height, so nothing around it
 * moves: a close at the start, then one scrolling line of values written with
 * the button's sign. A TAP applies a value once and leaves the preset alone; a
 * HOLD keeps it as the preset. Either closes the strip. The preset is tinted
 * AND dotted (state is never colour alone), every cell is 44 dp, and a screen
 * reader reaches the hold as a named action — though it rarely gets here: the
 * ± buttons carry the same choices as actions of their own (`stepActions`).
 */
export const StepStrip = ({
  steps,
  preset,
  sign,
  stepText,
  accessibilityLabel: label,
  legend,
  onApply,
  onKeep,
  onClose,
}: Props) => {
  const t = useT();
  const { muted } = useTheme();
  /** Content x of the preset's middle: the strip opens on it. */
  const [presetX, setPresetX] = useState<number>();
  const mark = stepSign(sign);
  const keep = (step: number) => {
    if (step !== preset) onKeep(step);
    onClose();
  };

  return (
    <View className="min-h-11 flex-row items-center gap-1.5">
      <Pressable
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel={t('training.stepsClose')}
        className="min-h-11 w-11 shrink-0 items-center justify-center rounded-field bg-ink-800"
      >
        <XIcon color={muted} size={15} />
        {legend ? (
          <Text
            numberOfLines={1}
            maxFontSizeMultiplier={CONTROL_FONT_SCALE}
            className="font-mono-medium text-xs uppercase leading-4 tracking-wider text-ink-400"
          >
            {legend}
          </Text>
        ) : null}
      </Pressable>
      {/* Shares its line with the close, so it never bleeds; the dock paints ink-900, the fade's default. */}
      <View className="min-w-0 flex-1">
        <ScrollRow className="items-center gap-1.5" centerX={presetX}>
          {steps.map((n) => {
            const kept = n === preset;
            const text = `${mark}${stepText(n)}`;
            return (
              <Pressable
                key={n}
                onPress={() => {
                  onApply(sign * n);
                  onClose();
                }}
                onLongPress={() => keep(n)}
                onLayout={
                  kept
                    ? (e) => setPresetX(e.nativeEvent.layout.x + e.nativeEvent.layout.width / 2)
                    : undefined
                }
                accessibilityRole="button"
                accessibilityLabel={`${label} ${text}`}
                accessibilityHint={kept ? undefined : t('training.stepKeepHint')}
                accessibilityState={{ selected: kept }}
                accessibilityActions={
                  kept
                    ? undefined
                    : [{ name: 'longpress', label: t('training.stepKeep', { n: stepText(n) }) }]
                }
                onAccessibilityAction={(e) => {
                  if (e.nativeEvent.actionName === 'longpress') keep(n);
                }}
                className={[
                  'min-h-11 min-w-11 shrink-0 items-center justify-center rounded-field border px-2',
                  kept ? 'border-brand/50 bg-brand/15' : 'border-ink-700 bg-ink-800',
                ].join(' ')}
              >
                <Text
                  maxFontSizeMultiplier={CONTROL_FONT_SCALE}
                  className={[
                    'text-sm font-sans-semibold tabular-nums',
                    kept ? 'text-brand' : 'text-ink-200',
                  ].join(' ')}
                >
                  {text}
                </Text>
                {/* Every cell keeps the dot's room, so the preset's own never shifts its text. */}
                <View
                  testID={kept ? 'step-preset-dot' : undefined}
                  className={['mt-0.5 h-1 w-1 rounded-full', kept ? 'bg-brand' : ''].join(' ')}
                />
              </Pressable>
            );
          })}
        </ScrollRow>
      </View>
    </View>
  );
};
