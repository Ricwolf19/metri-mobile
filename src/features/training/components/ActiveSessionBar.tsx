import { useFocusEffect, useIsFocused, useRoute, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Pressable, Text, View } from 'react-native';
import { useMMKVString } from 'react-native-mmkv';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets, type Edge } from 'react-native-safe-area-context';

import { AlarmIcon, ChevronRightIcon, TimerIcon } from '@/components/icons';
import { claimTopBar } from '@/components/ui/top-bar-anchor';
import { CONTROL_FONT_SCALE, ITEM_TITLE } from '@/components/ui/typography';
import { useT } from '@/i18n';
import { SettingKeys, storage } from '@/lib/storage';
import { useTheme } from '@/theme/theme-context';
import { PRESS_RIPPLE } from '@/theme/tokens';

import {
  barRest,
  readSessionRecord,
  sessionClock,
  sessionLine,
  showsSessionBar,
} from '../active-session-bar';
import { useActiveRest } from '../rest-state';
import type { ActiveSession } from '../session-state';

const RIPPLE = { color: PRESS_RIPPLE };
/** Twice a second, as the docked rest timer ticks: a whole second late reads as a stall. */
const TICK_MS = 500;
const PULSE_MS = 900;
const TOP: readonly Edge[] = ['top'];
const NONE: readonly Edge[] = [];

/** The session in progress, from its MMKV record — synchronous, so the bar draws on a screen's first frame. */
const useSessionRecord = (): ActiveSession | null => {
  const [raw] = useMMKVString(SettingKeys.activeSession, storage);
  return readSessionRecord(raw);
};

/** The time, re-read while `active` (the screen in focus) and on every return to the app. */
const useNow = (active: boolean): number => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const tick = () => setNow(Date.now());
    tick();
    const interval = setInterval(tick, TICK_MS);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') tick();
    });
    return () => {
      clearInterval(interval);
      sub.remove();
    };
  }, [active]);
  return now;
};

// Shared-value writes stay in a module-scope factory (docs/ui.md "Motion").
const makePulse = (opacity: SharedValue<number>) => ({
  start: () => {
    opacity.value = withRepeat(
      withTiming(0.35, { duration: PULSE_MS, easing: Easing.inOut(Easing.quad) }),
      -1,
      true,
    );
  },
  stop: () => {
    cancelAnimation(opacity);
    opacity.value = 1;
  },
});

const DOT = 'h-2 w-2 rounded-full bg-brand';

/** The dot breathing: it starts lit, so its resting state draws with nothing running. */
const PulsingDot = () => {
  const opacity = useSharedValue(1);
  const [pulse] = useState(() => makePulse(opacity));
  useEffect(() => {
    pulse.start();
    return pulse.stop;
  }, [pulse]);
  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return <Animated.View testID="live-dot-pulsing" style={style} className={DOT} />;
};

/** Lime, the active state: still under reduce motion and off screen, breathing otherwise. */
const LiveDot = ({ active }: { active: boolean }) => {
  const reduced = useReducedMotion();
  return active && !reduced ? <PulsingDot /> : <View testID="live-dot" className={DOT} />;
};

/**
 * The bar itself: one line, a 44 dp target that goes back to the session —
 * the live dot, the set up next, the rest while one runs (lime, its glyph
 * saying which way it counts) and the session's clock. The clocks tick only
 * while the screen is in focus; none of it is a live region (a tick every half
 * second would talk over everything): a screen reader hears it all in the
 * bar's name, as it stands when focused.
 */
