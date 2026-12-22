import { useState } from 'react';
import { TextInput, View, type KeyboardTypeOptions } from 'react-native';

import { UnitSuffix, keepsKeyboard } from '@/components/ui';
import { CONTROL_FONT_SCALE } from '@/components/ui/typography';
import { useNumberFormat } from '@/lib/useNumberFormat';
import { useTheme } from '@/theme/theme-context';

type Props = {
  value: string;
  onChangeText: (text: string) => void;
  unitLabel: string;
  keyboardType: KeyboardTypeOptions;
  maxLength: number;
  accessibilityLabel: string;
  /** Shown but not editable (another set of the exercise is being corrected). */
  disabled?: boolean;
  /** A tap selects what the field holds, so typing replaces it (the rest's custom time). */
  selectTextOnFocus?: boolean;
};

/**
 * A set row's typed number (the reps): the value on the left, its unit in a
 * fixed box on the right. The weight beside it is no keyboard but draws the
 * same frame (`LoadPickerField`), so the two share one size and read the same.
 * The number gets the whole field (a per-side prefix in front of it clipped
 * "132.5" on a phone). No placeholder: the row's header already names the
 * target ("SET 1 | 12 REPS @ RIR 2"), and a grey "0" or "12" read as a value
 * already entered.
 */
export const SetInput = ({
  value,
  onChangeText,
  unitLabel,
  keyboardType,
  maxLength,
  accessibilityLabel,
  disabled = false,
  selectTextOnFocus,
}: Props) => {
  const { textSelection } = useTheme();
  const { field } = useNumberFormat();
  const [focused, setFocused] = useState(false);
  return (
    <View
      // A tap on the field keeps its keyboard (`KeyboardTapAway`).
      {...keepsKeyboard}
      className={[
        'min-h-12 flex-row items-stretch overflow-hidden rounded-field border bg-ink-900',
        focused ? 'border-brand/60' : 'border-ink-500',
      ].join(' ')}
    >
      <TextInput
        // The lifter's decimal separator, whichever one the draft holds.
        value={keyboardType === 'decimal-pad' ? field(value) : value}
        onChangeText={onChangeText}
        keyboardType={keyboardType}
        maxLength={maxLength}
        editable={!disabled}
        selectTextOnFocus={selectTextOnFocus}
        {...textSelection}
        accessibilityLabel={accessibilityLabel}
        accessibilityState={{ disabled }}
        maxFontSizeMultiplier={CONTROL_FONT_SCALE}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        className="min-w-0 flex-1 px-2.5 py-2 text-base tabular-nums text-ink-50"
      />
      <View className="items-center justify-center border-l border-ink-700 bg-ink-850 px-2">
        <UnitSuffix label={unitLabel} />
      </View>
    </View>
  );
};
