import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  KEYBOARD_HIDE_FALLBACK_MS,
  TAP_SLOP,
  afterKeyboard,
  makeTapAway,
  tapDismisses,
} from './keyboard-handoff';

/** A keyboard whose hide lands when the test says so. */
const keyboardUp = () => {
  let hide = () => {};
  const dismiss = vi.fn(
    () =>
      new Promise<void>((resolve) => {
        hide = resolve;
      }),
  );
  return { port: { isVisible: () => true, dismiss }, hide: () => hide() };
};

describe('afterKeyboard', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('runs at once when no keyboard is up, dismissing nothing', () => {
    const run = vi.fn();
    const dismiss = vi.fn(() => Promise.resolve());
    afterKeyboard(run, { isVisible: () => false, dismiss });
    expect(run).toHaveBeenCalledTimes(1);
    expect(dismiss).not.toHaveBeenCalled();
  });

  it('dismisses an open keyboard and runs on its hide, not before', async () => {
    const run = vi.fn();
    const kb = keyboardUp();
    afterKeyboard(run, kb.port);
    expect(kb.port.dismiss).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(100);
    expect(run).not.toHaveBeenCalled();
    kb.hide();
    await vi.advanceTimersByTimeAsync(0);
    expect(run).toHaveBeenCalledTimes(1);
    // The fallback never runs it a second time.
    await vi.advanceTimersByTimeAsync(KEYBOARD_HIDE_FALLBACK_MS);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('runs after the fallback when the hide never comes', async () => {
    const run = vi.fn();
    const kb = keyboardUp();
    afterKeyboard(run, kb.port);
    await vi.advanceTimersByTimeAsync(KEYBOARD_HIDE_FALLBACK_MS - 1);
    expect(run).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(run).toHaveBeenCalledTimes(1);
    kb.hide();
    await vi.advanceTimersByTimeAsync(0);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('drops a cancelled wait: neither the hide nor the fallback runs it', async () => {
    const run = vi.fn();
    const kb = keyboardUp();
    const cancel = afterKeyboard(run, kb.port);
    cancel();
    kb.hide();
    await vi.advanceTimersByTimeAsync(KEYBOARD_HIDE_FALLBACK_MS);
    expect(run).not.toHaveBeenCalled();
  });
});

describe('tapDismisses', () => {
  const at = { pageX: 100, pageY: 200 };
  it('dismisses an open keyboard on a tap outside a field', () => {
    expect(tapDismisses(at, { pageX: 100 + TAP_SLOP, pageY: 200 - TAP_SLOP }, false, true)).toBe(
      true,
    );
  });
  it('keeps it for a field or a control that works on the field', () => {
    expect(tapDismisses(at, at, true, true)).toBe(false);
  });
  it('keeps it for a drag, which is the lifter scrolling', () => {
    expect(tapDismisses(at, { pageX: 100, pageY: 200 + TAP_SLOP + 1 }, false, true)).toBe(false);
  });
  it('does nothing with no keyboard up', () => {
    expect(tapDismisses(at, at, false, false)).toBe(false);
  });
});

describe('makeTapAway', () => {
  const at = { pageX: 10, pageY: 10 };
  const setup = () => {
    const dismiss = vi.fn();
    return { dismiss, tap: makeTapAway({ isVisible: () => true, dismiss }) };
  };

  it('dismisses on the end of a tap that no field kept', () => {
    const { dismiss, tap } = setup();
    tap.onTouchStart(at);
    tap.onTouchEnd(at);
    expect(dismiss).toHaveBeenCalledTimes(1);
  });

  it('keeps the keyboard for the touch a field marked, and only that one', () => {
    const { dismiss, tap } = setup();
    // The field's own onTouchStart bubbles before the root's.
    tap.keep();
    tap.onTouchStart(at);
    tap.onTouchEnd(at);
    expect(dismiss).not.toHaveBeenCalled();
    tap.onTouchStart(at);
    tap.onTouchEnd(at);
    expect(dismiss).toHaveBeenCalledTimes(1);
  });

  it('dismisses nothing for a touch a scroll or a gesture took', () => {
    const { dismiss, tap } = setup();
    tap.onTouchStart(at);
    tap.onTouchCancel();
    tap.onTouchEnd(at);
    expect(dismiss).not.toHaveBeenCalled();
  });
});
