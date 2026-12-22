import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Pressable, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  ReduceMotion,
  cancelAnimation,
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  CheckIcon,
  ChevronRightIcon,
  ChevronUpIcon,
  InfoCircleIcon,
  WarningIcon,
  type IconProps,
} from '@/components/icons';
import { useT } from '@/i18n';
import { announce } from '@/lib/announce';
import { PAN_SLOP, swipeDismisses } from './toast-swipe';
import { useTopBarHeight } from './top-bar-anchor';
import { HINT_TEXT, ITEM_TITLE } from './typography';
import { useTheme } from '@/theme/theme-context';
import { tokenHex } from '@/theme/tokens';

type ToastType = 'success' | 'error' | 'info';
type ToastAction = { label: string; onPress: () => void };
type ToastOptions = {
  action?: ToastAction;
  /** No auto-dismiss: stays until swiped away or tapped (critical messages). */
  sticky?: boolean;
};
type Toast = {
  id: number;
  type: ToastType;
  message: string;
  action?: ToastAction;
  sticky?: boolean;
};

type ToastContextValue = {
  show: (message: string, type?: ToastType, opts?: ToastOptions) => void;
  success: (message: string, opts?: ToastOptions) => void;
  error: (message: string, opts?: ToastOptions) => void;
  info: (message: string, opts?: ToastOptions) => void;
};

const ToastContext = createContext<ToastContextValue | null>(null);

// Notification-like: long enough to read and act on; swipe dismisses sooner.
const DURATION_MS = 7_500;

/** Far enough above its slot to leave past the top bar and the status bar on any phone. */
const OFFSCREEN_Y = -220;
/** A downward drag only gives a little: the toast has nowhere to go but up. */
const DOWN_RESISTANCE = 0.2;
/** The slot follows a change of screen (a bar coming or going) instead of jumping. */
const ANCHOR_GLIDE = { duration: 200, easing: Easing.out(Easing.cubic) };

const SURFACE: Record<ToastType, string> = {
  success: 'border-brand/40 bg-ink-800',
  error: 'border-red-500/40 bg-ink-800',
  // Half strength: the retuned ink-500 is a text tone, too loud for an outline.
  info: 'border-ink-500/50 bg-ink-800',
};

const CHIP: Record<ToastType, string> = {
  success: 'bg-brand/15',
  error: 'bg-red-500/15',
  info: 'bg-ink-600/40',
};

const LIFE_BAR: Record<ToastType, string> = {
  success: 'bg-brand',
  error: 'bg-red-400',
  info: 'bg-ink-400',
};

const ICON: Record<ToastType, React.ComponentType<IconProps>> = {
  success: CheckIcon,
  error: WarningIcon,
  info: InfoCircleIcon,
};

/** The glyph's `color`, where no class reaches: the life bar's red, ink-300 for a note (a
 * success takes the theme's accent). */
const GLYPH = { error: tokenHex('--red-400'), info: tokenHex('--ink-300') };

