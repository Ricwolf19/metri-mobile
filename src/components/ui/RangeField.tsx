import { useEffect, useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';

import { MinusIcon, PlusIcon } from '@/components/icons';
import { useT } from '@/i18n';
import { announce } from '@/lib/announce';
import { haptic } from '@/lib/haptics';
import { formatNumber } from '@/lib/numbers';
import { useNumberFormat } from '@/lib/useNumberFormat';
import { tokenHex } from '@/theme/tokens';

import { Input } from './Input';
import { keepsKeyboard } from './KeyboardTapAway';
import {
  fractionOf,
  snapToRange,
  stepFrom,
  typedInRange,
  typedValue,
  valueAt,
  type Range,
} from './range-math';
import { CONTROL_FONT_SCALE, HINT_TEXT, META_TEXT } from './typography';

/** The web slider's geometry (`components/ui/slider.tsx`): a 10 px track, a 24 px thumb. */
const THUMB = 24;
const TRACK = 10;
/** The slider's own height: the 44 dp touch floor, the thumb centred in it. */
const SLIDER_HEIGHT = 44;
/** How far the fill's start cap runs under the fill, so no seam shows between them. */
const CAP_OVERLAP = 1;

const GLYPH = tokenHex('--ink-100');

/** Every number moves to the slider's grid or stays where it is: no animation, ever. */
const makeSlider = (
  width: SharedValue<number>,
  position: SharedValue<number>,
  dragging: SharedValue<boolean>,
  range: SharedValue<Range>,
) => {
  let onPick: (value: number) => void = () => {};
  const emit = (value: number) => onPick(value);
  // A touch at x: the step under it, the thumb there at once, the value to JS
  // only when the step changed (a drag along one step says nothing).
  const pick = (x: number) => {
    'worklet';
    const value = valueAt(x, width.value, THUMB, range.value);
    const at = fractionOf(value, range.value);
    if (at === position.value) return;
    position.value = at;
    runOnJS(emit)(value);
  };
  const pan = Gesture.Pan()
    // A sideways drag is the slider's; a vertical one fails it, so the screen scrolls.
    .activeOffsetX([-4, 4])
    .failOffsetY([-12, 12])
    .onStart((e) => {
      dragging.value = true;
      pick(e.x);
    })
    .onUpdate((e) => pick(e.x))
    .onFinalize(() => {
      dragging.value = false;
    });
  const tap = Gesture.Tap().onEnd((e, success) => {
    if (success) pick(e.x);
  });
  return {
    gesture: Gesture.Race(pan, tap),
    setOnPick: (next: (value: number) => void) => {
      onPick = next;
    },
    setWidth: (next: number) => {
      width.value = next;
    },
    /** The value from outside (typed, stepped, prefilled): moved to, never animated. A drag
     * under way owns the thumb, so an older value landing late never pulls it back. */
    show: (next: Range, value: number) => {
      range.value = next;
      if (!dragging.value) position.value = fractionOf(value, next);
    },
  };
};

type SliderProps = {
  value: number;
  range: Range;
  onPick: (value: number) => void;
  label: string;
  spoken: string;
  disabled: boolean;
  hint?: string;
};

/**
 * The web's slider, natively: a lime fill on an ink track and a white thumb in a
 * lime ring. A tap jumps to the step under it, a sideways drag follows the finger
 * on the UI thread. Its resting place is laid out in percentages from the value
 * itself, so it is drawn right from the first frame, before any measurement or
 * animation (docs/ui.md "Motion"); the measured width only turns a touch into a value.
 */
const RangeSlider = ({ value, range, onPick, label, spoken, disabled, hint }: SliderProps) => {
  const width = useSharedValue(0);
  const position = useSharedValue(fractionOf(value, range));
  const dragging = useSharedValue(false);
  const rangeValue = useSharedValue(range);
  const [slider] = useState(() => makeSlider(width, position, dragging, rangeValue));

  useEffect(() => {
    slider.setOnPick(onPick);
  }, [slider, onPick]);
  useEffect(() => {
    slider.show(range, value);
  }, [slider, range, value]);

  const fill = useAnimatedStyle(() => ({ width: `${position.value * 100}%` }));
  const thumb = useAnimatedStyle(() => ({ left: `${position.value * 100}%` }));

  const step = (direction: 1 | -1) => onPick(stepFrom(value, direction, range));

  const track = (
    <View
      // It dims while disabled and holds children (docs/ui.md: such a view never collapses).
      collapsable={false}
      onLayout={(e) => slider.setWidth(e.nativeEvent.layout.width)}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ text: spoken }}
      accessibilityHint={hint}
      accessibilityState={{ disabled }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => {
        if (disabled) return;
        step(e.nativeEvent.actionName === 'increment' ? 1 : -1);
      }}
      style={{ height: SLIDER_HEIGHT }}
      className={['justify-center', disabled ? 'opacity-50' : ''].join(' ')}
    >
      <View style={{ height: TRACK }} className="overflow-hidden rounded-full bg-ink-700">
        {/* Under the thumb at the start of the range: the fill runs from the track's end. The cap
            reaches CAP_OVERLAP past where the fill starts (still under the thumb at the start):
            meeting edge to edge on a fractional pixel, the two left a dark seam in the lime. */}
        <View
          testID="range-cap"
          style={{ width: THUMB / 2 + CAP_OVERLAP }}
          className="absolute bottom-0 left-0 top-0 bg-brand"
        />
        <View
          testID="range-fill"
          style={{ left: THUMB / 2, right: THUMB / 2 }}
          className="absolute bottom-0 top-0"
        >
          <Animated.View style={fill} className="h-full bg-brand" />
        </View>
      </View>
      {/* The thumb's centre travels between half a thumb in from each end. */}
      <View
        pointerEvents="none"
        style={{ left: THUMB / 2, right: THUMB / 2 }}
        className="absolute bottom-0 top-0"
      >
        <Animated.View
          style={[
            thumb,
            {
              top: (SLIDER_HEIGHT - THUMB) / 2,
              width: THUMB,
              height: THUMB,
              marginLeft: -THUMB / 2,
            },
          ]}
          className="absolute rounded-full border-[3px] border-brand bg-ink-50"
        />
      </View>
    </View>
  );

  return disabled ? track : <GestureDetector gesture={slider.gesture}>{track}</GestureDetector>;
};

