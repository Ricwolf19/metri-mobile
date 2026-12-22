import { useState, type Component } from 'react';
import {
  cancelAnimation,
  Easing,
  ReduceMotion,
  scrollTo,
  useAnimatedReaction,
  useSharedValue,
  withTiming,
  type AnimatedRef,
  type SharedValue,
} from 'react-native-reanimated';

/** How long a strip glides to a followed item: Android's own smooth scroll. */
const GLIDE_MS = 250;

/** Both moves' ease-out: a flick's deceleration too, so it leaves at the finger's speed (`fling-glide.ts`). */
const EASE_OUT = Easing.out(Easing.cubic);

const GLIDE = { duration: GLIDE_MS, easing: EASE_OUT };

/**
 * The glide's two moves. A module-scope factory, so the shared-value writes
 * stay out of render (the React Compiler only sees a stable object coming out
 * of `useState`), as `scroll-edge` keeps its own.
 */
const makeScrollGlide = (glide: SharedValue<number>) => ({
  /** Glide from `from` (where the strip stands now) to `to`, both sideways offsets. */
  glideTo: (from: number, to: number) => {
    cancelAnimation(glide);
    glide.value = from;
    glide.value = withTiming(to, GLIDE);
  },
  /**
   * A flick let go (`flingGlide`'s target and duration): glide on from the
   * release, decelerating to rest. A worklet, started from the scroll
   * handler's end of the drag on the UI thread; its first frame's instant
   * scroll also ends any native fling, so the two never run at once. Under
   * reduced motion it lands at once (`ReduceMotion.System`).
   */
  flingTo: (from: number, to: number, duration: number) => {
    'worklet';
    cancelAnimation(glide);
    glide.value = from;
    glide.value = withTiming(to, {
      duration,
      easing: EASE_OUT,
      reduceMotion: ReduceMotion.System,
    });
  },
  /** A finger took the strip (`onScrollBeginDrag`): the glide lets it go where it is. */
  stop: () => {
    'worklet';
    cancelAnimation(glide);
  },
});

type ScrollGlide = ReturnType<typeof makeScrollGlide>;

/**
 * A sideways strip's glide to a followed item, stepped a frame at a time on
 * the UI thread — never the scroll view's own animated scroll (owner's report,
 * 2026-12-10): Android reports that one as momentum, and while momentum runs a
 * React Native scroll view takes every touch on its items, so a chip tapped as
 * its strip slid only stopped the strip. Each frame is an instant `scrollTo`,
 * which reports a plain scroll. `ScrollRow`'s `focusX` and the session's chip
 * strip follow their focus through it; a strip under reduced motion jumps on
 * its own instead (an instant scroll is no glide).
 */
export const useScrollGlide = <T extends Component>(ref: AnimatedRef<T>): ScrollGlide => {
  // Where the glide stands, NaN at rest: nothing scrolls until the first glide.
  const glide = useSharedValue(Number.NaN);
  const [handle] = useState(() => makeScrollGlide(glide));
  useAnimatedReaction(
    () => glide.value,
    (x, was) => {
      if (Number.isNaN(x) || x === was) return;
      scrollTo(ref, x, 0, false);
    },
  );
  return handle;
};