// Timers, shared-value writes and the pan gesture live in a module-scope factory
// (React Compiler rule — AGENTS.md#architecture-invariants, Animations).
const makeToastController = (opts: {
  anim: SharedValue<number>;
  life: SharedValue<number>;
  panY: SharedValue<number>;
  sticky: boolean;
  dismiss: () => void;
}) => {
  const { anim, life, panY, sticky, dismiss } = opts;
  let timer: ReturnType<typeof setTimeout> | null = null;

  // Life bar and timeout always move together so the countdown never lies —
  // which is why the bar ignores reduce motion: snapped to empty, it said the
  // toast was leaving for the whole 7.5 s it stayed.
  const schedule = (ms: number) => {
    if (timer) clearTimeout(timer);
    life.value = withTiming(0, {
      duration: ms,
      easing: Easing.linear,
      reduceMotion: ReduceMotion.Never,
    });
    timer = setTimeout(() => {
      anim.value = withTiming(0, { duration: 180, easing: Easing.in(Easing.cubic) }, (finished) => {
        if (finished) runOnJS(dismiss)();
      });
    }, ms);
  };

  const pause = () => {
    if (timer) clearTimeout(timer);
    cancelAnimation(life);
  };
  const resume = (frac: number) => schedule(Math.max(1000, frac * DURATION_MS));

  const start = () => {
    anim.value = withTiming(1, { duration: 220, easing: Easing.out(Easing.cubic) });
    if (!sticky) schedule(DURATION_MS);
  };
  const clear = () => {
    if (timer) clearTimeout(timer);
  };

  // Upward pan = the heads-up banner pushed back where it came from (the toast
  // drops in from under the header). The slop keeps plain taps flowing to the
  // Pressable below (which carries the accessibility surface); past it the pan
  // takes the touch in EITHER direction, which cancels the press, so a sideways
  // drag can never be released as a tap that dismisses (`toast-swipe.ts`).
  const pan = Gesture.Pan()
    .activeOffsetY([-PAN_SLOP, PAN_SLOP])
    .activeOffsetX([-PAN_SLOP, PAN_SLOP])
    .onStart(() => {
      runOnJS(pause)();
    })
    .onUpdate((e) => {
      panY.value = e.translationY < 0 ? e.translationY : e.translationY * DOWN_RESISTANCE;
    })
    .onEnd((e) => {
      if (swipeDismisses(e)) {
        panY.value = withTiming(
          OFFSCREEN_Y,
          { duration: 160, easing: Easing.out(Easing.cubic) },
          (finished) => {
            if (finished) runOnJS(dismiss)();
          },
        );
      } else {
        panY.value = withTiming(0, { duration: 160, easing: Easing.out(Easing.cubic) });
        if (!sticky) runOnJS(resume)(life.value);
      }
    });

  return { pan, start, clear };
};

/** Perpetually drifting chevrons — the visual "push me up" affordance. */
const SwipeHint = () => {
  const { muted } = useTheme();
  const drift = useSharedValue(0);
  useEffect(() => {
    drift.value = withRepeat(
      withSequence(withTiming(1, { duration: 650 }), withTiming(0, { duration: 650 })),
      -1,
    );
  }, [drift]);
  const anim = useAnimatedStyle(() => ({
    opacity: 0.5 + drift.value * 0.5,
    transform: [{ translateY: drift.value * -4 }],
  }));
  return (
    <Animated.View style={anim} className="ml-3 items-center">
      <ChevronUpIcon color={muted} size={14} />
      <View className="-mt-2">
        <ChevronUpIcon color={muted} size={14} strokeWidth={1.6} />
      </View>
    </Animated.View>
  );
};

/** The provider's first id: one provider per launch, so the launch's first toast. */
const FIRST_TOAST = 1;