const STEP_BUTTON =
  'h-11 w-11 shrink-0 items-center justify-center rounded-field border border-ink-600 bg-ink-800 active:bg-ink-700';

type Props = {
  /** The field's name, left of its value. */
  label: string;
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  /** One ± press, one slider stop, one screen-reader swipe. */
  step?: number;
  /** Written after the value ("161 cm") and spoken with it. */
  unit?: string;
  disabled?: boolean;
  /** A sentence of guidance under the slider (what the scale means), spoken with the field. */
  hint?: string;
};

/**
 * metrifitness.com's calculator number field, ported as one control: the label on the
 * left with the value and its unit on the right, a − [field] + row, and a slider
 * under it over the field's range. The ± steps by `step` from wherever the value
 * is and stops at the ends; the slider snaps to the step, counted from `min`; a
 * typed number (either decimal separator) stays a draft until the field loses
 * focus, then lands rounded to two decimals and clamped to the range — so a
 * result never recomputes under the thumb mid-typing — unless the ±, the slider
 * or a value set from outside replaces it first. A clamped number says why it
 * changed, as metrifitness.com does ("Enter a value from 25 kg to 350 kg."): under the
 * field and once to a screen reader, until the next valid edit. A screen reader
 * hears one adjustable control (its name, the value with its unit, a swipe per
 * step) and two 44 dp step buttons; numbers are written in the lifter's style.
 */
