/**
 * The keyboard's hand-off to whatever the lifter taps next (owner's report
 * 2026-12-21). Pure — no React Native — so both rules are unit-tested with fake
 * timers (`keyboard-handoff.test.ts`); `usePresentAfterKeyboard` and
 * `KeyboardTapAway` bind them to keyboard-controller.
 *
 * 1. An overlay asked for while the keyboard is up presents once it has HIDDEN
 *    (`afterKeyboard`): the session's ✓ opened the effort sheet in the same
 *    moment the keyboard started to fall, and the sheet, which rides the
 *    keyboard, rose and sank with it at once.
 * 2. A tap anywhere outside a field dismisses the keyboard as that tap does its
 *    own job (`makeTapAway`): the scrollers keep taps for their controls
 *    (`keyboardShouldPersistTaps="handled"`), so the keyboard stayed up until
 *    another field was focused.
 */

/** What `afterKeyboard` needs of keyboard-controller's `KeyboardController`. */
export type KeyboardPort = {
  isVisible: () => boolean;
  /** Resolves on the keyboard's `didHide`. */
  dismiss: () => Promise<void>;
};

/**
 * How long an overlay waits for a `didHide` that never comes (an event lost to
 * a Modal attaching, a keyboard the OS keeps up): a fallback, never the
 * mechanism — the platforms' hide runs about 250 ms.
 */
export const KEYBOARD_HIDE_FALLBACK_MS = 450;

/**
 * Runs `run` once the keyboard is down: at once when none is up, else after
 * dismissing it, on its hide or after the fallback, whichever comes first. The
 * returned cancel drops a run still waiting (the overlay was closed meanwhile).
 */
export const afterKeyboard = (
  run: () => void,
  keyboard: KeyboardPort,
  fallbackMs = KEYBOARD_HIDE_FALLBACK_MS,
): (() => void) => {
  if (!keyboard.isVisible()) {
    run();
    return () => {};
  }
  let settled = false;
  const finish = () => {
    if (settled) return;
    settled = true;
    clearTimeout(timer);
    run();
  };
  const timer = setTimeout(finish, fallbackMs);
  keyboard.dismiss().then(finish, finish);
  return () => {
    settled = true;
    clearTimeout(timer);
  };
};

/** A tap moves less than this from where it landed (dp); further is a drag, which keeps the keyboard. */
export const TAP_SLOP = 10;

type Point = { pageX: number; pageY: number };

/**
 * Whether a touch that ended here dismisses the keyboard: up, not on a field
 * or a control that works on the field being typed in (`kept`), and a tap, not
 * a drag — a page dragged with the keyboard up is the lifter's
 * (`useKeyboardTakeover`), and the keyboard stays for it.
 */
export const tapDismisses = (
  start: Point,
  end: Point,
  kept: boolean,
  keyboardUp: boolean,
): boolean =>
  keyboardUp &&
  !kept &&
  Math.abs(end.pageX - start.pageX) <= TAP_SLOP &&
  Math.abs(end.pageY - start.pageY) <= TAP_SLOP;

/**
 * The root's touch handlers for rule 2. A field's box and the controls that
 * work on the focused field call `keep()` from their own `onTouchStart`, which
 * bubbles before the root's: that touch leaves the keyboard alone. A touch a
 * gesture or a scroll took (`onTouchCancel`) dismisses nothing.
 */
export const makeTapAway = (keyboard: { isVisible: () => boolean; dismiss: () => void }) => {
  let keepRequested = false;
  let touch: (Point & { kept: boolean }) | null = null;
  return {
    keep: () => {
      keepRequested = true;
    },
    onTouchStart: (point: Point) => {
      touch = { pageX: point.pageX, pageY: point.pageY, kept: keepRequested };
      keepRequested = false;
    },
    onTouchEnd: (point: Point) => {
      const started = touch;
      touch = null;
      if (started && tapDismisses(started, point, started.kept, keyboard.isVisible())) {
        keyboard.dismiss();
      }
    },
    onTouchCancel: () => {
      touch = null;
      keepRequested = false;
    },
  };
};
