import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { ChevronDownIcon } from '@/components/icons';
import { useTheme } from '@/theme/theme-context';

import { FieldLabel } from './FieldLabel';
import { OptionSheet } from './OptionSheet';
import { CONTROL_FONT_SCALE, HINT_TEXT } from './typography';

export type SelectItem<T extends string> = { value: T; label: string };

type Props<T extends string> = {
  label?: string;
  items: readonly SelectItem<T>[];
  value: T | undefined;
  onChange: (value: T) => void;
  /** Guidance under the field ("Optional. …"); it wraps, never clips. */
  hint?: string;
  /** The field's spoken name when a section label above names it instead of `label`. */
  accessibilityLabel?: string;
  /** Shown but inert (a calculator input the chosen formula ignores). */
  disabled?: boolean;
};

/**
 * Themed dropdown for fields with more options than fit a SegmentedControl
 * (e.g. activity level, MET activity). Trigger mirrors the Input surface and
 * clamps the value to one line; the option list is an `OptionSheet`. Nothing
 * chosen yet is an empty box — no placeholder, like `Input`: its name is the
 * `label` (or `accessibilityLabel`) and any guidance its `hint`.
 */
export const Select = <T extends string>({
  label,
  items,
  value,
  onChange,
  hint,
  accessibilityLabel,
  disabled = false,
}: Props<T>) => {
  const [open, setOpen] = useState(false);
  const { muted } = useTheme();
  const selected = items.find((i) => i.value === value);
  const name = accessibilityLabel ?? label;

  return (
    <View className="w-full">
      {label ? (
        // The control below speaks this as its own name: read once, not twice.
        <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          <FieldLabel label={label} disabled={disabled} />
        </View>
      ) : null}

      <Pressable
        onPress={() => setOpen(true)}
        disabled={disabled}
        accessibilityRole="button"
        // Named, it says the choice too; unnamed, its text (the choice) is its name.
        accessibilityLabel={name ? (selected ? `${name}: ${selected.label}` : name) : undefined}
        accessibilityState={{ expanded: open, disabled }}
        className={[
          // 48 dp, as tall as an `Input` beside it.
          'min-h-12 w-full flex-row items-center rounded-field border px-4 py-2.5',
          disabled ? 'border-ink-700 bg-ink-850' : 'border-ink-500 bg-ink-900',
        ].join(' ')}
      >
        <Text
          numberOfLines={1}
          maxFontSizeMultiplier={CONTROL_FONT_SCALE}
          className={[
            'min-w-0 flex-1 text-[16px]',
            selected && !disabled ? 'text-ink-50' : 'text-ink-400',
          ].join(' ')}
        >
          {selected?.label ?? ''}
        </Text>
        <View className="ml-2 shrink-0">
          <ChevronDownIcon color={muted} size={18} />
        </View>
      </Pressable>

      {hint ? <Text className={`mt-1.5 ${HINT_TEXT}`}>{hint}</Text> : null}

      <OptionSheet
        visible={open}
        onClose={() => setOpen(false)}
        label={label}
        items={items}
        value={value}
        onChange={onChange}
      />
    </View>
  );
};