export const RangeField = ({
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
  unit,
  disabled = false,
  hint,
}: Props) => {
  const t = useT();
  const { num } = useNumberFormat();
  const range = useMemo(() => ({ min, max, step }), [min, max, step]);
  const [draft, setDraft] = useState<string | null>(null);
  // The value a typed number was clamped to, while the field says why it changed: a ±, the
  // slider, a number typed in range or a value moved from outside (a chip) clears it.
  const [clamped, setClamped] = useState<number | null>(null);
  // A value set from outside while a number is being typed (a quick-value chip keeps the field
  // focused) replaces the draft: left in place, the blur wrote the typed number back over it.
  // `Object.is`, so a NaN from a caller is the same value twice, not a render loop.
  const [held, setHeld] = useState(value);
  if (!Object.is(value, held)) {
    setHeld(value);
    setDraft(null);
    // The clamp's own report lands here too, and keeps the caption.
    if (clamped !== null && !Object.is(value, clamped)) setClamped(null);
  }

  const machine = formatNumber(value);
  const written = (n: number) => num(n, { maxDecimals: 2 });
  const withUnit = (n: number) => (unit ? `${written(n)} ${unit}` : written(n));
  const shown = written(value);
  const spoken = withUnit(value);
  const named = unit ? `${label} (${unit})` : label;
  const outOfRange = t('input.outOfRange', { min: withUnit(min), max: withUnit(max) });
  // What a ± steps from, and so where it stops: the number being typed, else the value —
  // a 100 typed over the top of the range can still go up.
  const current = typedValue(draft, value, range);
  const atMin = current <= min;
  const atMax = current >= max;

  // Left as it was, the field reports nothing: a measured field turns what it shows back to
  // kg or cm, so even an unchanged 154.32 lb would rewrite the 70 kg it was read from.
  const commit = () => {
    setDraft(null);
    // Type 9999, see 350: said, never silent.
    if (typedInRange(draft, range) === false) {
      setClamped(current);
      announce(outOfRange);
    }
    if (current !== value) onChange(current);
  };
  const edit = (text: string) => {
    setDraft(text);
    if (typedInRange(text, range)) setClamped(null);
  };
  const nudge = (direction: 1 | -1) => {
    haptic('tap');
    onChange(stepFrom(current, direction, range));
    setDraft(null);
    setClamped(null);
  };
  const pick = (next: number) => {
    setDraft(null);
    setClamped(null);
    onChange(snapToRange(next, range));
  };

  const text = disabled ? 'text-ink-400' : 'text-ink-50';
  return (
    <View>
      {/* Read for the eye only: the field and the slider each carry the name and the value. */}
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        className="mb-1.5 flex-row items-baseline justify-between gap-3"
      >
        <Text
          maxFontSizeMultiplier={CONTROL_FONT_SCALE}
          className={[
            'shrink text-sm font-sans-medium',
            disabled ? 'text-ink-400' : 'text-ink-200',
          ].join(' ')}
        >
          {label}
        </Text>
        <Text
          maxFontSizeMultiplier={CONTROL_FONT_SCALE}
          className={`shrink-0 font-mono text-sm ${text}`}
        >
          {shown}
          {unit ? <Text className={META_TEXT}> {unit}</Text> : null}
        </Text>
      </View>
      {/* The ± move the number being typed: they keep its keyboard. */}
      <View {...keepsKeyboard} className="flex-row items-center gap-2">
        <Pressable
          onPress={() => nudge(-1)}
          disabled={disabled || atMin}
          accessibilityRole="button"
          accessibilityLabel={t('common.decreaseNamed', { label })}
          accessibilityValue={{ text: spoken }}
          accessibilityState={{ disabled: disabled || atMin }}
          className={[STEP_BUTTON, disabled || atMin ? 'opacity-40' : ''].join(' ')}
        >
          <MinusIcon color={GLYPH} size={18} />
        </Pressable>
        <View className="flex-1">
          <Input
            value={draft ?? machine}
            onChangeText={edit}
            onFocus={() => setDraft(machine)}
            onBlur={commit}
            keyboardType="decimal-pad"
            className="text-center font-mono"
            maxLength={8}
            accessibilityLabel={named}
            accessibilityHint={hint}
            disabled={disabled}
          />
        </View>
        <Pressable
          onPress={() => nudge(1)}
          disabled={disabled || atMax}
          accessibilityRole="button"
          accessibilityLabel={t('common.increaseNamed', { label })}
          accessibilityValue={{ text: spoken }}
          accessibilityState={{ disabled: disabled || atMax }}
          className={[STEP_BUTTON, disabled || atMax ? 'opacity-40' : ''].join(' ')}
        >
          <PlusIcon color={GLYPH} size={18} />
        </Pressable>
      </View>
      {clamped !== null ? <Text className={`mt-1.5 ${HINT_TEXT}`}>{outOfRange}</Text> : null}
      <View className="mt-1">
        <RangeSlider
          value={value}
          range={range}
          onPick={pick}
          label={label}
          spoken={spoken}
          disabled={disabled}
          hint={hint}
        />
      </View>
      {hint ? <Text className={`mt-1 ${HINT_TEXT}`}>{hint}</Text> : null}
    </View>
  );
};
