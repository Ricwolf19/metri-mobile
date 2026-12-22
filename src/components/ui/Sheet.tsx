import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Modal, Pressable, Text, View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import { useReanimatedKeyboardAnimation } from 'react-native-keyboard-controller';
import Animated, {
  Easing,
  interpolateColor,
  runOnJS,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaFrame, useSafeAreaInsets } from 'react-native-safe-area-context';

import { CheckIcon, ChevronDownIcon, ChevronUpIcon, XIcon } from '@/components/icons';
import { useT } from '@/i18n';
import { useTheme } from '@/theme/theme-context';
import { tokenHex } from '@/theme/tokens';

import { SHEET_GUTTER, TIGHT_GUTTER } from './gutter';
import { DialogView, type DialogOptions } from './DialogView';
import { IconButton } from './IconButton';
import { Scrim } from './Scrim';
import { SheetBottomProvider } from './sheet-bottom';
import { SheetHeaderContext, useSheetHeaderHost, type SheetHeaderProps } from './sheet-header';
import { holdSheetOpen } from './sheet-open';
import { usePresentAfterKeyboard } from './usePresentAfterKeyboard';
import {
  FLING_VELOCITY,
  SHEET_RADIUS,
  atFullStop,
  ceilingOf,
  computeStops,
  isExpanded,
  keyboardCover,
  keyboardLift,
  restStop,
  scrimOpacity,
  screenShare,
  sheetSize,
  sheetTranslate,
  toggleTarget,
  type Bounds,
  type SheetFrame,
} from './sheet-math';
import { OnSurface } from './surface';
import { CONTROL_FONT_SCALE, LEAD_TEXT } from './typography';

type Props = SheetHeaderProps & {
  visible: boolean;
  onClose: () => void;
  /**
   * A `<ScrollArea inSheet>` (or any flex view). As the last child it runs
   * through the sheet's bottom safe-area padding to the physical edge
   * (`sheet-bottom.tsx`).
   */
  children: React.ReactNode;
  /**
   * Explicit height stops as screen percentages, e.g. `['55%', '100%']`. Omit
   * for the default: the sheet takes its CONTENT's height, up to nearly the
   * full screen (`FIT_CAP`). A stop that reaches the status bar is the full
   * stop: the whole screen.
   */
  snapPoints?: string[];
  /**
   * Whether the sheet may grow past its first stop once its content runs past
   * it (on by default, for every sheet: the header's chevron then takes it to
   * FULL height — the whole screen — and back). `false` keeps it at its first
   * stop whatever it holds.
   */
  expandable?: boolean;
  /**
   * Rise at FULL height when the content cannot fit the first stop, instead of
   * at the first stop: a form with a lot in it opens as a screen of its own
   * (the session's weight sheet), and its chevron takes it down to the first
   * stop. Content that fits the first stop still opens small, with no chevron.
   */
  openFull?: boolean;
  /**
   * Take the stop's whole height instead of hugging the content, for a body
   * with no height of its own: a virtualized list (`ExerciseList inSheet`)
   * fills the room it is given and got none in a content-sized sheet, so the
   * sheet opened as its title and search alone. Its body fills it (`flex: 1`);
   * the keyboard still shrinks it. Set once per sheet, never toggled.
   */
  fill?: boolean;
  /**
   * What the sheet is for, a sentence under its title in the lead's size and
   * ink (callers hand-rolled it, each its own way). It scrolls nowhere: keep it
   * to a line or two.
   */
  lead?: string;
};

/** Stops for option pickers (Select, TagPicker): half the screen, and the full
 * screen from the header's chevron when the list is longer — a list scrolls,
 * so it never needs to open at full height the way a form with buttons does. */
export const PICKER_STOPS = ['50%', '100%'];
const RISE_MS = 200;
const FALL_MS = 160;
const SNAP_MS = 200;
const SCRIM_OPACITY = 0.6;
/** Dragging further than this share of the sheet below its smallest stop closes it. */
const CLOSE_RATIO = 0.25;
const EASE_OUT = Easing.out(Easing.cubic);
/** The header's glyphs, as the top bar's (`explore.tsx`, `docs/[id].tsx`). */
const GLYPH = tokenHex('--ink-100');
/** The hairline over a sheet's rounded top, and the surface it fades into at full height. */
const EDGE = tokenHex('--ink-700');
const SURFACE = tokenHex('--ink-900');

