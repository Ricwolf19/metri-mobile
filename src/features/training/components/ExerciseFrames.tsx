import { useEffect, useRef, useState } from 'react';
import {
  Image,
  Modal,
  Pressable,
  ScrollView,
  Text,
  View,
  type ImageSourcePropType,
} from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { ExpandIcon, PauseIcon, PlaySolidIcon } from '@/components/icons';
import { META_TEXT } from '@/components/ui/typography';
import { useT } from '@/i18n';
import { useTheme } from '@/theme/theme-context';

import type { VisualId } from '../exercise-visuals';
import type { WarmupVisualId } from '../warmup-visuals';

type Frames = readonly [ImageSourcePropType, ImageSourcePropType, ImageSourcePropType];

// Bundled statically: Metro only ships assets reachable through literal requires.

/** A warm-up step and a catalog exercise (seed v19) at once: one set of files for both. */
const BAND_PULL_APART: Frames = [
  require('@/assets/exercises/band-pull-apart-1.png'),
  require('@/assets/exercises/band-pull-apart-2.png'),
  require('@/assets/exercises/band-pull-apart-3.png'),
];
/** The warm-up's bridge, and the catalog's (seed v22): the same movement on the floor. */
const GLUTE_BRIDGE: Frames = [
  require('@/assets/exercises/glute-bridge-1.png'),
  require('@/assets/exercises/glute-bridge-2.png'),
  require('@/assets/exercises/glute-bridge-3.png'),
];

