import { forwardRef, useEffect, useRef, useState } from 'react';
import { Pressable, Text, TextInput, View, type TextInputProps } from 'react-native';

import { SearchIcon } from '@/components/icons';
import { useT } from '@/i18n';
import { announce } from '@/lib/announce';
import { useNumberFormat } from '@/lib/useNumberFormat';
import { useTheme } from '@/theme/theme-context';

import { FieldLabel } from './FieldLabel';
import { keepsKeyboard } from './KeyboardTapAway';
import { CONTROL_FONT_SCALE, HINT_TEXT, withInk } from './typography';

/** An error in the hint's size and the error red: a sentence, read as one. */
const ERROR_TEXT = withInk(HINT_TEXT, 'text-red-400');

/**
 * No `placeholder`: a field's name is its `label` and guidance or an example
 * is its `hint` — both wrap under any font scale and in Spanish, while a
 * placeholder was cut off on a small phone and gone as soon as anything was
 * typed. A field with no visible label passes `accessibilityLabel`.
 */
type Props = Omit<TextInputProps, 'placeholder'> & {
  label?: string;
  error?: string;
  hint?: string;
  rightSlot?: React.ReactNode;
  secureToggle?: boolean;
  /** Read-only informational field: muted, not focusable, no secure toggle. */
  disabled?: boolean;
  /**
   * Makes it a search field: a magnifier inside it and this SHORT text
   * ("Search exercises") as its placeholder and spoken name — the one place
   * the platforms put a placeholder.
   */
  search?: string;
};

/** How long the last typed character of a secure field stays readable. */
const TAIL_REVEAL_MS = 1300;

export const Input = forwardRef<TextInput, Props>(function Input(
  {
    label,
    error,
    hint,
    rightSlot,
    secureToggle,
    secureTextEntry,
    className,
    value,
    onChangeText,
    disabled,
    search,
    ...rest
  },
  ref,
) {
  const t = useT();
  const { field } = useNumberFormat();
  const { muted, textSelection } = useTheme();
  const [hidden, setHidden] = useState(!!secureTextEntry);
  const [focused, setFocused] = useState(false);
  const showToggle = (secureToggle ?? !!secureTextEntry) && !disabled;
  const multiline = !!rest.multiline;

  // A new error is spoken: drawn under the field, it lands out of a screen
  // reader's focus, which stays on the field or the button that saved.
  useEffect(() => {
    if (error) announce(error);
  }, [error]);

  // Secure fields mask in JS (not natively) so the last typed character can
  // stay visible for a beat — typing feedback without exposing the whole value.
  const masked = !!secureTextEntry && hidden;
  const [tailVisible, setTailVisible] = useState(false);
  const tailTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (tailTimer.current) clearTimeout(tailTimer.current);
    },
    [],
  );

  // A decimal field writes the lifter's decimal separator, whichever one its
  // text was seeded or typed with (`parseDecimal` reads either back).
  const shown = rest.keyboardType === 'decimal-pad' && value != null ? field(value) : value;
  const raw = value ?? '';
  const display = masked
    ? tailVisible && raw.length
      ? '•'.repeat(raw.length - 1) + raw.slice(-1)
      : '•'.repeat(raw.length)
    : raw;

  const handleChange = (txt: string) => {
    if (!masked) {
      onChangeText?.(txt);
      return;
    }
    // Reconstruct the real value from the masked display: growth appends the
    // newly typed characters, shrinkage truncates from the end.
    const next = txt.length >= raw.length ? raw + txt.slice(raw.length) : raw.slice(0, txt.length);
    onChangeText?.(next);
    if (txt.length > raw.length) {
      setTailVisible(true);
      if (tailTimer.current) clearTimeout(tailTimer.current);
      tailTimer.current = setTimeout(() => setTailVisible(false), TAIL_REVEAL_MS);
    }
  };

  return (
    <View className="w-full">
      {label ? (
        // The control below speaks this as its own name: read once, not twice.
        <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          <FieldLabel label={label} disabled={disabled} />
        </View>
      ) : null}

      {/* A tap on the box — the field, its clear or show button — keeps the
          keyboard; anywhere else dismisses it (`KeyboardTapAway`). */}
      <View
        {...keepsKeyboard}
        className={[
          // 48 dp, the platforms' field height; a note opens as a box of its own.
          'w-full flex-row rounded-field border px-4',
          multiline ? 'min-h-24 items-start' : 'min-h-12 items-center',
          disabled ? 'border-ink-700 bg-ink-850' : 'bg-ink-900',
          disabled
            ? ''
            : error
              ? 'border-red-500'
              : focused
                ? 'border-brand/60'
                : // ink-500: a field's edge must read (3:1) against the screen; 600 was 1.39.
                  'border-ink-500',
        ].join(' ')}
      >
        {search ? (
          <View className="mr-2.5 self-center">
            <SearchIcon color={muted} size={18} />
          </View>
        ) : null}
        <TextInput
          ref={ref}
          maxFontSizeMultiplier={CONTROL_FONT_SCALE}
          placeholder={search}
          placeholderTextColor={muted}
          returnKeyType={search ? 'search' : undefined}
          {...textSelection}
          // The visible label above is a sibling, not the field's name: name the
          // field itself (a caller's own label still wins through `rest`).
          accessibilityLabel={label ?? search}
          // The hint and the error are drawn under the field, out of its focus.
          accessibilityHint={error ?? hint}
          textAlignVertical={multiline ? 'top' : undefined}
          // Masking happens in JS above; the native flag would hide the tail too.
          secureTextEntry={false}
          autoCorrect={masked ? false : rest.autoCorrect}
          autoCapitalize={masked ? 'none' : rest.autoCapitalize}
          {...rest}
          editable={disabled ? false : rest.editable}
          // Only secure fields go through the JS mask; plain inputs keep their
          // original (possibly uncontrolled) value handling.
          value={secureTextEntry ? display : shown}
          onChangeText={secureTextEntry ? handleChange : onChangeText}
          onFocus={(e) => {
            setFocused(true);
            rest.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            rest.onBlur?.(e);
          }}
          className={[
            'flex-1 text-[16px]',
            multiline ? 'min-h-24 pb-3 pt-3' : 'py-3',
            disabled ? 'text-ink-400' : 'text-ink-50',
            className ?? '',
          ].join(' ')}
        />
        {showToggle ? (
          <Pressable
            hitSlop={8}
            className="min-h-11 justify-center self-center pl-2"
            onPress={() => setHidden((v) => !v)}
            accessibilityRole="button"
            accessibilityLabel={hidden ? t('input.showPassword') : t('input.hidePassword')}
          >
            <Text
              maxFontSizeMultiplier={CONTROL_FONT_SCALE}
              className="font-mono-medium text-xs uppercase tracking-wider text-brand"
            >
              {hidden ? t('input.show') : t('input.hide')}
            </Text>
          </Pressable>
        ) : (
          rightSlot
        )}
      </View>

      {error ? (
        <Text className={`mt-1.5 ${ERROR_TEXT}`}>{error}</Text>
      ) : hint ? (
        <Text className={`mt-1.5 ${HINT_TEXT}`}>{hint}</Text>
      ) : null}
    </View>
  );
});