/**
 * The thumb ✓ (`applyAt: 'thumb'`): a 56 dp lime disc — past the 44 dp floor,
 * a size a thumb finds without looking — sitting this far in from the sheet's
 * right edge and above its bottom safe area (or the keyboard, which covers
 * that strip). Never a full-width bar (owner's call, 2026-12-21: the old Apply
 * and Cancel bars took a screen's worth of room).
 */
const THUMB_APPLY_SIZE = 56;
const THUMB_APPLY_MARGIN = 16;
/** What a body keeps after its last row so it scrolls clear of the thumb ✓ (`endRoom`). */
const THUMB_APPLY_ROOM = THUMB_APPLY_SIZE + THUMB_APPLY_MARGIN;

// Shared-value writes stay in module-scope factories (AGENTS.md#architecture-invariants).
// `limit` is the sheet's MAX height: short content renders shorter than it and the
// sheet hugs the content; long content is clamped to it and scrolls. `stretch`
// (0 hugs … 1 fills) takes the limit as the height once the content overflowed
// the first stop. `shown` is the rise/fall (0 closed … 1 open) and `drag` the
// pull below the smallest stop.
const makeController = (
  limit: SharedValue<number>,
  shown: SharedValue<number>,
  drag: SharedValue<number>,
  stretch: SharedValue<number>,
  bounds: SharedValue<Bounds>,
  sheetHeight: SharedValue<number>,
) => {
  let closing = false;
  /** When the running fall comes to rest, so a second close path waits it out. */
  let restsAt = 0;
  let onClose = () => {};
  /** Asks before a hand-made close while the body holds unsaved changes; null lets it close. */
  let guard: (() => void) | null = null;
  /** Told where a resize lands (the chevron, or a drag on the header), so the chevron points the right way. */
  let onResize = (_expanded: boolean) => {};
  // Every close path ends here: `shown` rests at 0, so the next mount's first
  // frame is below the edge.
  const fall = () => {
    closing = true;
    restsAt = Date.now() + FALL_MS;
    shown.value = withTiming(0, { duration: FALL_MS, easing: Easing.in(Easing.quad) });
  };
  const afterFall = (done: () => void) => setTimeout(done, Math.max(0, restsAt - Date.now()));
  const close = () => {
    if (closing) return;
    fall();
    afterFall(onClose);
  };
  return {
    setOnClose: (next: () => void) => {
      onClose = next;
    },
    setOnResize: (next: (expanded: boolean) => void) => {
      onResize = next;
    },
    setGuard: (next: (() => void) | null) => {
      guard = next;
    },
    /** A resize came to rest: the pan reports here through `runOnJS`. */
    resized: (expanded: boolean) => {
      onResize(expanded);
    },
    setBounds: (next: Bounds) => {
      const prev = bounds.value;
      bounds.value = next;
      // The screen's height moved (rotation, a frame that landed late): a sheet
      // at the full stop stays at it rather than leaving a strip above.
      if (prev.full !== next.full && limit.value >= prev.full - 0.5) limit.value = next.full;
    },
    /** onLayout: the height the sheet actually took, for the close-drag maths. */
    setSheetHeight: (next: number) => {
      sheetHeight.value = next;
    },
    /**
     * The content ran past the first stop: from now on the sheet takes its stop
     * as its height. At the first stop that changes nothing (the content is
     * clamped there already); an `openFull` sheet grows to the whole screen.
     */
    stretch: () => {
      stretch.value = withTiming(1, { duration: SNAP_MS, easing: EASE_OUT });
    },
    /** Called when the Modal mounts: start below the edge, rise into place. */
    enter: (fill: boolean) => {
      closing = false;
      limit.value = bounds.value.open;
      drag.value = 0;
      stretch.value = fill ? 1 : 0;
      shown.value = 0;
      shown.value = withTiming(1, { duration: RISE_MS, easing: EASE_OUT });
    },
    /** Sheet-initiated close: play the fall, then let the parent flip `visible`. */
    close,
    /**
     * A close the lifter asked for — the X, the scrim, hardware back, a pull
     * down: with unsaved changes it asks first (the guard), and a pull that
     * got that far settles back while it does.
     */
    request: () => {
      if (closing) return;
      if (!guard) {
        close();
        return;
      }
      drag.value = withTiming(0, { duration: SNAP_MS, easing: EASE_OUT });
      guard();
    },
    /**
     * Parent-initiated close (`visible` flipped false): play the fall unless one
     * is already running, then unmount once it rests. Returns the timer so the
     * caller can cancel the unmount on a re-open mid-fall.
     */
    leave: (unmount: () => void) => {
      if (!closing) fall();
      return afterFall(unmount);
    },
    /** The header's chevron: full height from below the middle, else back to the first stop. */
    toggle: () => {
      const target = toggleTarget(limit.value, bounds.value);
      // A timing, never a spring; `withTiming` follows the system's reduced
      // motion (`ReduceMotion.System`), landing at once when it is on.
      limit.value = withTiming(target, { duration: SNAP_MS, easing: EASE_OUT });
      onResize(isExpanded(target, bounds.value));
    },
  };
};