const EXERCISE_FRAMES = {
  'barbell-back-squat': [
    require('@/assets/exercises/barbell-back-squat-1.png'),
    require('@/assets/exercises/barbell-back-squat-2.png'),
    require('@/assets/exercises/barbell-back-squat-3.png'),
  ],
  'barbell-bench-press': [
    require('@/assets/exercises/barbell-bench-press-1.png'),
    require('@/assets/exercises/barbell-bench-press-2.png'),
    require('@/assets/exercises/barbell-bench-press-3.png'),
  ],
  'incline-bench-press': [
    require('@/assets/exercises/incline-bench-press-1.png'),
    require('@/assets/exercises/incline-bench-press-2.png'),
    require('@/assets/exercises/incline-bench-press-3.png'),
  ],
  'close-grip-bench-press': [
    require('@/assets/exercises/close-grip-bench-press-1.png'),
    require('@/assets/exercises/close-grip-bench-press-2.png'),
    require('@/assets/exercises/close-grip-bench-press-3.png'),
  ],
  deadlift: [
    require('@/assets/exercises/deadlift-1.png'),
    require('@/assets/exercises/deadlift-2.png'),
    require('@/assets/exercises/deadlift-3.png'),
  ],
  'sumo-deadlift': [
    require('@/assets/exercises/sumo-deadlift-1.png'),
    require('@/assets/exercises/sumo-deadlift-2.png'),
    require('@/assets/exercises/sumo-deadlift-3.png'),
  ],
  'romanian-deadlift': [
    require('@/assets/exercises/romanian-deadlift-1.png'),
    require('@/assets/exercises/romanian-deadlift-2.png'),
    require('@/assets/exercises/romanian-deadlift-3.png'),
  ],
  'overhead-press': [
    require('@/assets/exercises/overhead-press-1.png'),
    require('@/assets/exercises/overhead-press-2.png'),
    require('@/assets/exercises/overhead-press-3.png'),
  ],
  'seated-dumbbell-press': [
    require('@/assets/exercises/seated-dumbbell-press-1.png'),
    require('@/assets/exercises/seated-dumbbell-press-2.png'),
    require('@/assets/exercises/seated-dumbbell-press-3.png'),
  ],
  'lat-pulldown': [
    require('@/assets/exercises/lat-pulldown-1.png'),
    require('@/assets/exercises/lat-pulldown-2.png'),
    require('@/assets/exercises/lat-pulldown-3.png'),
  ],
  'leg-press': [
    require('@/assets/exercises/leg-press-1.png'),
    require('@/assets/exercises/leg-press-2.png'),
    require('@/assets/exercises/leg-press-3.png'),
  ],
  'leg-extension': [
    require('@/assets/exercises/leg-extension-1.png'),
    require('@/assets/exercises/leg-extension-2.png'),
    require('@/assets/exercises/leg-extension-3.png'),
  ],
  'lying-leg-curl': [
    require('@/assets/exercises/lying-leg-curl-1.png'),
    require('@/assets/exercises/lying-leg-curl-2.png'),
    require('@/assets/exercises/lying-leg-curl-3.png'),
  ],
  'barbell-curl': [
    require('@/assets/exercises/barbell-curl-1.png'),
    require('@/assets/exercises/barbell-curl-2.png'),
    require('@/assets/exercises/barbell-curl-3.png'),
  ],
  'hammer-curl': [
    require('@/assets/exercises/hammer-curl-1.png'),
    require('@/assets/exercises/hammer-curl-2.png'),
    require('@/assets/exercises/hammer-curl-3.png'),
  ],
  'barbell-skullcrusher': [
    require('@/assets/exercises/barbell-skullcrusher-1.png'),
    require('@/assets/exercises/barbell-skullcrusher-2.png'),
    require('@/assets/exercises/barbell-skullcrusher-3.png'),
  ],
  'back-extension': [
    require('@/assets/exercises/back-extension-1.png'),
    require('@/assets/exercises/back-extension-2.png'),
    require('@/assets/exercises/back-extension-3.png'),
  ],
  crunch: [
    require('@/assets/exercises/crunch-1.png'),
    require('@/assets/exercises/crunch-2.png'),
    require('@/assets/exercises/crunch-3.png'),
  ],
  'cable-crunch': [
    require('@/assets/exercises/cable-crunch-1.png'),
    require('@/assets/exercises/cable-crunch-2.png'),
    require('@/assets/exercises/cable-crunch-3.png'),
  ],
  'standing-calf-raise': [
    require('@/assets/exercises/standing-calf-raise-1.png'),
    require('@/assets/exercises/standing-calf-raise-2.png'),
    require('@/assets/exercises/standing-calf-raise-3.png'),
  ],
  'machine-chest-press': [
    require('@/assets/exercises/machine-chest-press-1.png'),
    require('@/assets/exercises/machine-chest-press-2.png'),
    require('@/assets/exercises/machine-chest-press-3.png'),
  ],
  'dumbbell-fly': [
    require('@/assets/exercises/dumbbell-fly-1.png'),
    require('@/assets/exercises/dumbbell-fly-2.png'),
    require('@/assets/exercises/dumbbell-fly-3.png'),
  ],
  'cable-fly': [
    require('@/assets/exercises/cable-fly-1.png'),
    require('@/assets/exercises/cable-fly-2.png'),
    require('@/assets/exercises/cable-fly-3.png'),
  ],
  'lateral-raise': [
    require('@/assets/exercises/lateral-raise-1.png'),
    require('@/assets/exercises/lateral-raise-2.png'),
    require('@/assets/exercises/lateral-raise-3.png'),
  ],
  'cable-lateral-raise': [
    require('@/assets/exercises/cable-lateral-raise-1.png'),
    require('@/assets/exercises/cable-lateral-raise-2.png'),
    require('@/assets/exercises/cable-lateral-raise-3.png'),
  ],
  'rear-delt-fly': [
    require('@/assets/exercises/rear-delt-fly-1.png'),
    require('@/assets/exercises/rear-delt-fly-2.png'),
    require('@/assets/exercises/rear-delt-fly-3.png'),
  ],
  'machine-shoulder-press': [
    require('@/assets/exercises/machine-shoulder-press-1.png'),
    require('@/assets/exercises/machine-shoulder-press-2.png'),
    require('@/assets/exercises/machine-shoulder-press-3.png'),
  ],
  'machine-row': [
    require('@/assets/exercises/machine-row-1.png'),
    require('@/assets/exercises/machine-row-2.png'),
    require('@/assets/exercises/machine-row-3.png'),
  ],
  'dumbbell-row': [
    require('@/assets/exercises/dumbbell-row-1.png'),
    require('@/assets/exercises/dumbbell-row-2.png'),
    require('@/assets/exercises/dumbbell-row-3.png'),
  ],
  'seated-cable-row': [
    require('@/assets/exercises/seated-cable-row-1.png'),
    require('@/assets/exercises/seated-cable-row-2.png'),
    require('@/assets/exercises/seated-cable-row-3.png'),
  ],
  't-bar-row': [
    require('@/assets/exercises/t-bar-row-1.png'),
    require('@/assets/exercises/t-bar-row-2.png'),
    require('@/assets/exercises/t-bar-row-3.png'),
  ],
  'hack-squat': [
    require('@/assets/exercises/hack-squat-1.png'),
    require('@/assets/exercises/hack-squat-2.png'),
    require('@/assets/exercises/hack-squat-3.png'),
  ],
  'bulgarian-split-squat': [
    require('@/assets/exercises/bulgarian-split-squat-1.png'),
    require('@/assets/exercises/bulgarian-split-squat-2.png'),
    require('@/assets/exercises/bulgarian-split-squat-3.png'),
  ],
  'preacher-curl': [
    require('@/assets/exercises/preacher-curl-1.png'),
    require('@/assets/exercises/preacher-curl-2.png'),
    require('@/assets/exercises/preacher-curl-3.png'),
  ],
  'barbell-spider-curl': [
    require('@/assets/exercises/barbell-spider-curl-1.png'),
    require('@/assets/exercises/barbell-spider-curl-2.png'),
    require('@/assets/exercises/barbell-spider-curl-3.png'),
  ],
  'incline-dumbbell-curl': [
    require('@/assets/exercises/incline-dumbbell-curl-1.png'),
    require('@/assets/exercises/incline-dumbbell-curl-2.png'),
    require('@/assets/exercises/incline-dumbbell-curl-3.png'),
  ],
  'tricep-pushdown': [
    require('@/assets/exercises/tricep-pushdown-1.png'),
    require('@/assets/exercises/tricep-pushdown-2.png'),
    require('@/assets/exercises/tricep-pushdown-3.png'),
  ],
  'overhead-tricep-extension': [
    require('@/assets/exercises/overhead-tricep-extension-1.png'),
    require('@/assets/exercises/overhead-tricep-extension-2.png'),
    require('@/assets/exercises/overhead-tricep-extension-3.png'),
  ],
  'cable-overhead-extension': [
    require('@/assets/exercises/cable-overhead-extension-1.png'),
    require('@/assets/exercises/cable-overhead-extension-2.png'),
    require('@/assets/exercises/cable-overhead-extension-3.png'),
  ],
  'dumbbell-kickback': [
    require('@/assets/exercises/dumbbell-kickback-1.png'),
    require('@/assets/exercises/dumbbell-kickback-2.png'),
    require('@/assets/exercises/dumbbell-kickback-3.png'),
  ],
  'pull-up': [
    require('@/assets/exercises/pull-up-1.png'),
    require('@/assets/exercises/pull-up-2.png'),
    require('@/assets/exercises/pull-up-3.png'),
  ],
  'goblet-squat': [
    require('@/assets/exercises/goblet-squat-1.png'),
    require('@/assets/exercises/goblet-squat-2.png'),
    require('@/assets/exercises/goblet-squat-3.png'),
  ],
  'dumbbell-romanian-deadlift': [
    require('@/assets/exercises/dumbbell-romanian-deadlift-1.png'),
    require('@/assets/exercises/dumbbell-romanian-deadlift-2.png'),
    require('@/assets/exercises/dumbbell-romanian-deadlift-3.png'),
  ],
  skullcrusher: [
    require('@/assets/exercises/skullcrusher-1.png'),
    require('@/assets/exercises/skullcrusher-2.png'),
    require('@/assets/exercises/skullcrusher-3.png'),
  ],
  // Home training (seed v19).
  'push-up': [
    require('@/assets/exercises/push-up-1.png'),
    require('@/assets/exercises/push-up-2.png'),
    require('@/assets/exercises/push-up-3.png'),
  ],
  'decline-push-up': [
    require('@/assets/exercises/decline-push-up-1.png'),
    require('@/assets/exercises/decline-push-up-2.png'),
    require('@/assets/exercises/decline-push-up-3.png'),
  ],
  'chin-up': [
    require('@/assets/exercises/chin-up-1.png'),
    require('@/assets/exercises/chin-up-2.png'),
    require('@/assets/exercises/chin-up-3.png'),
  ],
  'negative-pull-up': [
    require('@/assets/exercises/negative-pull-up-1.png'),
    require('@/assets/exercises/negative-pull-up-2.png'),
    require('@/assets/exercises/negative-pull-up-3.png'),
  ],
  'band-lat-pulldown': [
    require('@/assets/exercises/band-lat-pulldown-1.png'),
    require('@/assets/exercises/band-lat-pulldown-2.png'),
    require('@/assets/exercises/band-lat-pulldown-3.png'),
  ],
  'band-row': [
    require('@/assets/exercises/band-row-1.png'),
    require('@/assets/exercises/band-row-2.png'),
    require('@/assets/exercises/band-row-3.png'),
  ],
  'band-face-pull': [
    require('@/assets/exercises/band-face-pull-1.png'),
    require('@/assets/exercises/band-face-pull-2.png'),
    require('@/assets/exercises/band-face-pull-3.png'),
  ],
  'band-pull-apart': BAND_PULL_APART,
  'split-squat': [
    require('@/assets/exercises/split-squat-1.png'),
    require('@/assets/exercises/split-squat-2.png'),
    require('@/assets/exercises/split-squat-3.png'),
  ],
  'front-foot-elevated-split-squat': [
    require('@/assets/exercises/front-foot-elevated-split-squat-1.png'),
    require('@/assets/exercises/front-foot-elevated-split-squat-2.png'),
    require('@/assets/exercises/front-foot-elevated-split-squat-3.png'),
  ],
  'step-up': [
    require('@/assets/exercises/step-up-1.png'),
    require('@/assets/exercises/step-up-2.png'),
    require('@/assets/exercises/step-up-3.png'),
  ],
  'single-leg-romanian-deadlift': [
    require('@/assets/exercises/single-leg-romanian-deadlift-1.png'),
    require('@/assets/exercises/single-leg-romanian-deadlift-2.png'),
    require('@/assets/exercises/single-leg-romanian-deadlift-3.png'),
  ],
  'nordic-hamstring-curl': [
    require('@/assets/exercises/nordic-hamstring-curl-1.png'),
    require('@/assets/exercises/nordic-hamstring-curl-2.png'),
    require('@/assets/exercises/nordic-hamstring-curl-3.png'),
  ],
  'sissy-squat': [
    require('@/assets/exercises/sissy-squat-1.png'),
    require('@/assets/exercises/sissy-squat-2.png'),
    require('@/assets/exercises/sissy-squat-3.png'),
  ],
  'kettlebell-swing': [
    require('@/assets/exercises/kettlebell-swing-1.png'),
    require('@/assets/exercises/kettlebell-swing-2.png'),
    require('@/assets/exercises/kettlebell-swing-3.png'),
  ],
  'hanging-knee-raise': [
    require('@/assets/exercises/hanging-knee-raise-1.png'),
    require('@/assets/exercises/hanging-knee-raise-2.png'),
    require('@/assets/exercises/hanging-knee-raise-3.png'),
  ],
  'glute-bridge': GLUTE_BRIDGE,
} satisfies Record<VisualId, Frames>;

