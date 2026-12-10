import { useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { useOpenKey } from '@/components/form';
import { MinusIcon, PlusIcon } from '@/components/icons';
import { Button, Sheet, SheetForm } from '@/components/ui';
import { CONTROL_FONT_SCALE, HINT_TEXT, LABEL_TEXT, LEAD_TEXT } from '@/components/ui/typography';
import { useT } from '@/i18n';
import { mmss } from '@/lib/duration';
import { haptic } from '@/lib/haptics';
import { useTheme } from '@/theme/theme-context';

import {
  CUSTOM_REST_MIN,
  CUSTOM_REST_STEP,
  REST_PRESETS,
  REST_SHIFTS,
  customRestFields,
  customRestSeconds,
  customRestSeed,
  shiftText,
  stepCustomRest,
} from '../rest-adjust';
import { MAX_REST_SECONDS } from '../rest-state';
import { SetInput } from './SetInput';

type Body = {
  /** What the countdown reads, in whole seconds (0 once the rest is over). */
  shown: number;
  over: boolean;
  /** How long the lifter has been over ("0:12"), said while the rest is over. */
  overrun: string;
  /** Move the rest by that many seconds (negative shortens it). The sheet closes first. */
  onShift: (seconds: number) => void;
  /** Make the countdown read that many seconds. The sheet closes first. */
  onSet: (seconds: number) => void;
};

type Props = Body & { visible: boolean; onClose: () => void };

/**
 * Every change to the rest in one place (owner's call, 2026-12-10), opened by
 * the rest timer's one ±: quick shifts, "Set rest to" presets and a custom time
 * typed or stepped. One tap applies a shift or a preset and the sheet goes, so
 * the docked clock shows the new time at once; the custom time takes its
 * button. A choice is taken once per opening: the sheet stays pressable
 * through its fall, and a second tap would move the rest twice.
 */
export const RestAdjustSheet = ({ visible, onClose, ...body }: Props) => {
  const t = useT();
  // A fresh custom time, seeded from the countdown, on every opening.
  const openKey = useOpenKey(visible);
  return (
    <Sheet visible={visible} onClose={onClose} title={t('training.restAdjust')}>
      <RestAdjustBody key={openKey} {...body} />
    </Sheet>
  );
};

/** One choice of a row: five share it, each at the 44 dp floor, its text shrinking before it clips. */
const Choice = ({
  label,
  accessibilityLabel,
  onPress,
  tone,
  disabled = false,
}: {
  label: string;
  accessibilityLabel: string;
  onPress: () => void;
  tone: 'brand' | 'plain';
  disabled?: boolean;
}) => (
  <Pressable
    onPress={onPress}
    disabled={disabled}
    accessibilityRole="button"
    accessibilityLabel={accessibilityLabel}
    accessibilityState={{ disabled }}
    className={[
      'min-h-11 min-w-0 flex-1 items-center justify-center rounded-field border px-1',
      tone === 'brand'
        ? 'border-brand/30 bg-brand/10 active:bg-brand/20'
        : 'border-ink-700 bg-ink-800 active:bg-ink-700',
      disabled ? 'opacity-40' : '',
    ].join(' ')}
  >
    <Text
      numberOfLines={1}
      adjustsFontSizeToFit
      minimumFontScale={0.7}
      maxFontSizeMultiplier={CONTROL_FONT_SCALE}
      className={[
        'text-sm font-sans-semibold tabular-nums',
        tone === 'brand' ? 'text-brand' : 'text-ink-50',
      ].join(' ')}
    >
      {label}
    </Text>
  </Pressable>
);

const RestAdjustBody = ({ shown, over, overrun, onShift, onSet }: Body) => {
  const t = useT();
  const { brand } = useTheme();
  const taken = useRef(false);
  const once = (run: () => void) => () => {
    if (taken.current) return;
    taken.current = true;
    run();
  };

  // The custom time: two fields (minutes, seconds) as typed, read on every render.
  const [seed] = useState(() => customRestSeed(shown));
  const [fields, setFields] = useState(() => customRestFields(seed));
  const custom = customRestSeconds(fields.minutes, fields.seconds);
  const step = (sign: 1 | -1) => {
    haptic('tap');
    setFields(customRestFields(stepCustomRest(custom ?? seed, sign)));
  };
  const digits = (text: string) => text.replace(/\D/g, '');
  const atMin = custom != null && custom <= CUSTOM_REST_MIN;
  const atMax = custom != null && custom >= MAX_REST_SECONDS;

  const stepButton = (sign: 1 | -1) => {
    const disabled = sign < 0 ? atMin : atMax;
    const Icon = sign < 0 ? MinusIcon : PlusIcon;
    return (
      <Pressable
        onPress={() => step(sign)}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={t('training.restCustomShift', {
          delta: shiftText(sign * CUSTOM_REST_STEP, t),
        })}
        accessibilityValue={custom != null ? { text: mmss(custom) } : undefined}
        accessibilityState={{ disabled }}
        className={[
          'h-11 w-11 items-center justify-center rounded-field border border-ink-700 bg-ink-800',
          disabled ? 'opacity-40' : '',
        ].join(' ')}
      >
        <Icon color={brand} size={18} />
      </Pressable>
    );
  };

  return (
    <SheetForm>
      {/* Where the rest stands, as the dock's clock reads it. */}
      <Text className={LEAD_TEXT}>
        {over
          ? `${t('training.restOver')} · ${t('training.restOvertime', { time: overrun })}`
          : t('training.restLeft', { time: mmss(shown) })}
      </Text>

      <Text maxFontSizeMultiplier={CONTROL_FONT_SCALE} className={`mt-5 ${LABEL_TEXT}`}>
        {t('training.restShiftGroup')}
      </Text>
      <View className="mt-2 flex-row gap-1.5">
        {REST_SHIFTS.map((seconds) => {
          const text = shiftText(seconds, t);
          return (
            <Choice
              key={seconds}
              label={text}
              accessibilityLabel={t('training.restShiftBy', { delta: text })}
              tone={seconds > 0 ? 'brand' : 'plain'}
              // Over, a "−" could only end the rest, which Ready already says.
              disabled={over && seconds < 0}
              onPress={once(() => onShift(seconds))}
            />
          );
        })}
      </View>

      <Text maxFontSizeMultiplier={CONTROL_FONT_SCALE} className={`mt-5 ${LABEL_TEXT}`}>
        {t('training.restSetGroup')}
      </Text>
      <View className="mt-2 flex-row gap-1.5">
        {REST_PRESETS.map((seconds) => (
          <Choice
            key={seconds}
            label={mmss(seconds)}
            accessibilityLabel={t('training.restSetToTime', { time: mmss(seconds) })}
            tone="plain"
            onPress={once(() => onSet(seconds))}
          />
        ))}
      </View>

      <Text maxFontSizeMultiplier={CONTROL_FONT_SCALE} className={`mt-5 ${LABEL_TEXT}`}>
        {t('training.restCustomGroup')}
      </Text>
      <View className="mt-2 flex-row items-center gap-2">
        {stepButton(-1)}
        <View className="min-w-0 flex-1">
          <SetInput
            value={fields.minutes}
            onChangeText={(text) => setFields((f) => ({ ...f, minutes: digits(text) }))}
            unitLabel={t('training.restUnitMin')}
            keyboardType="number-pad"
            maxLength={1}
            accessibilityLabel={t('picker.minutes')}
            selectTextOnFocus
          />
        </View>
        <View className="min-w-0 flex-1">
          <SetInput
            value={fields.seconds}
            onChangeText={(text) => setFields((f) => ({ ...f, seconds: digits(text) }))}
            unitLabel={t('training.restUnitSec')}
            keyboardType="number-pad"
            maxLength={3}
            accessibilityLabel={t('picker.seconds')}
            selectTextOnFocus
          />
        </View>
        {stepButton(1)}
      </View>
      <Text className={`mt-2 ${HINT_TEXT}`}>
        {t('training.restCustomHint', {
          min: mmss(CUSTOM_REST_MIN),
          max: mmss(MAX_REST_SECONDS),
        })}
      </Text>
      <View className="mt-4">
        <Button
          variant="brand"
          fullWidth
          label={
            custom != null
              ? t('training.restUseTime', { time: mmss(custom) })
              : t('training.restUseCustom')
          }
          disabled={custom == null}
          onPress={once(() => {
            if (custom != null) onSet(custom);
          })}
        />
      </View>
    </SheetForm>
  );
};