// Pan on the header, the secondary gesture beside its buttons: up/down resizes
// between the stops, below the sheet's own height it follows the finger and a
// long enough pull (or a fling) closes it — except from the full stop, where
// the sheet is a screen: a pull there collapses it and never closes it.
const makePan = (
  limit: SharedValue<number>,
  drag: SharedValue<number>,
  stretch: SharedValue<number>,
  bounds: SharedValue<Bounds>,
  startLimit: SharedValue<number>,
  held: SharedValue<boolean>,
  sheetHeight: SharedValue<number>,
  requestClose: () => void,
  resized: (expanded: boolean) => void,
) =>
  Gesture.Pan()
    // Leave short movements to the header's buttons.
    .activeOffsetY([-8, 8])
    .onStart(() => {
      // From where the sheet can rest: an `openFull` sheet too short to grow
      // waits at its first stop, so the finger moves it at once.
      startLimit.value = Math.min(limit.value, bounds.value.max);
      held.value = atFullStop(limit.value, bounds.value.full, stretch.value);
    })
    .onUpdate((e) => {
      const { min, max } = bounds.value;
      const next = startLimit.value - e.translationY;
      if (next >= min) {
        limit.value = Math.min(max, next);
        drag.value = 0;
      } else {
        limit.value = min;
        drag.value = held.value ? 0 : min - next;
      }
    })
    .onEnd((e) => {
      const { stops } = bounds.value;
      const height = sheetHeight.value || bounds.value.min;
      if (drag.value > height * CLOSE_RATIO || (drag.value > 0 && e.velocityY > FLING_VELOCITY)) {
        runOnJS(requestClose)();
        return;
      }
      drag.value = withTiming(0, { duration: SNAP_MS, easing: EASE_OUT });
      const target = restStop(limit.value, e.velocityY, stops);
      limit.value = withTiming(target, { duration: SNAP_MS, easing: EASE_OUT });
      runOnJS(resized)(isExpanded(target, bounds.value));
    });

/**
 * The one bottom-sheet primitive, on a plain RN `Modal` so it opens every time on
 * every device: scrim fade + timing rise (no spring). Every sheet heads itself
 * with ONE header row — its optional `title` on the left, an X on the right
 * (owner's call, 2026-12-02: buttons, not a grip to drag) — and a sheet whose
 * content runs past its first stop adds a chevron beside the X: ^ takes it to
 * the full stop, v back to its first stop. The X, the scrim and hardware back
 * close it; pulling the header down closes it too, and dragging it resizes, as
 * secondary gestures.
 *
 * The full stop is the WHOLE screen (owner's call, 2026-12-03: "like a new
 * dedicated screen"): the surface runs under the status bar and pads its header
 * below it, its top corners square off and its hairline fades, so no scrim and
 * nothing of the screen behind shows. There only the X and hardware back close
 * it: no scrim is left to tap, and a pull on the header collapses it to the
 * first stop instead of closing it.
 *
 * By default the sheet is **content-sized** — a five-option picker is five options
 * tall, a form shows every field and its buttons — up to nearly the full
 * screen, then its `<ScrollArea inSheet>` scrolls (and the chevron offers the
 * rest of the screen). Motion rules: AGENTS.md#conventions (Motion) and
 * src/components/AGENTS.md#overlays-and-sheets.
 *
 * Resting states: CLOSED is `shown = 0` (also its initial value), which puts
 * the sheet a full height CAP below the edge — it can never be taller, so the
 * first frame is hidden without waiting on a measurement; OPEN is `shown = 1`,
 * reached by `enter()` in a layout effect keyed on the open counter, which
 * re-runs on EVERY open. The scrim follows `shown` too (`sheet-math.ts`).
 * `Animated.View` paints its first frame from the shared values AS THEY ARE at
 * mount, so every close path —
 * hand-closed or parent-flipped `visible` — plays the fall and only then
 * unmounts the Modal, and a mount never starts at 0: both shapes drew one
 * open frame, then a drop below the edge, then the rise (appear / disappear /
 * appear). The effect-dependent shape AGENTS.md warns about was an effect that
 * did NOT re-run and hid the resting state; a deps-keyed layout effect is the
 * hand-close path that already ships, applied to every open.
 */
