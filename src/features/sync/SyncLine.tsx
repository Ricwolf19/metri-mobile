import { useEffect, useState } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { syncLineTone, type SyncLineTone } from './sync-signal';
import { useSyncState } from './useSyncState';

/** One pass of the sweep across the bar: slow enough to read as "working", never a flicker. */
const SWEEP_MS = 1600;
/** The moving segment's share of the bar's width. */
const SEGMENT = 0.3;
/** Where the segment rests when nothing runs: on the bar, so a sweep that never starts still shows. */
const AT_REST = 0.5;

const TONE_CLASS: Record<SyncLineTone, string> = {
  // `info` (sky): informational, never an active state.
  sweep: 'bg-info',
  // The red the sync panel prints its errors in.
  error: 'bg-red-400',
};

// Shared-value writes stay in a module-scope factory (docs/ui.md "Motion").
const makeSweep = (progress: SharedValue<number>, width: SharedValue<number>) => ({
  onLayout: (e: LayoutChangeEvent) => {
    width.value = e.nativeEvent.layout.width;
  },
  start: () => {
    progress.value = 0;
    progress.value = withRepeat(
      withTiming(1, {
        duration: SWEEP_MS,
        easing: Easing.inOut(Easing.quad),
        reduceMotion: ReduceMotion.System,
      }),
      -1,
    );
  },
  stop: () => {
    cancelAnimation(progress);
    progress.value = AT_REST;
  },
});

/** A segment running left to right along the line, again and again: a cycle is under way. */
const Sweep = () => {
  const progress = useSharedValue(AT_REST);
  const width = useSharedValue(0);
  const [sweep] = useState(() => makeSweep(progress, width));
  useEffect(() => {
    sweep.start();
    return sweep.stop;
  }, [sweep]);
  const style = useAnimatedStyle(() => {
    const segment = width.value * SEGMENT;
    return { transform: [{ translateX: -segment + progress.value * (width.value + segment) }] };
  });
  return (
    <View onLayout={sweep.onLayout} className="flex-1">
      <Animated.View
        style={[{ width: `${SEGMENT * 100}%` }, style]}
        className={`h-full rounded-full ${TONE_CLASS.sweep}`}
      />
    </View>
  );
};

/**
 * Cloud sync's only signal on screen: a line over the docked tab bar's hairline
 * (`TabBar`), the way the spotlight's pull speaks at the top of a tab. While a
 * cycle runs a sky segment sweeps along it; after a failure it stands still in
 * red; otherwise there is no line at all (`syncLineTone`). With reduce motion on
 * the sweep stands still too, as a muted sky line. Decoration only: hidden from
 * screen readers, since the menu's Account & sync entry says the state in words.
 */
export const SyncLine = () => {
  const tone = syncLineTone(useSyncState());
  const reduced = useReducedMotion();
  if (!tone) return null;
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID="sync-line"
      className="absolute inset-x-0 -top-px h-0.5 overflow-hidden"
    >
      {tone === 'sweep' && !reduced ? (
        <Sweep />
      ) : (
        <View className={`flex-1 ${TONE_CLASS[tone]} ${tone === 'sweep' ? 'opacity-60' : ''}`} />
      )}
    </View>
  );
};

/** A legend swatch: a stretch of the line as it draws, or of the bare hairline for "no line". */
export const SyncLineSwatch = ({ tone }: { tone: SyncLineTone | null }) => (
  <View className="h-3 w-5 justify-center">
    <View className={`h-0.5 rounded-full ${tone ? TONE_CLASS[tone] : 'bg-ink-700'}`} />
  </View>
);
