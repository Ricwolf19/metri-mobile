import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  Text,
  View,
  type AccessibilityActionEvent,
  type ViewStyle,
} from 'react-native';
import Animated, {
  Easing,
  ReduceMotion,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { useT } from '@/i18n';
import { announce } from '@/lib/announce';
import { haptic } from '@/lib/haptics';
import { useTheme } from '@/theme/theme-context';
import { THEME_VARS } from '@/theme/tokens';

import { easedRamp, fillRgba, type Tint } from './edge-fade';
import { CONTROL_FONT_SCALE } from './typography';

type Variant = 'danger' | 'secondary';
type Size = 'sm' | 'md';

type Props = {
  label?: string;
  /** Chip mode (40×40, a 44 dp target) for a delete inside a list row; omit `label`. */
  icon?: React.ReactNode;
  /** A returned promise keeps the button in its loader state until it settles. */
  onComplete: () => void | Promise<unknown>;
  variant?: Variant;
  size?: Size;
  durationMs?: number;
  disabled?: boolean;
  accessibilityLabel?: string;
  /**
   * No disc or border at rest — only the glyph (or label) — for a control
   * that sits among inputs and must not shout: the hold still fills a soft
   * tint behind it, so the countdown stays visible.
   */
  ghost?: boolean;
};

const HOLD_MS = 900;
// Lets the loader frame paint before the (possibly heavy, synchronous) action runs.
const PAINT_MS = 50;

const CONTAINER: Record<Variant, string> = {
  danger: 'border border-red-500/40 bg-red-500/10',
  secondary: 'border border-ink-600/70 bg-ink-800/90',
};
/** Once the hold completes the control vanishes; only the loader stays in its place. */
const BUSY = 'border border-transparent bg-transparent';
/** The fill that grows with the hold: red-500 at 30 %, ink-600 at 60 %. */
const FILL: Record<Variant, Tint> = {
  danger: { token: '--red-500', alpha: 0.3 },
  secondary: { token: '--ink-600', alpha: 0.6 },
};
/** A ghost has no surface to fill, so its tint is softer still. */
const GHOST_FILL: Record<Variant, Tint> = {
  danger: { token: '--red-500', alpha: 0.15 },
  secondary: { token: '--ink-600', alpha: 0.4 },
};
/**
 * How far the fill's leading edge softens: a short ramp in its own colour
 * (`easedRamp`), where a hard vertical line used to sweep across the button.
 */
export const SOFT_EDGE = 16;

/**
 * The track the fill grows along: the button plus `SOFT_EDGE` past its end,
 * clipped by the button. At `progress` 1 the solid part reaches the end exactly
 * (the fill is still the countdown) with the ramp beyond it, out of sight; at
 * 0 the ramp sits before the start, out of sight too.
 */
const TRACK = {
  position: 'absolute',
  left: 0,
  top: 0,
  bottom: 0,
  right: -SOFT_EDGE,
} as const;

type FillStyles = { solid: ViewStyle; edge: ViewStyle };

/** The fill's solid part and its soft edge in one tint, built once per tint and kept. */
const FILL_STYLES = new Map<Tint, FillStyles>();

const fillStyles = (tint: Tint): FillStyles => {
  const seen = FILL_STYLES.get(tint);
  if (seen) return seen;
  const fill = THEME_VARS[tint.token];
  const styles: FillStyles = {
    solid: {
      position: 'absolute',
      left: 0,
      top: 0,
      bottom: 0,
      right: SOFT_EDGE,
      backgroundColor: fillRgba(fill, tint.alpha),
    },
    edge: {
      position: 'absolute',
      top: 0,
      bottom: 0,
      right: 0,
      width: SOFT_EDGE,
      experimental_backgroundImage: easedRamp(fill, tint.alpha, 'to right'),
    },
  };
  FILL_STYLES.set(tint, styles);
  return styles;
};
const LABEL: Record<Variant, string> = { danger: 'text-red-400', secondary: 'text-ink-50' };
const HEIGHT: Record<Size, number> = { sm: 36, md: 44 };
const CHIP = 40;
/** The touch target reaches 44 dp around a smaller visual. */
const MIN_TARGET = 44;
/** A screen reader's first activation arms; a second inside this window fires. */
const ARM_MS = 4000;

// The fill is visual; firing is the component's own timer, armed on press-in
// and disarmed on press-out, so a tap burst can never complete it. It is NOT
// Pressable's long-press detector: Pressability drops its long-press timer the
// moment the finger drifts more than ten points while the press stays active,
// so a thumb that moved during the hold watched the fill reach 100 % and
// nothing fire ("the hold button freezes"). Shared-value writes stay in a
// module-scope factory (docs/ui.md "Motion").
// The fill IS the countdown, so it ignores reduce motion: under the system
// default (`ReduceMotion.System`) it jumped to 100 % while the timer still ran.
const makeController = (progress: SharedValue<number>, durationMs: number) => ({
  start: () => {
    progress.value = 0;
    progress.value = withTiming(1, {
      duration: durationMs,
      easing: Easing.linear,
      reduceMotion: ReduceMotion.Never,
    });
  },
  /** A screen reader armed it: half full says "one more" without a countdown. */
  arm: () => {
    cancelAnimation(progress);
    progress.value = withTiming(0.5, { duration: 140 });
  },
  reset: () => {
    cancelAnimation(progress);
    progress.value = withTiming(0, { duration: 140 });
  },
});

/** How far the finger may wander before the press is cancelled: a thumb holding still drifts. */
const PRESS_RETENTION = { top: 48, bottom: 48, left: 48, right: 48 };

/**
 * Press-and-hold confirmation for irreversible actions: the fill grows for
 * `durationMs`, releasing early cancels, completing fires once. On completion
 * the control disappears and a loader takes its place until the action settles,
 * so the screen never shows a button that is not accepting input.
 *
 * Screen readers never hold: the FIRST activation arms the button (half fill,
 * "double-tap again to confirm" announced) and a second within `ARM_MS` fires.
 * One activation used to fire at once — TalkBack's double-tap is the `activate`
 * action (ACTION_CLICK), so the guard against a stray tap was gone exactly for
 * the people who cannot see what they are about to delete. iOS routes the
 * double-tap through `onAccessibilityTap` and lists `activate` in the rotor,
 * hence the translated action label.
 */
export const HoldButton = ({
  label,
  icon,
  onComplete,
  variant = 'danger',
  size = 'md',
  durationMs = HOLD_MS,
  disabled,
  accessibilityLabel,
  ghost = false,
}: Props) => {
  const t = useT();
  const { danger } = useTheme();
  const progress = useSharedValue(0);
  const [busy, setBusy] = useState(false);
  const [ctl] = useState(() => makeController(progress, durationMs));
  // Armed in the press handlers only (never read in render): the hold's own clock.
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Set by a screen reader's first activation; the second one inside it fires.
  const armed = useRef<ReturnType<typeof setTimeout> | null>(null);

  const chip = !label && !!icon;
  const height = chip ? CHIP : HEIGHT[size];
  const slop = Math.max(0, (MIN_TARGET - height) / 2);
  // Danger keeps the destructive red through the loader; secondary is the text colour.
  const spinner = variant === 'danger' ? danger : `rgb(${THEME_VARS['--ink-50']})`;

  const fillStyle = useAnimatedStyle(() => ({ width: `${progress.value * 100}%` }));
  const paint = fillStyles((ghost ? GHOST_FILL : FILL)[variant]);

  const complete = () => {
    if (busy || disabled) return;
    // The hold landed: the one heavy cue in the app, felt as the action fires.
    haptic('heavy');
    ctl.reset();
    setBusy(true);
    setTimeout(() => {
      const result = onComplete();
      if (result instanceof Promise) void result.finally(() => setBusy(false));
      else setBusy(false);
    }, PAINT_MS);
  };
  const disarm = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (armed.current) clearTimeout(armed.current);
    armed.current = null;
  };
  const pressIn = () => {
    // A tick as the fill starts, so a thumb knows the hold has begun.
    haptic('tick');
    ctl.start();
    disarm();
    timer.current = setTimeout(() => {
      timer.current = null;
      complete();
    }, durationMs);
  };
  const pressOut = () => {
    disarm();
    ctl.reset();
  };
  useEffect(() => disarm, []);
  // Disabled mid-hold (or mid-arm): nothing may fire from the old press.
  useEffect(() => {
    if (!disabled) return;
    disarm();
    ctl.reset();
  }, [disabled, ctl]);

  const assistiveActivate = () => {
    if (busy || disabled) return;
    if (armed.current) {
      disarm();
      complete();
      return;
    }
    ctl.arm();
    armed.current = setTimeout(() => {
      armed.current = null;
      ctl.reset();
    }, ARM_MS);
    announce(t('common.holdArmed'));
  };
  const onAccessibilityAction = (e: AccessibilityActionEvent) => {
    if (e.nativeEvent.actionName === 'activate') assistiveActivate();
  };

  // The Pressable is the OUTER box so its hitSlop can grow the target past the
  // clipped visual (a child's slop never reaches beyond its parent's bounds).
  return (
    <Pressable
      disabled={disabled || busy}
      onPressIn={pressIn}
      onPressOut={pressOut}
      pressRetentionOffset={PRESS_RETENTION}
      hitSlop={slop}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={t('common.holdHint')}
      accessibilityState={{ disabled: !!disabled, busy }}
      accessibilityActions={[{ name: 'activate', label: t('common.holdAction') }]}
      onAccessibilityAction={onAccessibilityAction}
      onAccessibilityTap={assistiveActivate}
      style={{ height }}
      className={chip ? 'w-10' : 'w-full'}
    >
      <View
        className={[
          'relative h-full w-full items-center justify-center overflow-hidden px-4',
          chip ? 'rounded-full' : 'rounded-field',
          busy || ghost ? BUSY : CONTAINER[variant],
          disabled ? 'opacity-50' : '',
        ].join(' ')}
      >
        {busy ? null : (
          <View pointerEvents="none" style={TRACK}>
            <Animated.View style={[{ height: '100%' }, fillStyle]}>
              <View style={paint.solid} />
              <View style={paint.edge} />
            </Animated.View>
          </View>
        )}
        {busy ? (
          <ActivityIndicator size="small" color={spinner} />
        ) : chip ? (
          icon
        ) : (
          <Text
            numberOfLines={1}
            maxFontSizeMultiplier={CONTROL_FONT_SCALE}
            className={['text-sm font-sans-semibold', LABEL[variant]].join(' ')}
          >
            {label}
          </Text>
        )}
      </View>
    </Pressable>
  );
};