/** Warm-up step demos — same library and licence as the exercise frames. */
const WARMUP_FRAMES = {
  cycling: [
    require('@/assets/exercises/cycling-1.png'),
    require('@/assets/exercises/cycling-2.png'),
    require('@/assets/exercises/cycling-3.png'),
  ],
  'band-pull-apart': BAND_PULL_APART,
  'glute-bridge': GLUTE_BRIDGE,
  'dead-bug': [
    require('@/assets/exercises/dead-bug-1.png'),
    require('@/assets/exercises/dead-bug-2.png'),
    require('@/assets/exercises/dead-bug-3.png'),
  ],
  'scapular-push-up': [
    require('@/assets/exercises/scapular-push-up-1.png'),
    require('@/assets/exercises/scapular-push-up-2.png'),
    require('@/assets/exercises/scapular-push-up-3.png'),
  ],
  'bodyweight-squat': [
    require('@/assets/exercises/bodyweight-squat-1.png'),
    require('@/assets/exercises/bodyweight-squat-2.png'),
    require('@/assets/exercises/bodyweight-squat-3.png'),
  ],
  'cat-cow-stretch': [
    require('@/assets/exercises/cat-cow-stretch-1.png'),
    require('@/assets/exercises/cat-cow-stretch-2.png'),
    require('@/assets/exercises/cat-cow-stretch-3.png'),
  ],
  'kneeling-hip-flexor-stretch': [
    require('@/assets/exercises/kneeling-hip-flexor-stretch-1.png'),
    require('@/assets/exercises/kneeling-hip-flexor-stretch-2.png'),
    require('@/assets/exercises/kneeling-hip-flexor-stretch-3.png'),
  ],
  'hamstring-stretch': [
    require('@/assets/exercises/hamstring-stretch-1.png'),
    require('@/assets/exercises/hamstring-stretch-2.png'),
    require('@/assets/exercises/hamstring-stretch-3.png'),
  ],
  'doorway-chest-stretch': [
    require('@/assets/exercises/doorway-chest-stretch-1.png'),
    require('@/assets/exercises/doorway-chest-stretch-2.png'),
    require('@/assets/exercises/doorway-chest-stretch-3.png'),
  ],
  'wall-calf-stretch': [
    require('@/assets/exercises/wall-calf-stretch-1.png'),
    require('@/assets/exercises/wall-calf-stretch-2.png'),
    require('@/assets/exercises/wall-calf-stretch-3.png'),
  ],
} satisfies Record<WarmupVisualId, Frames>;

