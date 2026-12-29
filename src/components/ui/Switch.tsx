import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  ReduceMotion,
  interpolate,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { haptic } from '@/lib/haptics';

import {
  SWITCH_COLORS,
  SWITCH_GEOMETRY,
  THUMB_OFF_SCALE,
  switchHitSlop,
  thumbTravel,
  type SwitchSize,
} from './switch-style';

type Props = {
  value: boolean;
  onValueChange: (value: boolean) => void;
  disabled?: boolean;
  size?: SwitchSize;
  /** Announced by screen readers — pass the setting's name. */
  accessibilityLabel?: string;
};

/**
 * On/off: a plain ease-out, no spring (docs/ui.md "Motion"). Reduced motion
 * jumps straight to the end, which is also where the switch rests.
 */
const TOGGLE = {
  duration: 180,
  easing: Easing.out(Easing.cubic),
  reduceMotion: ReduceMotion.System,
} as const;
/** Press feedback, the app's 110 ms; decoration, so it follows the system too. */
const PRESS = { duration: 110, reduceMotion: ReduceMotion.System } as const;
/** How much the thumb grows under the finger. */
const PRESS_GROW = 0.08;

/**
 * Themed toggle: the thumb slides across and grows as it turns lime, the track
 * tints with it — one progress value drives position, size and every colour,
 * so they cannot drift apart (palette and reasons in `switch-style.ts`).
 *
 * The progress STARTS at the value, so the first frame already draws the
 * resting state and nothing depends on an animation running; the effect only
 * animates a change.
 */
export const Switch = ({
  value,
  onValueChange,
  disabled = false,
  size = 'md',
  accessibilityLabel,
}: Props) => {
  const { track, thumb, pad } = SWITCH_GEOMETRY[size];
  const travel = thumbTravel(size);
  const progress = useSharedValue(value ? 1 : 0);
  const pressed = useSharedValue(0);

  useEffect(() => {
    progress.value = withTiming(value ? 1 : 0, TOGGLE);
  }, [value, progress]);

  const trackStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(progress.value, [0, 1], [...SWITCH_COLORS.track]),
    borderColor: interpolateColor(progress.value, [0, 1], [...SWITCH_COLORS.border]),
  }));
  const thumbStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(progress.value, [0, 1], [...SWITCH_COLORS.thumb]),
    transform: [
      { translateX: progress.value * travel },
      {
        scale:
          interpolate(progress.value, [0, 1], [THUMB_OFF_SCALE, 1]) + pressed.value * PRESS_GROW,
      },
    ],
  }));

  return (
    <Pressable
      onPress={() => {
        if (disabled) return;
        haptic(value ? 'toggleOff' : 'toggleOn');
        onValueChange(!value);
      }}
      onPressIn={() => {
        if (!disabled) pressed.value = withTiming(1, PRESS);
      }}
      onPressOut={() => {
        pressed.value = withTiming(0, PRESS);
      }}
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: value, disabled }}
      hitSlop={switchHitSlop(size)}
      disabled={disabled}
      style={{ width: track[0], height: track[1] }}
      className={disabled ? 'opacity-50' : ''}
    >
      <Animated.View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          { borderRadius: track[1] / 2, borderWidth: 1 },
          trackStyle,
        ]}
      />
      <View pointerEvents="none" style={{ position: 'absolute', top: pad, left: pad }}>
        <Animated.View
          style={[{ width: thumb, height: thumb, borderRadius: thumb / 2 }, thumbStyle]}
        />
      </View>
    </Pressable>
  );
};
