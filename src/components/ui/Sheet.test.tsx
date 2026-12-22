import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { useState } from 'react';
import { Dimensions, StyleSheet, Text } from 'react-native';
import {
  KeyboardController,
  useReanimatedKeyboardAnimation,
} from 'react-native-keyboard-controller';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ControlledInput, useSaveForm } from '@/components/form';
import { renderWithProviders } from '@/test/render';

import { ScrollArea } from './ScrollArea';
import { Sheet } from './Sheet';
import { SheetForm } from './SheetForm';
import { anySheetOpen } from './sheet-open';

jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default,
);
// The gesture handler's native module is not registered under Jest: its own
// mock stands in, for the build the package's `main` resolves to (its jestSetup
// does the same for every build).
jest.mock('react-native-gesture-handler/lib/commonjs/RNGestureHandlerModule', () =>
  jest.requireActual('react-native-gesture-handler/lib/commonjs/mocks/mocks'),
);
// The discard prompt's Discard is a HoldButton, which buzzes as it fires.
jest.mock('@/lib/haptics', () => ({ haptic: jest.fn() }));
// A form's save reports failures through telemetry, whose Sentry import starts
// a timer at load that keeps the Jest worker alive after the run.
jest.mock('@/lib/telemetry', () => ({ captureError: jest.fn() }));

type Host = {
  type: string;
  props: Record<string, unknown>;
  children: (Host | string)[];
};

/** A phone with a gesture bar: 34 dp of bottom safe area under every sheet. */
const BAR = 34;
const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 24, right: 0, bottom: BAR, left: 0 },
};

/** The whole screen: the larger of the window and the root view's frame (`Sheet`). */
const SCREEN = Math.max(Dimensions.get('window').height, METRICS.frame.height);

const open = (ui: React.ReactElement) =>
  renderWithProviders(<SafeAreaProvider initialMetrics={METRICS}>{ui}</SafeAreaProvider>);

const flat = (style: unknown) =>
  (StyleSheet.flatten(style as never) ?? {}) as Record<string, unknown>;

const hosts = (match: (node: Host) => boolean): Host[] =>
  screen.container.queryAll((n) => match(n as unknown as Host)) as unknown as Host[];

/** The sheet's own surface: the one box its keyboard-aware cap sizes. */
const sheetBox = () => {
  const [box] = hosts((n) => typeof flat(n.props.style).maxHeight === 'number');
  return flat(box.props.style);
};

const scroller = () => hosts((n) => n.type === 'RCTScrollView')[0];

/** The last thing in the list's content: the room a bleed adds after the rows. */
const contentEnd = () => {
  const content = scroller().children.find((c): c is Host => typeof c !== 'string');
  const last = content?.children.at(-1);
  return typeof last === 'string' || !last ? {} : flat(last.props.style);
};

const List = ({ beforeFooter = false }: { beforeFooter?: boolean }) => (
  <ScrollArea inSheet beforeFooter={beforeFooter}>
    <Text>Last row</Text>
  </ScrollArea>
);

describe('Sheet size', () => {
  // The session's "add exercise" sheet hosts a FlashList, which has no height
  // of its own: under a cap alone it opened as its title and search, no list.
  it('gives a fill sheet its whole stop as its height', async () => {
    await open(
      <Sheet visible onClose={jest.fn()} snapPoints={['92%']} fill>
        <Text>Body</Text>
      </Sheet>,
    );
    const box = sheetBox();
    expect(box.maxHeight).toBeGreaterThan(0);
    expect(box.height).toBe(box.maxHeight);
  });

  it('only caps a content sheet, so it hugs what it holds', async () => {
    await open(
      <Sheet visible onClose={jest.fn()}>
        <Text>Body</Text>
      </Sheet>,
    );
    expect(sheetBox().height).toBeUndefined();
    expect(sheetBox().minHeight).toBe(0);
  });

  // Owner's call, 2026-12-03: at full height the sheet is a screen of its own —
  // no space left at the top, square corners, its header below the status bar.
  it('takes the whole screen at the full stop, its header below the status bar', async () => {
    await open(
      <Sheet visible onClose={jest.fn()} snapPoints={['100%']} fill>
        <Text>Body</Text>
      </Sheet>,
    );
    const box = sheetBox();
    expect(box.height).toBe(SCREEN);
    expect(box.paddingTop).toBe(METRICS.insets.top);
    expect(box.borderTopLeftRadius).toBe(0);
    expect(box.borderTopRightRadius).toBe(0);
  });

  it('keeps its round corners and the status bar clear below the full stop', async () => {
    await open(
      <Sheet visible onClose={jest.fn()} snapPoints={['50%', '100%']}>
        <Text>Body</Text>
      </Sheet>,
    );
    const box = sheetBox();
    expect(box.maxHeight).toBe(Math.round(SCREEN / 2));
    expect(box.paddingTop).toBe(0);
    expect(box.borderTopLeftRadius).toBe(28);
  });
});