/** A pose reads as a position, not a flicker — slow enough to actually study. */
const FRAME_MS = 1500;
const BANNER_HEIGHT = 190;

const Pill = ({
  label,
  icon,
  onPress,
}: {
  label: string;
  icon: React.ReactNode;
  onPress: () => void;
}) => (
  <Pressable
    onPress={onPress}
    hitSlop={9}
    accessibilityRole="button"
    accessibilityLabel={label}
    className="flex-row items-center gap-1.5 rounded-full bg-ink-800/90 px-2.5 py-1.5"
  >
    {icon}
  </Pressable>
);

/**
 * Flip-book player for three pose frames, in movement order. White line art on
 * a constant-dark plate so it reads in both themes; swipe or pause to hold a
 * pose, expand for a full-screen look.
 */
const FramePlayer = ({
  frames,
  accessibilityLabel,
  height = BANNER_HEIGHT,
  autoplay = true,
}: {
  frames: Frames;
  accessibilityLabel: string;
  height?: number;
  autoplay?: boolean;
}) => {
  const t = useT();
  const { brand, muted } = useTheme();
  const [frame, setFrame] = useState(0);
  // RN state, not Reanimated: the flip-book ignores the system setting unless
  // asked. With reduce motion on it opens paused; Play still runs it.
  const reduced = useReducedMotion();
  const [paused, setPaused] = useState(!autoplay || reduced);
  const [expanded, setExpanded] = useState(false);
  const pager = useRef<ScrollView>(null);
  // Measured, not derived from `height`: the plate spans whatever width its parent gives it.
  const [pageWidth, setPageWidth] = useState(0);

  useEffect(() => {
    if (paused) return;
    const timer = setInterval(() => setFrame((f) => (f + 1) % 3), FRAME_MS);
    return () => clearInterval(timer);
  }, [paused]);

  // The pager follows the flip-book; a drag pauses it (the lifter took the wheel).
  useEffect(() => {
    if (pageWidth) pager.current?.scrollTo({ x: frame * pageWidth, animated: !paused });
  }, [frame, pageWidth, paused]);

  const onSettle = (x: number) => {
    if (!pageWidth) return;
    setFrame(Math.min(frames.length - 1, Math.max(0, Math.round(x / pageWidth))));
  };

  return (
    <View
      style={{ height }}
      className="overflow-hidden rounded-card bg-ink-950"
      onLayout={(e) => setPageWidth(e.nativeEvent.layout.width)}
    >
      <ScrollView
        ref={pager}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        overScrollMode="never"
        onScrollBeginDrag={() => setPaused(true)}
        onMomentumScrollEnd={(e) => onSettle(e.nativeEvent.contentOffset.x)}
        style={{ flex: 1 }}
      >
        {frames.map((source, i) => (
          <Image
            key={i}
            source={source}
            style={{ width: pageWidth, height }}
            resizeMode="contain"
            accessibilityLabel={accessibilityLabel}
          />
        ))}
      </ScrollView>

      <View className="absolute inset-x-0 bottom-0 flex-row items-center justify-between px-2 pb-2">
        <Pill
          label={paused ? t('training.artPlay') : t('training.artPause')}
          onPress={() => setPaused((p) => !p)}
          icon={
            paused ? (
              <PlaySolidIcon color={brand} size={14} />
            ) : (
              <PauseIcon color={muted} size={14} />
            )
          }
        />
        <View className="flex-row gap-1.5">
          {frames.map((_, i) => (
            <View
              key={i}
              className={['h-1.5 w-1.5 rounded-full', i === frame ? 'bg-brand' : 'bg-ink-700'].join(
                ' ',
              )}
            />
          ))}
        </View>
        <Pill
          label={t('training.artExpand')}
          onPress={() => setExpanded(true)}
          icon={<ExpandIcon color={muted} size={14} />}
        />
      </View>

      <Modal
        visible={expanded}
        transparent
        animationType="fade"
        onRequestClose={() => setExpanded(false)}
      >
        <Pressable
          onPress={() => setExpanded(false)}
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
          className="flex-1 items-center justify-center bg-ink-950/95 px-4"
        >
          <Image
            source={frames[frame]}
            style={{ width: '100%', height: '70%' }}
            resizeMode="contain"
          />
          <Text className="mt-4 text-center text-base font-sans-semibold text-ink-50">
            {accessibilityLabel}
          </Text>
          <Text className={`mt-1 ${META_TEXT}`}>{t('training.artClose')}</Text>
        </Pressable>
      </Modal>
    </View>
  );
};

export const ExerciseFrames = ({
  visualId,
  ...player
}: {
  visualId: VisualId;
  accessibilityLabel: string;
  height?: number;
  /** Off in a live session: a still pose is the quick reminder, and a looping
   * animation per card is render work the phone should spend on inputs. */
  autoplay?: boolean;
}) => <FramePlayer frames={EXERCISE_FRAMES[visualId]} {...player} />;

/**
 * One pose of an exercise as a still: the MIDDLE frame, the movement's moment
 * (the finish card's art; the session's still above it shows the first).
 */
export const exerciseStill = (visualId: VisualId): ImageSourcePropType =>
  EXERCISE_FRAMES[visualId][1];

/** A warm-up step's demo: the same player, sized to sit inside a step row. */
export const WarmupFrames = ({ visualId, label }: { visualId: WarmupVisualId; label: string }) => (
  <FramePlayer frames={WARMUP_FRAMES[visualId]} accessibilityLabel={label} height={150} />
);
