import type { GestureResponderEvent, NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import { withTiming, type SharedValue } from 'react-native-reanimated';

import {
  ARM_MS,
  INITIAL_PULL,
  isLive,
  reducePullHold,
  SHOW_MS,
  STALE_MS,
  type PullHold,
  type PullHoldEvent,
} from './pull-hold';

/** How fast the indicator and its two words come and go: a blink, no spring. */
const FADE = { duration: 120 };

type Scroll = NativeSyntheticEvent<NativeScrollEvent>;

/**
 * Drives the pure `reducePullHold` from the scroll view's drag events and its
 * raw touches, and paints the indicator (`PullIndicator`): a module-scope
 * factory, so the shared-value writes and the mutable bookkeeping stay out of
 * render (the same shape as `scroll-edge` and the toast's controller). The
 * handlers are created once and passed straight to the scroll view, so a
 * re-render never re-creates them; every scroll event is forwarded on (the top
 * bar's divider reads it too). `shown` and `armed` run 0…1; `onArmed` plays
 * the cue as the pull arms. `dispose` stops its timers when the screen
 * unmounts, so a pull under way never arms (and buzzes) for a screen that is gone.
 *
 * `touch` goes on the scroll view as it is (`{...pull.touch}`): touch events
 * only listen, so they never take a drag from the scroll view or a strip in it
 * (a gesture detector on the scroll view, a `Gesture.Native` + `Pan` wrapper,
 * stole its touches and nothing scrolled: never put one there). Once a finger's pull is under way it also asks to be the touch's
 * responder, so a card it began on is not pressed as well when it is let go.
 */
export const makePullHoldController = (
  shown: SharedValue<number>,
  armed: SharedValue<number>,
  forward: (e: Scroll) => void,
  onArmed: () => void,
) => {
  let state: PullHold = INITIAL_PULL;
  let fire: () => void = () => {};
  let enabled = false;
  let timers: ReturnType<typeof setTimeout>[] = [];
  // Where the content stands, from its last scroll event: a finger that goes
  // down is at the top only if the page is. No event yet is the top.
  let offset = 0;

  const stopTimers = () => {
    for (const t of timers) clearTimeout(t);
    timers = [];
  };

  const apply = (e: PullHoldEvent) => {
    if (!enabled) return;
    const was = state;
    const next = reducePullHold(was, e);
    const released = next.phase === 'released';
    state = released ? INITIAL_PULL : next;

    if (e.type === 'beginDrag') {
      // A drag: the indicator comes up after a scroll's first instant, the
      // time-armed pull arms after `ARM_MS`, and a drag whose end never comes is let go.
      stopTimers();
      if (state.phase === 'pulling') {
        timers = [
          setTimeout(() => apply({ type: 'show' }), SHOW_MS),
          setTimeout(() => apply({ type: 'arm' }), ARM_MS),
          setTimeout(() => apply({ type: 'cancel' }), STALE_MS),
        ];
      }
    } else if (state.source === 'finger' && isLive(state) && !isLive(was)) {
      // A finger's pull arms by its travel: only its lost end needs a timer.
      stopTimers();
      timers = [setTimeout(() => apply({ type: 'cancel' }), STALE_MS)];
    }
    if (state.phase === 'idle') stopTimers();

    if (state.shown !== was.shown) shown.value = withTiming(state.shown ? 1 : 0, FADE);
    const isArmed = state.phase === 'armed';
    if (isArmed !== (was.phase === 'armed')) {
      armed.value = withTiming(isArmed ? 1 : 0, FADE);
      if (isArmed) onArmed();
    }
    if (released) fire();
  };

  const at = (e: Scroll) => {
    offset = e.nativeEvent.contentOffset.y;
    return offset;
  };
  const finger = (e: GestureResponderEvent) => ({
    x: e.nativeEvent.pageX,
    y: e.nativeEvent.pageY,
    fingers: e.nativeEvent.touches.length,
  });

  return {
    /** Point the controller at the current handler; `undefined` switches it off. */
    configure: (onFire: (() => void) | undefined) => {
      enabled = !!onFire;
      fire = onFire ?? (() => {});
    },
    onScroll: (e: Scroll) => {
      forward(e);
      apply({ type: 'scroll', y: at(e) });
    },
    onScrollBeginDrag: (e: Scroll) => {
      apply({ type: 'beginDrag', y: at(e) });
    },
    onScrollEndDrag: (e: Scroll) => {
      at(e);
      apply({ type: 'endDrag' });
    },
    touch: {
      onTouchStart: (e: GestureResponderEvent) => {
        apply({ type: 'touchStart', ...finger(e), offset });
      },
      onTouchMove: (e: GestureResponderEvent) => {
        apply({ type: 'touchMove', ...finger(e) });
      },
      onTouchEnd: () => {
        apply({ type: 'touchEnd' });
      },
      onTouchCancel: () => {
        apply({ type: 'touchCancel' });
      },
      onMoveShouldSetResponderCapture: () => enabled && state.source === 'finger' && isLive(state),
    },
    /** The screen is gone: drop the pull under way and its timers. */
    dispose: () => {
      stopTimers();
      state = INITIAL_PULL;
    },
  };
};