describe('Sheet bottom', () => {
  afterEach(() => {
    jest.mocked(useReanimatedKeyboardAnimation).mockReturnValue({
      height: { value: 0 },
      progress: { value: 0 },
    } as never);
  });

  // Stopped at the sheet's padding, every list faded out an inset-high band
  // above the sheet's real edge, the band bare under it (Selects, the effort
  // sheet, the forms).
  it('runs its last list through the bottom safe area, the last row padded clear of the bar', async () => {
    await open(
      <Sheet visible onClose={jest.fn()}>
        <List />
      </Sheet>,
    );
    expect(sheetBox().paddingBottom).toBe(BAR);
    expect(hosts((n) => flat(n.props.style).marginBottom === -BAR)).toHaveLength(1);
    expect(contentEnd()).toEqual({ height: BAR });
  });

  it('stops a list a footer follows above the safe area, as before', async () => {
    await open(
      <Sheet visible onClose={jest.fn()}>
        <List beforeFooter />
        <Text>Footer</Text>
      </Sheet>,
    );
    expect(hosts((n) => flat(n.props.style).marginBottom === -BAR)).toHaveLength(0);
    expect(contentEnd()).not.toEqual({ height: BAR });
  });

  it('keeps the bottom fade at the keyboard once the keyboard covers the safe area', async () => {
    // The sheet tucks its bottom padding behind the keyboard: a fade left at the
    // list's own bottom would sit under the keys and the list would be cut there.
    jest.mocked(useReanimatedKeyboardAnimation).mockReturnValue({
      height: { value: -300 },
      progress: { value: 1 },
    } as never);
    await open(
      <Sheet visible onClose={jest.fn()}>
        <List />
      </Sheet>,
    );
    await fireEvent(scroller() as never, 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 300 } },
    });
    await fireEvent(scroller() as never, 'contentSizeChange', 390, 900);
    const [fade] = hosts((n) => {
      const style = flat(n.props.style);
      return 'experimental_backgroundImage' in style && style.bottom === 0;
    });
    expect(flat(fade.props.style).transform).toEqual([{ translateY: -BAR }]);
  });
});

/** The sheet's own surface as a host, to report the height it took. */
const sheetHost = () => hosts((n) => typeof flat(n.props.style).maxHeight === 'number')[0];

/** The tap target behind the sheet, hidden from screen readers. */
const scrim = () =>
  hosts((n) => n.type === 'View' && n.props.importantForAccessibility === 'no-hide-descendants')[0];

/** The sheet lays out as tall as its first stop: its content runs past it. */
const overflow = async () => {
  await fireEvent(sheetHost() as never, 'layout', {
    nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 2000 } },
  });
};