const ToastView = ({ toast, onDone }: { toast: Toast; onDone: (id: number) => void }) => {
  const t = useT();
  const { accent, brand } = useTheme();
  const anim = useSharedValue(0);
  const life = useSharedValue(1);
  const panY = useSharedValue(0);

  const iconColor = toast.type === 'success' ? accent : GLYPH[toast.type];
  const Icon = ICON[toast.type];

  const dismiss = useCallback(() => onDone(toast.id), [onDone, toast.id]);
  // One controller per toast (keyed mount).
  const [ctrl] = useState(() =>
    makeToastController({ anim, life, panY, sticky: !!toast.sticky, dismiss }),
  );

  useEffect(() => {
    ctrl.start();
    return ctrl.clear;
  }, [ctrl]);

  const onPress = toast.action
    ? () => {
        toast.action?.onPress();
        onDone(toast.id);
      }
    : dismiss;

  const cardAnim = useAnimatedStyle(() => ({
    opacity: anim.value * interpolate(panY.value, [OFFSCREEN_Y / 2, 0], [0, 1], 'clamp'),
    transform: [
      { translateY: interpolate(anim.value, [0, 1], [-24, 0]) + panY.value },
      { scale: interpolate(anim.value, [0, 1], [0.95, 1]) },
    ],
  }));
  const lifeAnim = useAnimatedStyle(() => ({ transform: [{ scaleX: life.value }] }));

  return (
    <Animated.View style={cardAnim} className="mt-2">
      <GestureDetector gesture={ctrl.pan}>
        <Pressable
          onPress={onPress}
          accessibilityRole={toast.action ? 'button' : 'alert'}
          accessibilityLabel={
            toast.action ? `${toast.message}. ${toast.action.label}` : toast.message
          }
        >
          <View
            style={{ elevation: 8 }}
            className={[
              'flex-row items-center overflow-hidden rounded-field border px-4 py-3 shadow-lg shadow-ink-950/40',
              SURFACE[toast.type],
            ].join(' ')}
          >
            <View
              className={[
                'mr-3 h-8 w-8 items-center justify-center rounded-full',
                CHIP[toast.type],
              ].join(' ')}
            >
              <Icon color={iconColor} size={16} strokeWidth={2.4} />
            </View>
            <View className="flex-1">
              <Text className={ITEM_TITLE}>{toast.message}</Text>
              {/* Taught once: the launch's first toast says how to dismiss it, the
                  rest keep to their message (the line under every one was noise). */}
              {toast.id === FIRST_TOAST ? (
                <Text className={`mt-0.5 ${HINT_TEXT}`}>{t('toast.swipeHint')}</Text>
              ) : null}
            </View>
            {toast.action ? (
              <View className="ml-3 flex-row items-center gap-0.5">
                <Text className="text-sm font-sans-semibold text-brand">{toast.action.label}</Text>
                <ChevronRightIcon color={brand} size={14} />
              </View>
            ) : (
              <SwipeHint />
            )}
            {/* Life bar — counts down the remaining time; pauses while dragging. */}
            {toast.sticky ? null : (
              <Animated.View
                style={lifeAnim}
                className={['absolute bottom-0 left-0 right-0 h-0.5', LIFE_BAR[toast.type]].join(
                  ' ',
                )}
              />
            )}
          </View>
        </Pressable>
      </GestureDetector>
    </Animated.View>
  );
};

export const ToastProvider = ({ children }: { children: React.ReactNode }) => {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(FIRST_TOAST);
  const insets = useSafeAreaInsets();

  // ONE rule for every screen: right under the top chrome of the screen in
  // focus — its top bar on a nested screen, the status bar alone on a tab
  // (`top-bar-anchor.ts`). The shared value starts AT the anchor, so a toast's
  // resting place never waits on the glide; the glide only follows a change.
  const anchor = insets.top + useTopBarHeight();
  const slot = useSharedValue(anchor);
  useEffect(() => {
    slot.value = withTiming(anchor, ANCHOR_GLIDE);
  }, [anchor, slot]);
  const slotAnim = useAnimatedStyle(() => ({ transform: [{ translateY: slot.value }] }));

  const remove = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const show = useCallback((message: string, type: ToastType = 'info', opts?: ToastOptions) => {
    const id = nextId.current++;
    // `role="alert"` only sets a role description on Android: nothing is spoken
    // unless it is announced. A visible toast that is silent is a lost message.
    announce(opts?.action ? `${message}. ${opts.action.label}` : message);
    setToasts((prev) => [
      ...prev,
      { id, type, message, action: opts?.action, sticky: opts?.sticky },
    ]);
  }, []);

  const value = useMemo<ToastContextValue>(
    () => ({
      show,
      success: (m, opts) => show(m, 'success', opts),
      error: (m, opts) => show(m, 'error', opts),
      info: (m, opts) => show(m, 'info', opts),
    }),
    [show],
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <Animated.View
        pointerEvents="box-none"
        style={slotAnim}
        className="absolute left-0 right-0 top-0 z-50 px-4"
      >
        {toasts.map((t) => (
          <ToastView key={t.id} toast={t} onDone={remove} />
        ))}
      </Animated.View>
    </ToastContext.Provider>
  );
};

export const useToast = (): ToastContextValue => {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within <ToastProvider>.');
  return ctx;
};
