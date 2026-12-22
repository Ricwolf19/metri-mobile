import { useEffect, useState } from 'react';
import { KeyboardController } from 'react-native-keyboard-controller';

import { afterKeyboard } from './keyboard-handoff';

/**
 * An overlay's `visible`, held back while a keyboard that was up when it was
 * asked for hides (`afterKeyboard`, owner's report 2026-12-21): the overlay
 * then rises on a still screen instead of riding a falling keyboard. False
 * the moment `visible` is; a close while it waits drops the open.
 */
export const usePresentAfterKeyboard = (visible: boolean): boolean => {
  const [seen, setSeen] = useState(visible);
  const [held, setHeld] = useState(() => visible && KeyboardController.isVisible());
  // Derived during render from the flip (no effect sets it): the frame that
  // asks is the frame that decides. The value returned is the decided one even
  // in this pass, which React re-runs: the overlay's own flip logic reads it
  // before the re-run, and a stale `false` there opened it for a frame.
  let holding = held;
  if (visible !== seen) {
    holding = visible && KeyboardController.isVisible();
    setSeen(visible);
    setHeld(holding);
  }
  useEffect(() => {
    if (!held) return;
    return afterKeyboard(() => setHeld(false), KeyboardController);
  }, [held]);
  return visible && !holding;
};