describe('Sheet header', () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  // Owner's call, 2026-12-02: an X in the corner, not a grip to drag.
  it('closes from the X in its corner, after the fall', async () => {
    jest.useFakeTimers();
    const onClose = jest.fn();
    await open(
      <Sheet visible onClose={onClose}>
        <Text>Body</Text>
      </Sheet>,
    );
    // The X is the ONE "Close" a screen reader finds: the scrim behind is hidden from it.
    const closes = screen.getAllByRole('button', { name: 'Close' });
    expect(closes).toHaveLength(1);
    await fireEvent.press(closes[0] as never);
    // It plays the fall first, then hands the close to the parent.
    expect(onClose).not.toHaveBeenCalled();
    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('heads itself with its title, beside the X', async () => {
    await open(
      <Sheet visible onClose={jest.fn()} title="Sync">
        <Text>Body</Text>
      </Sheet>,
    );
    expect(screen.getByRole('header', { name: 'Sync' })).toBeTruthy();
  });

  // Owner's call, 2026-12-03: the weight sheet, content-sized, had no way to
  // full size. Every sheet whose content runs past its first stop can grow.
  it('offers the full stop to a content-sized sheet whose content runs past its cap', async () => {
    await open(
      <Sheet visible onClose={jest.fn()}>
        <Text>Body</Text>
      </Sheet>,
    );
    expect(screen.queryByRole('button', { name: 'Expand to full screen' })).toBeNull();
    await overflow();
    expect(screen.getByRole('button', { name: 'Expand to full screen' })).toBeTruthy();
  });

  it('offers the full stop to a single-stop sheet that overflows', async () => {
    await open(
      <Sheet visible onClose={jest.fn()} snapPoints={['80%']}>
        <Text>Body</Text>
      </Sheet>,
    );
    await overflow();
    expect(screen.getByRole('button', { name: 'Expand to full screen' })).toBeTruthy();
  });

  it('offers no toggle on a sheet already at the full screen', async () => {
    await open(
      <Sheet visible onClose={jest.fn()} snapPoints={['100%']}>
        <Text>Body</Text>
      </Sheet>,
    );
    await overflow();
    expect(screen.queryByRole('button', { name: 'Expand to full screen' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Collapse' })).toBeNull();
  });

  // The session's weight sheet: a lot of content opens as a screen of its own,
  // and its chevron takes it down to the first stop.
  it('opens an openFull sheet at full height once its content runs past the first stop', async () => {
    await open(
      <Sheet visible onClose={jest.fn()} snapPoints={['50%', '100%']} openFull>
        <Text>Body</Text>
      </Sheet>,
    );
    await overflow();
    expect(screen.getByRole('button', { name: 'Collapse' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Collapse' }));
    expect(screen.getByRole('button', { name: 'Expand to full screen' })).toBeTruthy();
  });

  it('keeps an openFull sheet small while its content fits the first stop', async () => {
    await open(
      <Sheet visible onClose={jest.fn()} snapPoints={['50%', '100%']} openFull>
        <Text>Body</Text>
      </Sheet>,
    );
    await fireEvent(sheetHost() as never, 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 200 } },
    });
    expect(screen.queryByRole('button', { name: 'Collapse' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Expand to full screen' })).toBeNull();
    expect(sheetBox().paddingTop).toBe(0);
  });

  // At the first stop the scrim shows and a tap on it closes; at full height
  // there is no scrim to see, so nothing there may close it: only the X.
  it('closes from a tap on the scrim at its first stop, never at full height', async () => {
    jest.useFakeTimers();
    const onClose = jest.fn();
    await open(
      <Sheet visible onClose={onClose} snapPoints={['50%', '100%']}>
        <Text>Body</Text>
      </Sheet>,
    );
    await overflow();
    await fireEvent.press(screen.getByRole('button', { name: 'Expand to full screen' }));
    await fireEvent.press(scrim() as never);
    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
    expect(onClose).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByRole('button', { name: 'Collapse' }));
    await fireEvent.press(scrim() as never);
    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  // A short list in a picker has nothing to grow into: the chevron would stretch nothing.
  it('offers the toggle only once the content runs past the first stop', async () => {
    await open(
      <Sheet visible onClose={jest.fn()} snapPoints={['50%', '100%']}>
        <Text>Body</Text>
      </Sheet>,
    );
    expect(screen.queryByRole('button', { name: 'Expand to full screen' })).toBeNull();
    await overflow();
    expect(screen.getByRole('button', { name: 'Expand to full screen' })).toBeTruthy();
  });

  // Where it lands is `computeStops` / `toggleTarget` (sheet-math.test.ts): the
  // mocked shared values here are fresh on every render, so the chevron's
  // direction is what this checks.
  it('points the chevron up to expand and down to collapse back', async () => {
    await open(
      <Sheet visible onClose={jest.fn()} snapPoints={['50%', '92%']}>
        <Text>Body</Text>
      </Sheet>,
    );
    await overflow();
    await fireEvent.press(screen.getByRole('button', { name: 'Expand to full screen' }));
    expect(screen.queryByRole('button', { name: 'Expand to full screen' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Collapse' }));
    expect(screen.getByRole('button', { name: 'Expand to full screen' })).toBeTruthy();
  });

  // The chevron belongs to one OPEN, like the latch: every open rises at the
  // first stop, so a sheet closed while expanded must not reopen saying "Collapse".
  it('points the chevron up again on the next open', async () => {
    jest.useFakeTimers();
    const ui = (visible: boolean) => (
      <SafeAreaProvider initialMetrics={METRICS}>
        <Sheet visible={visible} onClose={() => {}} snapPoints={['50%', '92%']}>
          <Text>Body</Text>
        </Sheet>
      </SafeAreaProvider>
    );
    const { rerender } = await renderWithProviders(ui(true));
    await overflow();
    await fireEvent.press(screen.getByRole('button', { name: 'Expand to full screen' }));
    expect(screen.getByRole('button', { name: 'Collapse' })).toBeTruthy();

    await rerender(ui(false));
    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
    await rerender(ui(true));
    await overflow();
    expect(screen.getByRole('button', { name: 'Expand to full screen' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Collapse' })).toBeNull();
  });

  it('never grows when it is not expandable', async () => {
    await open(
      <Sheet visible onClose={jest.fn()} snapPoints={['50%', '92%']} expandable={false}>
        <Text>Body</Text>
      </Sheet>,
    );
    await overflow();
    expect(screen.queryByRole('button', { name: 'Expand to full screen' })).toBeNull();
  });
});

describe('Sheet and the keyboard of the screen behind it', () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  // The screen behind stands back from the keyboard while this count is up: a
  // hold that never let go would leave every screen deaf to its own keyboard.
  it('holds the count until its fall ends, and lets go when unmounted mid-fall', async () => {
    jest.useFakeTimers();
    const ui = (visible: boolean) => (
      <Sheet visible={visible} onClose={() => {}}>
        <Text>Body</Text>
      </Sheet>
    );
    const { rerender, unmount } = await open(ui(true));
    expect(anySheetOpen()).toBe(true);
    await rerender(<SafeAreaProvider initialMetrics={METRICS}>{ui(false)}</SafeAreaProvider>);
    // Still falling: the sheet is on screen until the fall ends.
    expect(anySheetOpen()).toBe(true);
    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
    expect(anySheetOpen()).toBe(false);

    await rerender(<SafeAreaProvider initialMetrics={METRICS}>{ui(true)}</SafeAreaProvider>);
    await rerender(<SafeAreaProvider initialMetrics={METRICS}>{ui(false)}</SafeAreaProvider>);
    expect(anySheetOpen()).toBe(true);
    await unmount();
    expect(anySheetOpen()).toBe(false);
  });
});

/** Plays out timers the sheet runs: its fall, a held Discard. */
const elapse = async (ms = 2000) => {
  await act(async () => {
    jest.advanceTimersByTime(ms);
  });
};

/** A held button, held to the end: the prompt's Discard. */
const hold = async (name: string) => {
  await fireEvent(screen.getByRole('button', { name }), 'pressIn');
  await elapse();
};

// Owner's call, 2026-12-10: Apply and Cancel move to the header, which never
// scrolls away, as a ✓ and an X.
describe('Sheet header actions', () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it('ends its header in the ✓ and leads with the X as the Cancel', async () => {
    const onApply = jest.fn();
    await open(
      <Sheet visible onClose={jest.fn()} title="Weigh-in" onApply={onApply} applyLabel="Save">
        <Text>Body</Text>
      </Sheet>,
    );
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Close' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(onApply).toHaveBeenCalledTimes(1);
  });

  // Owner's request, 2026-12-21: a sheet used one-handed between sets keeps its
  // ✓ where the thumb is — one round button, never a bar, and never a second ✓.
  it('lifts the ✓ to the thumb corner, clear of the safe area, the X alone in the header', async () => {
    const onApply = jest.fn();
    await open(
      <Sheet
        visible
        onClose={jest.fn()}
        title="Load"
        onApply={onApply}
        applyLabel="Use this weight"
        applyAt="thumb"
      >
        <List />
      </Sheet>,
    );
    const [apply, ...more] = screen.getAllByRole('button', { name: 'Use this weight' });
    expect(more).toHaveLength(0);
    const style = flat(apply.props.style);
    expect(style).toMatchObject({ position: 'absolute', width: 56, height: 56 });
    expect(style.bottom).toBeGreaterThan(BAR);
    // The X is the Cancel, in the corner; the last row scrolls clear of the ✓.
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeTruthy();
    expect(contentEnd().height).toBeGreaterThan(BAR + 56);
    await fireEvent.press(apply);
    expect(onApply).toHaveBeenCalledTimes(1);
  });

  it('keeps the thumb ✓ shut and dimmed while there is nothing to apply', async () => {
    const onApply = jest.fn();
    await open(
      <Sheet
        visible
        onClose={jest.fn()}
        onApply={onApply}
        applyLabel="Save"
        applyAt="thumb"
        applyDisabled
      >
        <Text>Body</Text>
      </Sheet>,
    );
    const save = screen.getByRole('button', { name: 'Save' });
    expect(save.props.accessibilityState).toMatchObject({ disabled: true });
    await fireEvent.press(save);
    expect(onApply).not.toHaveBeenCalled();
  });

  it('keeps the ✓ shut while there is nothing to apply', async () => {
    const onApply = jest.fn();
    await open(
      <Sheet visible onClose={jest.fn()} onApply={onApply} applyLabel="Save" applyDisabled>
        <Text>Body</Text>
      </Sheet>,
    );
    const save = screen.getByRole('button', { name: 'Save' });
    expect(save.props.accessibilityState).toMatchObject({ disabled: true });
    await fireEvent.press(save);
    expect(onApply).not.toHaveBeenCalled();
  });

  // The sheet stays pressable through its fall: a second tap there applied twice.
  it('applies once from a double tap, the second landing in the fall', async () => {
    jest.useFakeTimers();
    const onApply = jest.fn();
    const Host = () => {
      const [visible, setVisible] = useState(true);
      return (
        <Sheet
          visible={visible}
          onClose={() => {}}
          onApply={() => {
            onApply();
            setVisible(false);
          }}
          applyLabel="Apply"
        >
          <Text>Body</Text>
        </Sheet>
      );
    };
    await open(<Host />);
    const ok = screen.getByRole('button', { name: 'Apply' });
    await fireEvent.press(ok);
    await fireEvent.press(ok);
    expect(onApply).toHaveBeenCalledTimes(1);
  });

  // A sheet's form lives inside it: its Save reaches the header through SheetForm,
  // and goes through the form's own gate — valid and changed, one write per press.
  it("takes a form's Save from its SheetForm, shut until the form can save, writing once", async () => {
    const onSave = jest.fn();
    const Form = () => {
      const form = useSaveForm<{ kg: string }>({
        kind: 'create',
        defaultValues: { kg: '' },
        onSave: (v) => {
          onSave(v);
        },
      });
      return (
        <SheetForm
          onApply={() => form.submit()}
          applyLabel="Save"
          applyDisabled={!form.canSave}
          dirty={form.isDirty}
        >
          <ControlledInput
            control={form.control}
            name="kg"
            rules={{ validate: (v) => v.trim() !== '' }}
            label="Weight"
          />
        </SheetForm>
      );
    };
    await open(
      <Sheet visible onClose={jest.fn()} title="Weigh-in">
        <Form />
      </Sheet>,
    );
    expect(screen.getByRole('button', { name: 'Save' }).props.accessibilityState).toMatchObject({
      disabled: true,
    });
    await fireEvent.changeText(screen.getByLabelText('Weight'), '80');
    const save = screen.getByRole('button', { name: 'Save' });
    expect(save.props.accessibilityState).toMatchObject({ disabled: false });
    await fireEvent.press(save);
    await fireEvent.press(save);
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenCalledWith({ kg: '80' });
  });

  it('asks before the X discards unsaved changes, and Cancel keeps them', async () => {
    jest.useFakeTimers();
    const onClose = jest.fn();
    await open(
      <Sheet visible onClose={onClose} dirty>
        <Text>Body</Text>
      </Sheet>,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Close' }));
    await elapse();
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('header', { name: 'Unsaved changes' })).toBeTruthy();
    // Nothing to save while the ✓ is shut or absent: only Discard or Cancel.
    expect(screen.queryByRole('button', { name: 'Save and leave' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('header', { name: 'Unsaved changes' })).toBeNull();
    await elapse();
    expect(onClose).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByRole('button', { name: 'Close' }));
    await hold('Discard');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('asks from a tap on the scrim too, and saves and leaves from the prompt', async () => {
    const onApply = jest.fn();
    await open(
      <Sheet visible onClose={jest.fn()} onApply={onApply} applyLabel="Save" dirty>
        <Text>Body</Text>
      </Sheet>,
    );
    await fireEvent.press(scrim() as never);
    expect(screen.getByRole('header', { name: 'Unsaved changes' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Save and leave' }));
    expect(onApply).toHaveBeenCalledTimes(1);
  });

  it('closes at once when nothing is unsaved', async () => {
    jest.useFakeTimers();
    const onClose = jest.fn();
    await open(
      <Sheet visible onClose={onClose} onApply={jest.fn()} applyLabel="Save">
        <Text>Body</Text>
      </Sheet>,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));
    await elapse();
    expect(screen.queryByRole('header', { name: 'Unsaved changes' })).toBeNull();
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

// Owner's report, 2026-12-21: the session's ✓ with a set field focused opened
// the effort sheet while the keyboard was still hiding, and the sheet, which
// rides the keyboard, sank mid-rise.
describe('Sheet and a keyboard already up', () => {
  /** The sheet's Modal: whether it is presented. */
  const modalShown = () => {
    const [modal] = hosts((n) => n.props.statusBarTranslucent === true);
    return modal?.props.visible === true;
  };
  afterEach(() => {
    jest.mocked(KeyboardController.dismiss).mockClear();
    jest.mocked(KeyboardController.isVisible).mockReturnValue(false);
    jest.mocked(KeyboardController.dismiss).mockReturnValue(Promise.resolve());
  });

  it('dismisses the keyboard and rises only once it has hidden', async () => {
    let hide = () => {};
    jest.mocked(KeyboardController.isVisible).mockReturnValue(true);
    jest.mocked(KeyboardController.dismiss).mockReturnValue(
      new Promise<void>((resolve) => {
        hide = resolve;
      }),
    );
    const Host = () => {
      const [visible, setVisible] = useState(false);
      return (
        <>
          <Text onPress={() => setVisible(true)}>Log set</Text>
          <Sheet visible={visible} onClose={() => setVisible(false)}>
            <Text>Effort</Text>
          </Sheet>
        </>
      );
    };
    await open(<Host />);
    await fireEvent.press(screen.getByText('Log set'));
    expect(KeyboardController.dismiss).toHaveBeenCalled();
    expect(modalShown()).toBe(false);
    await act(async () => {
      hide();
    });
    expect(modalShown()).toBe(true);
  });

  it('opens at once when no keyboard is up', async () => {
    await open(
      <Sheet visible onClose={() => {}}>
        <Text>Effort</Text>
      </Sheet>,
    );
    expect(modalShown()).toBe(true);
    expect(KeyboardController.dismiss).not.toHaveBeenCalled();
  });
});