export const Sheet = ({
  visible: asked,
  onClose,
  children,
  snapPoints,
  expandable = true,
  openFull = false,
  fill = false,
  lead,
  ...own
}: Props) => {
  const t = useT();
  // Asked for with the keyboard up (the session's ✓ with a set field focused),
  // the sheet rises once the keyboard has hidden: it rides the keyboard, so
  // rising while it fell sank it mid-rise (owner's report 2026-12-21).
  const visible = usePresentAfterKeyboard(asked);
  const { brandContrast } = useTheme();
  const { height: windowHeight } = useWindowDimensions();
  // The root view's frame: the whole screen edge to edge, where an Android
  // window's height may stop short of a system bar. The larger of the two.
  const { height: frameHeight } = useSafeAreaFrame();
  const insets = useSafeAreaInsets();
  const frame = useMemo<SheetFrame>(
    () => ({ height: Math.max(windowHeight, frameHeight), top: insets.top }),
    [windowHeight, frameHeight, insets.top],
  );
  /** Where the content stops: the status bar's edge. */
  const ceiling = ceilingOf(frame);
  /**
   * The open boundary, derived during render from a `visible` flip (the React
   * "adjust state on prop change" shape — not a layout measurement, so no
   * effect sets it). `gen` counts opens; `falling` keeps the Modal mounted
   * while a parent-initiated close plays the fall, and a re-open mid-fall
   * clears it so the pending unmount is dropped.
   */
  const [seen, setSeen] = useState(visible);
  const [gen, setGen] = useState(0);
  const [falling, setFalling] = useState(false);
  /** "Unsaved changes", asked from inside the sheet's Modal (`DialogView`); a close drops it. */
  const [prompt, setPrompt] = useState<DialogOptions | null>(null);
  if (visible !== seen) {
    setSeen(visible);
    if (visible) {
      setGen(gen + 1);
      setFalling(false);
    } else {
      setFalling(true);
      setPrompt(null);
    }
  }
  const mounted = visible || falling;
  // Up from the first frame to the last of the fall: the screen behind stands
  // back from the keyboard meanwhile (`useSheetOwnsKeyboard`).
  useEffect(() => (mounted ? holdSheetOpen() : undefined), [mounted]);
  /**
   * Latches true on the first layout that reaches the smallest stop, and resets
   * on the next open. The latch belongs to one OPEN, not to the component: a
   * single <Sheet> instance serves every selection, so a tall session must not
   * leave the next rest day expandable to full height over empty space. Keyed
   * on the open counter, not `visible` — that is true again on the second open.
   * Derived during render (never set from an effect) — same shape as
   * `useReorderedList`.
   */
  const [latch, setLatch] = useState({ gen, overflows: false });
  const overflows = latch.gen === gen ? latch.overflows : false;
  const bounded = computeStops(snapPoints, frame, { expandable, overflows, openFull });
  const resizable = bounded.stops.length > 1;
  /**
   * Where the last resize left the sheet, for the chevron's direction. It too
   * belongs to one OPEN (every open rises at the same stop: the first, or full
   * for `openFull`), so it is keyed on the open counter like the latch, and set
   * only by a resize — never an effect. Null until the first resize: an open
   * nobody resized rests where it rose.
   */
  const [size, setSize] = useState<{ gen: number; expanded: boolean } | null>(null);
  const expanded = resizable && (size?.gen === gen ? size.expanded : bounded.open >= bounded.full);
  /** Resting as a screen: nothing of the scrim shows, so nothing there may close it. */
  const screenLike = (overflows || fill) && (resizable ? expanded : bounded.min >= bounded.full);

  const limit = useSharedValue(bounded.open);
  // Starts CLOSED: `Animated.View` paints its first frame from the shared
  // value as it is at mount, so starting open drew a fresh sheet fully shown
  // for one frame before the rise effect dropped it below the edge (appear /
  // disappear / appear on every first open). The rise is a deps-keyed layout
  // effect that re-runs on each open; see the component comment.
  const shown = useSharedValue(0);
  const drag = useSharedValue(0);
  const stretch = useSharedValue(fill ? 1 : 0);
  const bounds = useSharedValue<Bounds>(bounded);
  const startLimit = useSharedValue(bounded.min);
  const held = useSharedValue(false);
  const sheetHeight = useSharedValue(0);
  // Android never resizes a `statusBarTranslucent` Modal for the IME
  // (edge-to-edge), so translating the sheet is the only way to keep a field
  // above the keyboard; keyboard-controller reports the keyboard inside RN
  // Modals through its `ModalAttachedWatcher`. `height` is 0 closed and
  // NEGATIVE while open, `progress` runs 0..1. Needs `KeyboardProvider`
  // (`app/_layout.tsx`).
  const { height: kb, progress: kbProgress } = useReanimatedKeyboardAnimation();
  const [ctl] = useState(() => makeController(limit, shown, drag, stretch, bounds, sheetHeight));
  const [pan] = useState(() =>
    makePan(limit, drag, stretch, bounds, startLimit, held, sheetHeight, ctl.request, ctl.resized),
  );

  useEffect(() => {
    ctl.setOnClose(onClose);
  }, [ctl, onClose]);

  // The header's ✓ and what leaving would lose: the sheet's own props, or what
  // its body handed over (`SheetForm`, `useSheetHeader`).
  const { host, header, apply } = useSheetHeaderHost(own);
  const canApply = header.hasApply && !header.applyDisabled;
  // The ✓ in the header's trailing end, or lifted to the thumb's corner: one or the other.
  const thumbApply = header.hasApply && header.applyAt === 'thumb';
  const headerApply = header.hasApply && !thumbApply;
  /**
   * One apply per press: shut from the press until the render after it (a
   * form's `submit` keeps its own gate the same way), and for good while the
   * sheet falls — a second tap during the fall applied twice.
   */
  const applying = useRef(false);
  const [applies, setApplies] = useState(0);
  useEffect(() => {
    applying.current = false;
  }, [applies]);
  const runApply = () => {
    if (applying.current || !visible || !canApply) return;
    applying.current = true;
    setApplies((n) => n + 1);
    apply();
  };
  const askDiscard = () =>
    setPrompt({
      title: t('editor.unsavedTitle'),
      message: canApply ? t('editor.unsavedBody') : t('sheet.discardBody'),
      actions: [
        ...(canApply ? [{ label: t('editor.saveLeave'), onPress: runApply }] : []),
        { label: t('editor.discard'), style: 'destructive' as const, onPress: ctl.close },
        { label: t('common.cancel'), style: 'cancel' as const },
      ],
    });
  // Every render: the guard asks with this render's words and ✓.
  useEffect(() => {
    ctl.setGuard(header.dirty && visible ? askDiscard : null);
  });

  useEffect(() => {
    ctl.setOnResize((next) => setSize({ gen, expanded: next }));
  }, [ctl, gen]);

  useEffect(() => {
    ctl.setBounds(computeStops(snapPoints, frame, { expandable, overflows, openFull }));
  }, [ctl, snapPoints, frame, expandable, overflows, openFull]);

  // Layout effect: a plain one runs AFTER the first paint, so a fresh sheet drew
  // one frame fully open, then jumped below the edge to rise (open/close/open
  // flicker). Keyed on `gen` so a re-open while the Modal is still mounted
  // (mid-fall) rises again. The resting state is still the shown position, so a
  // skipped effect leaves the sheet visible, never hidden.
  useLayoutEffect(() => {
    if (visible) ctl.enter(fill);
  }, [visible, gen, ctl, fill]);

  // Parent-initiated close: fall, then unmount. The cleanup drops the unmount
  // when a re-open clears `falling` before the fall rests.
  useEffect(() => {
    if (!falling) return;
    const timer = ctl.leave(() => setFalling(false));
    return () => clearTimeout(timer);
  }, [falling, ctl]);

  const scrimStyle = useAnimatedStyle(() => ({
    opacity: scrimOpacity(shown.value, drag.value, sheetHeight.value, SCRIM_OPACITY),
  }));
  // `maxHeight`: short content keeps its own height (the sheet hugs it), long
  // content is clamped here and scrolls inside; once it overflowed the first
  // stop (`stretch`) or with `fill`, the stop is the height. The keyboard
  // shrinks the cap and lifts the sheet; at the full stop the surface pads the
  // status bar and squares its corners (`sheet-math.ts`).
  const bottomInset = insets.bottom;
  const sheetStyle = useAnimatedStyle(() => {
    const s = fill ? 1 : stretch.value;
    const share = screenShare(limit.value, frame.height, s);
    const radius = SHEET_RADIUS * (1 - share);
    return {
      ...sheetSize({
        limit: limit.value,
        kb: kb.value,
        cover: keyboardCover(bottomInset, kbProgress.value),
        frame,
        stretch: s,
        fill,
      }),
      borderTopLeftRadius: radius,
      borderTopRightRadius: radius,
      borderTopColor: interpolateColor(share, [0, 1], [EDGE, SURFACE]),
      transform: [
        {
          translateY: keyboardLift(
            sheetTranslate(shown.value, limit.value, drag.value),
            kb.value,
            bottomInset,
            kbProgress.value,
          ),
        },
      ],
    };
  });

  // The body that runs through the bottom padding keeps its fade above the
  // part the keyboard covers.
  const covered = useDerivedValue(() => keyboardCover(bottomInset, kbProgress.value));
  const endRoom = thumbApply ? THUMB_APPLY_ROOM : 0;
  const bottom = useMemo(
    () => ({ inset: bottomInset, covered, endRoom }),
    [bottomInset, covered, endRoom],
  );

  const Chevron = expanded ? ChevronDownIcon : ChevronUpIcon;
  // Leading as the Cancel beside a header ✓, else in the corner: the Close, or
  // the Cancel of a sheet whose ✓ sits in the thumb's corner.
  const closeButton = (
    <IconButton
      icon={<XIcon color={GLYPH} size={18} />}
      onPress={ctl.request}
      accessibilityLabel={header.hasApply ? t('common.cancel') : t('common.close')}
    />
  );

  return (
    <Modal
      visible={mounted}
      transparent
      animationType="none"
      // Edge to edge on BOTH bars, as Android 15+ draws a dialog anyway: on an
      // older Android a Modal short of the navigation bar sat above it (the
      // sheet then padded that inset twice) and could hand the screen behind a
      // changed bottom inset while it was up, shifting it at the end of its scroll.
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={ctl.request}
    >
      {/* A Modal is its own native view tree: gestures need a root inside it. */}
      <GestureHandlerRootView style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Scrim depth="light" style={scrimStyle}>
          {/* A tap outside closes, but a screen reader is told only the header's X:
              two "Close" buttons in one sheet read as two different things. A
              sheet resting as a screen leaves no scrim to tap: only its X closes it. */}
          <Pressable
            className="flex-1"
            onPress={ctl.request}
            disabled={screenLike}
            accessible={false}
            importantForAccessibility="no-hide-descendants"
          />
        </Scrim>
        <Animated.View
          onLayout={(e) => {
            const h = e.nativeEvent.layout.height;
            ctl.setSheetHeight(h);
            // Resizing animates `maxHeight`, so this fires on EVERY frame of a
            // drag. Latching keeps that to a shared-value write instead of a
            // setState per frame — re-rendering mid-gesture is what stalled a
            // fast pull to the top. Once true it can never go back: the content
            // that overflowed the smallest stop is still there. The content
            // stops at the ceiling, so a full first stop latches there.
            if (!overflows && h >= Math.min(bounded.min, ceiling) - 1) {
              setLatch({ gen, overflows: true });
              ctl.stretch();
            }
          }}
          style={[{ paddingBottom: insets.bottom }, sheetStyle]}
          className="overflow-hidden border-t bg-ink-900"
        >
          {/* The header: what the sheet is, and its buttons in the corner — the
              X always, the chevron once there is room to grow. Buttons, not a
              grip: dragging was the hard way (owner's call, 2026-12-02), so the
              pan on this row stays only as a secondary gesture. The body's
              gutter on the left, so a title lines up with the body under it.
              A sheet that applies something (owner's call, 2026-12-10) ends
              in its ✓ instead, the X leading as its Cancel: the two opposite
              answers at opposite ends, never side by side. */}
          <GestureDetector gesture={pan}>
            <View
              style={{
                paddingLeft: headerApply ? TIGHT_GUTTER : SHEET_GUTTER,
                paddingRight: TIGHT_GUTTER,
              }}
              className="flex-row items-center gap-3 pb-1 pt-3"
            >
              {headerApply ? closeButton : null}
              <View className="min-w-0 flex-1">
                {header.title ? (
                  <Text
                    numberOfLines={2}
                    maxFontSizeMultiplier={CONTROL_FONT_SCALE}
                    accessibilityRole="header"
                    className="text-lg font-sans-bold text-ink-50"
                  >
                    {header.title}
                  </Text>
                ) : null}
              </View>
              {/* `gap-5` (17.5 dp): each button's 8 dp slop on either side
                  never reaches the other's, so a tap between them is not a toss-up. */}
              <View className="shrink-0 flex-row items-center gap-5">
                {resizable ? (
                  <IconButton
                    icon={<Chevron color={GLYPH} size={18} />}
                    onPress={ctl.toggle}
                    accessibilityLabel={expanded ? t('sheet.collapse') : t('sheet.expand')}
                  />
                ) : null}
                {headerApply ? (
                  <IconButton
                    tone="brand"
                    icon={<CheckIcon color={brandContrast} size={18} />}
                    onPress={runApply}
                    disabled={!canApply || !visible}
                    accessibilityLabel={header.applyLabel ?? ''}
                  />
                ) : (
                  closeButton
                )}
              </View>
            </View>
          </GestureDetector>
          {lead ? (
            <Text style={{ paddingHorizontal: SHEET_GUTTER }} className={`pb-3 ${LEAD_TEXT}`}>
              {lead}
            </Text>
          ) : null}
          {/* A sheet opened from inside a card is still drawn on ink-900. */}
          <OnSurface surface="base">
            <SheetHeaderContext value={host}>
              <SheetBottomProvider value={bottom}>{children}</SheetBottomProvider>
            </SheetHeaderContext>
          </OnSurface>
          {/* The thumb ✓, over the body's bottom-right corner, where a hand
              that holds the phone reaches it: the body keeps `endRoom` after
              its last row, so nothing stays under it. Lifted with the sheet
              by the keyboard, whose top covers the safe-area strip it clears. */}
          {thumbApply ? (
            <Pressable
              onPress={runApply}
              disabled={!canApply || !visible}
              hitSlop={4}
              accessibilityRole="button"
              accessibilityLabel={header.applyLabel ?? ''}
              accessibilityState={{ disabled: !canApply || !visible }}
              style={{
                position: 'absolute',
                right: THUMB_APPLY_MARGIN,
                bottom: insets.bottom + THUMB_APPLY_MARGIN,
                width: THUMB_APPLY_SIZE,
                height: THUMB_APPLY_SIZE,
              }}
              className={[
                'items-center justify-center rounded-full bg-brand active:opacity-80',
                canApply ? '' : 'opacity-40',
              ].join(' ')}
            >
              <CheckIcon color={brandContrast} size={26} />
            </Pressable>
          ) : null}
        </Animated.View>
        <DialogView options={prompt} onClose={() => setPrompt(null)} />
      </GestureHandlerRootView>
    </Modal>
  );
};