const SessionBarRow = ({ session }: { session: ActiveSession }) => {
  const t = useT();
  const router = useRouter();
  const { brand, muted } = useTheme();
  const focused = useIsFocused();
  const now = useNow(focused);
  const rest = barRest(useActiveRest(), session.workoutId, now);
  const clock = sessionClock(session.startedAt, now);
  const name = t('activeSession.label');
  const line = sessionLine(session, { done: t('training.restLast'), fallback: name });
  const spoken = [
    name,
    line === name ? null : line,
    t('activeSession.elapsed', { time: clock }),
    rest
      ? rest.over
        ? `${t('training.restOver')}, ${t('training.restOvertime', { time: rest.time })}`
        : `${t('training.rest')}: ${rest.time}`
      : null,
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <Pressable
      testID="active-session-bar"
      // The session screen is singular per workout (`workoutScreenId`): from a
      // screen stacked over it, the push brings that same screen back on top.
      onPress={() =>
        router.push({ pathname: '/training/workout/[id]', params: { id: session.workoutId } })
      }
      accessibilityRole="button"
      accessibilityLabel={spoken}
      accessibilityHint={t('activeSession.hint')}
      android_ripple={RIPPLE}
      className="min-h-11 flex-row items-center gap-2.5 bg-brand/10 px-5 py-1 active:bg-brand/20"
    >
      <LiveDot active={focused} />
      <Text
        numberOfLines={1}
        maxFontSizeMultiplier={CONTROL_FONT_SCALE}
        className={`min-w-0 flex-1 ${ITEM_TITLE}`}
      >
        {line}
      </Text>
      {rest ? (
        <View testID="active-session-rest" className="shrink-0 flex-row items-center gap-1">
          {rest.over ? (
            <AlarmIcon color={brand} size={16} />
          ) : (
            <TimerIcon color={brand} size={16} />
          )}
          <Text
            maxFontSizeMultiplier={CONTROL_FONT_SCALE}
            className="text-sm font-sans-bold tabular-nums text-brand"
          >
            {rest.over ? `+${rest.time}` : rest.time}
          </Text>
        </View>
      ) : null}
      <Text
        maxFontSizeMultiplier={CONTROL_FONT_SCALE}
        className="shrink-0 font-mono-medium text-xs tabular-nums text-ink-300"
      >
        {clock}
      </Text>
      <ChevronRightIcon color={muted} size={18} />
    </Pressable>
  );
};

/** Hidden on the screens that are the session (its own, the summary), by the screen's OWN route. */
const NestedSessionBar = ({ session }: { session: ActiveSession }) => {
  const route = useRoute();
  return showsSessionBar(route.name) ? <SessionBarRow session={session} /> : null;
};

/**
 * A nested screen's session bar, right under its `TopBar` inside the fixed
 * `TopBarFrame` (which measures it into the toast anchor and draws its hairline
 * under it): nothing while no session runs.
 */
export const ActiveSessionBar = () => {
  const session = useSessionRecord();
  return session ? <NestedSessionBar session={session} /> : null;
};

/** On a tab, the bar pads the status bar itself and holds the toast anchor at its height while in focus. */
const TabSessionBar = ({ session }: { session: ActiveSession }) => {
  const insets = useSafeAreaInsets();
  const [height, setHeight] = useState(0);
  useFocusEffect(useCallback(() => (height > 0 ? claimTopBar(height) : undefined), [height]));
  return (
    <View style={{ paddingTop: insets.top }}>
      <View onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>
        <SessionBarRow session={session} />
      </View>
    </View>
  );
};

/**
 * A tab's session bar, fixed above its scroll content. A tab has no top bar
 * (docs/ui.md "Screens"), and its `Screen` pads the status bar itself — so
 * the frame hands it the edges to pad: the top while no session runs, as
 * before, and none while the bar sits between the status bar and the content.
 * One tree either way, so the screen never remounts as the bar comes and goes.
 */
export const ActiveSessionTabFrame = ({
  children,
}: {
  children: (edges: readonly Edge[]) => React.ReactNode;
}) => {
  const session = useSessionRecord();
  return (
    <View className="flex-1 bg-ink-900">
      {session ? <TabSessionBar session={session} /> : null}
      {children(session ? NONE : TOP)}
    </View>
  );
};
