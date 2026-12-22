import { useEffect, useRef, useState } from 'react';
import {
  Pressable,
  Text,
  View,
  type AccessibilityActionEvent,
  type FlatList,
  type LayoutChangeEvent,
} from 'react-native';
import {
  useAnimatedRef,
  useAnimatedScrollHandler,
  useReducedMotion,
  useSharedValue,
} from 'react-native-reanimated';
import ReorderableList, {
  useIsActive,
  useReorderableDrag,
  type ReorderableListCellAnimations,
} from 'react-native-reorderable-list';

import { CheckIcon, EditIcon, MinusIcon, PlusIcon, WarningIcon, XIcon } from '@/components/icons';
import { SCREEN_GUTTER } from '@/components/ui';
import { autoscrollSpeed } from '@/components/ui/autoscroll-speed';
import { edgeRoom } from '@/components/ui/edge-fade';
import { EdgeFade } from '@/components/ui/EdgeFade';
import {
  releaseGlide,
  startTrack,
  trackStep,
  type VelocityTrack,
} from '@/components/ui/fling-glide';
import { onReorderDrop, onReorderLift, onReorderStep } from '@/components/ui/reorder-haptics';
import {
  centredOffset,
  dropPending,
  itemCentre,
  moveItem,
  shownOrder,
  stepTargets,
  type PendingDrop,
} from '@/components/ui/reorder-math';
import { ReorderSlot } from '@/components/ui/ReorderSlot';
import { useScrollGlide } from '@/components/ui/scroll-glide';
import { CONTROL_FONT_SCALE } from '@/components/ui/typography';
import { useT, type TranslationKey } from '@/i18n';
import { announce } from '@/lib/announce';
import { useTheme } from '@/theme/theme-context';

import { LOCK_HEX } from '../injuries/locks';
import type { SlotState } from '../session-order';

export type SessionChip = {
  slotId: string;
  /** The full name: always read to screen readers, shown on a second tap of the chip in view. */
  label: string;
  /** What the chip shows by default (`exerciseShortName`), so a strip fits a phone. */
  shortLabel: string;
  state: SlotState;
  /** The lifter keeps a note on this exercise: a small pencil says so. */
  hasNote: boolean;
  /**
   * The exercise loads a problem the lifter reported (owner's call, 2026-12-10):
   * the warning glyph, and these words read with its name.
   */
  locked?: string;
};

type Props = {
  /** In order: every exercise still in play, then the missed ones. */
  active: SessionChip[];
  missed: SessionChip[];
  /** The page in view: a dotted border around the chip, the fill still says its state. */
  focused: string | null;
  /** Every chip tap, name toggle or not: the screen pages there. */
  onPress: (slotId: string) => void;
  /**
   * The exercises still in play in a new order — a chip dragged to a new
   * place, or moved one place by a screen reader. Only those move: a missed
   * one has no place to move to.
   */
  onReorder: (activeIds: string[]) => void;
  /** The phantom chip after the last exercise: add one to today's session. */
  onAdd?: () => void;
};

/** Fill, border, focus border and text per state: brand = done, amber = partly done, red = missed. */
const TONE: Record<SlotState, { fill: string; border: string; focus: string; text: string }> = {
  untouched: {
    fill: 'bg-ink-800',
    border: 'border-ink-700',
    focus: 'border-ink-100',
    text: 'text-ink-300',
  },
  done: {
    fill: 'bg-brand/15',
    border: 'border-brand/40',
    focus: 'border-brand',
    text: 'text-brand',
  },
  partial: {
    fill: 'bg-amber-400/10',
    border: 'border-amber-400/40',
    focus: 'border-amber-300',
    text: 'text-amber-300',
  },
  missed: {
    fill: 'bg-red-500/10',
    border: 'border-red-500/40',
    focus: 'border-red-400',
    text: 'text-red-400',
  },
};

/**
 * Colour alone does not tell done from partly done under red-green colour
 * blindness (the brand and amber fills nearly merge), so every state that is
 * not "not begun" also carries a shape: a check, the dash of an indeterminate
 * checkbox, a cross. Drawn dark on a disc of the state's colour.
 */
const GLYPH: Record<Exclude<SlotState, 'untouched'>, { disc: string; Icon: typeof CheckIcon }> = {
  done: { disc: 'bg-brand', Icon: CheckIcon },
  partial: { disc: 'bg-amber-300', Icon: MinusIcon },
  missed: { disc: 'bg-red-400', Icon: XIcon },
};

/**
 * The focus border is 1 dp wider: the padding gives it back, so the strip
 * never shifts. The plain box's `px-4 py-2` is 14 / 7 dp (NativeWind's rem is
 * 14 here, not 16), so the focused one pads 13 / 6. Both boxes are at least
 * 44 dp tall (a thumb mid-set). A lifted chip keeps the plain box, so it never
 * changes size under the finger.
 */
const FOCUS_BOX = 'min-h-11 border-2 border-dotted px-[13px] py-[6px]';
const PLAIN_BOX = 'min-h-11 border px-4 py-2';

/** Slack before an edge counts as reached (`ScrollRow`'s): a few pixels are not worth a fade. */
const EDGE = 12;

/** The lifted chip stays opaque (the library fades it to 0.75): the slot under it must not show through. */
const LIFT: ReorderableListCellAnimations = { opacity: 1 };

/**
 * How long a hold takes to lift a chip (owner's report, 2026-12-10: the drag
 * was slow to start). Pressable's default is 500 ms; a tap is well under this,
 * and a sideways swipe still scrolls the strip, since a press that moves past
 * the slop is cancelled before the hold fires.
 */
const CHIP_HOLD_MS = 250;

/**
 * The share of the strip at each end where a lifted chip scrolls it (owner's
 * report, 2026-12-10: the 15 % zone gave the drag too little room, and it
 * crawled). The speed grows with the finger's depth in it (`autoscrollSpeed`).
 */
const AUTOSCROLL_ZONE = 0.3;

/** The row starts and ends at the screen's edge, through its padding: spacers, never content padding (the slot is laid out at the content's corner). */
const EDGE_SPACER = { width: SCREEN_GUTTER };

type Box = { x: number; width: number };

type ChipProps = {
  item: SessionChip;
  focused: boolean;
  expanded: boolean;
  onPress: () => void;
  /** Lifted by a hold: lime border on a solid backdrop, following the finger. */
  lifted?: boolean;
  onLongPress?: () => void;
  /** A chip still in play: the screen reader's one-place moves, earlier and later. */
  moves?: { earlier: number | null; later: number | null; to: (index: number) => void };
  onLayout?: (e: LayoutChangeEvent) => void;
};

const Chip = ({
  item,
  focused,
  expanded,
  onPress,
  lifted = false,
  onLongPress,
  moves,
  onLayout,
}: ChipProps) => {
  const t = useT();
  const { brandContrast, muted } = useTheme();
  const tone = TONE[item.state];
  const stateLabel =
    item.state === 'untouched' ? '' : t(`training.chipState.${item.state}` as TranslationKey);
  const glyph = item.state === 'untouched' ? null : GLYPH[item.state];
  const actions = moves
    ? [
        ...(moves.earlier != null
          ? [{ name: 'moveEarlier', label: t('training.moveEarlier') }]
          : []),
        ...(moves.later != null ? [{ name: 'moveLater', label: t('training.moveLater') }] : []),
      ]
    : undefined;
  const onAccessibilityAction = (e: AccessibilityActionEvent) => {
    const name = e.nativeEvent.actionName;
    if (name === 'moveEarlier' && moves?.earlier != null) moves.to(moves.earlier);
    if (name === 'moveLater' && moves?.later != null) moves.to(moves.later);
  };
  return (
    // A done or partly done chip's fill is see-through: lifted over its
    // neighbours it gets the screen's ink behind it. Only the colour changes,
    // so the chip under the finger is never re-mounted mid-drag — and the view
    // never collapses: a fill appearing on a flattened view re-hosts its
    // children, the shape that crashed Android's mount layer (root AGENTS.md).
    <View collapsable={false} className={['rounded-full', lifted ? 'bg-ink-900' : ''].join(' ')}>
      <Pressable
        onPress={onPress}
        onLongPress={onLongPress}
        delayLongPress={onLongPress ? CHIP_HOLD_MS : undefined}
        onLayout={onLayout}
        accessibilityRole="button"
        accessibilityLabel={[item.label, item.locked, stateLabel].filter(Boolean).join(', ')}
        accessibilityHint={moves ? t('training.reorder') : undefined}
        accessibilityState={{ selected: focused }}
        // A screen reader cannot drag: the moves are named actions on the chip.
        accessibilityActions={actions}
        onAccessibilityAction={moves ? onAccessibilityAction : undefined}
        className={[
          'shrink-0 flex-row items-center gap-1.5 rounded-full',
          tone.fill,
          lifted
            ? `${PLAIN_BOX} border-brand`
            : focused
              ? `${FOCUS_BOX} ${tone.focus}`
              : `${PLAIN_BOX} ${tone.border}`,
        ].join(' ')}
      >
        {glyph ? (
          <View className={`h-4 w-4 items-center justify-center rounded-full ${glyph.disc}`}>
            <glyph.Icon color={brandContrast} size={11} strokeWidth={3} />
          </View>
        ) : null}
        {item.locked ? <WarningIcon color={LOCK_HEX} size={12} /> : null}
        <Text
          maxFontSizeMultiplier={CONTROL_FONT_SCALE}
          className={[
            'text-sm',
            focused ? 'font-sans-bold' : 'font-sans-semibold',
            item.state === 'untouched' && focused ? 'text-ink-50' : tone.text,
          ].join(' ')}
        >
          {expanded ? item.label : item.shortLabel}
        </Text>
        {item.hasNote ? <EditIcon color={muted} size={11} /> : null}
      </Pressable>
    </View>
  );
};

/** A chip still in play, inside the list's cell: a hold lifts it into the drag. */
const InPlayChip = (props: Omit<ChipProps, 'lifted' | 'onLongPress'>) => {
  const drag = useReorderableDrag();
  const lifted = useIsActive();
  return <Chip {...props} lifted={lifted} onLongPress={drag} />;
};

/**
 * The live session's navigation: one chip per exercise, coloured by where it
 * stands — done, partly done, missed — whether or not it is the page in view,
 * and marked with that state's glyph so the colour is never the only signal.
 * Focus is a dotted border around the chip, never a fill, so the exercise on
 * screen does not read as done just because it is selected. Missed exercises sit at the
 * end behind a divider; the phantom "+" chip adds an exercise to today. Chips show the
 * short name. A tap on another chip only moves the focus there; a tap on the chip
 * already in view spells it out in full, and the next one shortens it again. Focus
 * moving on — a tap, or the screen paging after a logged set — shortens it too, so
 * the full name never arrives in the same moment as the jump. Screen readers always
 * hear the full name. The strip's edges fade wherever more chips sit off screen.
 *
 * Reorder is a drag (owner's call, 2026-12-03; the hold → arrows → "tap to
 * place" flow is gone): a hold lifts a chip still in play, it follows the
 * finger, the others slide aside, a dashed phantom chip (`ReorderSlot`) holds
 * the place it will land, the strip scrolls itself from a zone at each end —
 * faster the nearer the finger is to the side (`autoscrollSpeed`) — and the
 * drop hands the new order over. A screen reader moves a chip one place at a time
 * through its named actions.
 *
 * A flick carries on by the strip's own glide (`fling-glide.ts`, owner's
 * request 2026-12-21): the native fling was lost under the gesture stack.
 */
export const SessionChipStrip = ({ active, missed, focused, onPress, onReorder, onAdd }: Props) => {
  const t = useT();
  const { brand } = useTheme();
  const reduced = useReducedMotion();
  const list = useAnimatedRef<FlatList<SessionChip>>();
  // The slide to the chip in view, a frame at a time on the UI thread
  // (`scroll-glide.ts`): the list's own animated scroll reads as momentum on
  // Android, and a chip tapped while it ran only stopped the strip.
  const glide = useScrollGlide(list);
  // ONE chip spelled out at a time, and only the one in view: the strip stays a
  // strip of short names. A focus that moves drops it — derived during render
  // (the "adjust state on prop change" shape), never an effect, so the new
  // page never draws one frame with the old chip still spelled out.
  const [expanded, setExpanded] = useState<string | null>(null);
  const [seenFocus, setSeenFocus] = useState(focused);
  if (focused !== seenFocus) {
    setSeenFocus(focused);
    setExpanded(null);
  }

  // A drop shows its order until the screen's live order catches up with it.
  const sourceIds = active.map((c) => c.slotId);
  const [pending, setPending] = useState<PendingDrop | null>(null);
  if (pending && !dropPending(sourceIds, pending)) setPending(null);
  const byId = new Map(active.map((c) => [c.slotId, c]));
  const shown = shownOrder(sourceIds, pending).flatMap((id) => byId.get(id) ?? []);
  const shownIds = shown.map((c) => c.slotId);
  const reorder = (from: number, to: number) => {
    const next = moveItem(shownIds, from, to);
    setPending({ before: sourceIds, after: next });
    onReorder(next);
  };

  // Geometry, to keep the chip in view centred and the edges faded: each chip
  // in play by its cell's width (cells sit one after another), the missed ones
  // by their place in the tail row after them.
  const [widths, setWidths] = useState<ReadonlyMap<string, number>>(new Map());
  const [tail, setTail] = useState<ReadonlyMap<string, Box>>(new Map());
  const [frame, setFrame] = useState(0);
  const [content, setContent] = useState(0);
  const measureCell = (slotId: string) => (e: LayoutChangeEvent) => {
    const { width } = e.nativeEvent.layout;
    setWidths((prev) => (prev.get(slotId) === width ? prev : new Map(prev).set(slotId, width)));
  };
  const measureTail = (slotId: string) => (e: LayoutChangeEvent) => {
    const { x, width } = e.nativeEvent.layout;
    setTail((prev) => {
      const seen = prev.get(slotId);
      if (seen && seen.x === x && seen.width === width) return prev;
      return new Map(prev).set(slotId, { x, width });
    });
  };
  const shownWidths = shown.map((c) => widths.get(c.slotId));
  const focusIndex = focused ? shownIds.indexOf(focused) : -1;
  const tailBox = focused ? tail.get(focused) : undefined;
  const tailStart = SCREEN_GUTTER + shownWidths.reduce<number>((sum, w) => sum + (w ?? 0), 0);
  const focusX =
    focusIndex >= 0
      ? itemCentre(SCREEN_GUTTER, shownWidths, focusIndex)
      : tailBox
        ? tailStart + tailBox.x + tailBox.width / 2
        : undefined;

  // The fades follow what each end still hides, on the UI thread where the
  // list scrolls (`EdgeFade` with shared room, as `ScrollArea` keeps it):
  // nothing re-renders as the strip scrolls. A size change with no scroll
  // (a chip spelled out, a chip added) re-reads it from the last offset.
  const scrolled = useSharedValue(0);
  const roomStart = useSharedValue(0);
  const roomEnd = useSharedValue(0);
  // A flick carries on (owner's request, 2026-12-21: a fast one stopped dead
  // once the finger let go): the drag's speed is tracked from its own scroll
  // samples, and its end glides on by `flingGlide`, a frame at a time like
  // the follow — the strip's own scrolling, never a native fling the gesture
  // stack can cut. A slow drag still tracks the finger 1:1 and ends there.
  const dragging = useSharedValue(false);
  const track = useSharedValue<VelocityTrack>(startTrack(0, 0));
  const onScroll = useAnimatedScrollHandler({
    onBeginDrag: (e) => {
      dragging.value = true;
      track.value = startTrack(e.contentOffset.x, Date.now());
    },
    onEndDrag: (e) => {
      dragging.value = false;
      const fling = releaseGlide(e, track.value, Date.now());
      if (fling) glide.flingTo(e.contentOffset.x, fling.to, fling.duration);
    },
    onScroll: (e) => {
      scrolled.value = e.contentOffset.x;
      if (dragging.value) track.value = trackStep(track.value, e.contentOffset.x, Date.now());
      const room = edgeRoom(
        e.layoutMeasurement.width,
        e.contentSize.width,
        e.contentOffset.x,
        EDGE,
      );
      if (roomStart.value !== room.start) roomStart.value = room.start;
      if (roomEnd.value !== room.end) roomEnd.value = room.end;
    },
  });
  useEffect(() => {
    const room = edgeRoom(frame, content, scrolled.value, EDGE);
    roomStart.value = room.start;
    roomEnd.value = room.end;
  }, [frame, content, scrolled, roomStart, roomEnd]);

  // The chip in view stays centred as the focus moves or the strip's sizes
  // change — never because a drop moved it: the strip stays where the lifter
  // let go. The latest centre rides in a ref, read when one of those changes.
  // It glides from where the strip stands; under reduced motion it jumps.
  const followX = useRef<number | undefined>(undefined);
  useEffect(() => {
    followX.current = focusX;
  });
  useEffect(() => {
    const x = followX.current;
    if (x == null || !frame || !content) return;
    const to = centredOffset(x, frame, content);
    if (reduced) {
      glide.stop();
      list.current?.scrollToOffset({ offset: to, animated: false });
      return;
    }
    glide.glideTo(scrolled.value, to);
  }, [focused, frame, content, widths, tail, reduced, glide, list, scrolled]);

  const tap = (slotId: string) => () => {
    // A tap on another chip only focuses it; the name answers a tap on the chip already in view.
    if (slotId === focused) setExpanded((open) => (open === slotId ? null : slotId));
    onPress(slotId);
  };
  const total = active.length + missed.length;

  const tailRow = (
    <View className="flex-row items-center gap-2" style={{ paddingRight: SCREEN_GUTTER }}>
      {onAdd ? (
        <Pressable
          onPress={onAdd}
          accessibilityRole="button"
          accessibilityLabel={t('training.addExercise')}
          className="min-h-11 shrink-0 flex-row items-center gap-1 rounded-full border border-dashed border-brand/50 px-3.5 py-2"
        >
          <PlusIcon color={brand} size={14} />
          <Text
            maxFontSizeMultiplier={CONTROL_FONT_SCALE}
            className="text-sm font-sans-semibold text-brand"
          >
            {t('training.addExerciseShort')}
          </Text>
        </Pressable>
      ) : null}
      {missed.length ? (
        <View
          accessible
          accessibilityLabel={t('training.missedDivider')}
          className="mx-1 h-6 w-px shrink-0 bg-ink-500"
        />
      ) : null}
      {missed.map((item) => (
        <Chip
          key={item.slotId}
          item={item}
          focused={item.slotId === focused}
          expanded={expanded === item.slotId}
          onPress={tap(item.slotId)}
          onLayout={measureTail(item.slotId)}
        />
      ))}
    </View>
  );

  return (
    // Across the session screen's px-5 content, edge to edge: the frame, and
    // so the clip and the fades, reach the screen's edges.
    <View style={{ marginHorizontal: -SCREEN_GUTTER }}>
      <ReorderableList
        ref={list}
        horizontal
        data={shown}
        keyExtractor={(c) => c.slotId}
        renderItem={({ item, index }) => {
          const { earlier, later } = stepTargets(index, shown.length);
          return (
            <View className="pr-2" onLayout={measureCell(item.slotId)}>
              <InPlayChip
                item={item}
                focused={item.slotId === focused}
                expanded={expanded === item.slotId}
                onPress={tap(item.slotId)}
                moves={{
                  earlier,
                  later,
                  to: (to) => {
                    reorder(index, to);
                    // The chip moves out from under the reader's focus: say where it landed.
                    announce(t('training.exerciseOf', { n: to + 1, total }));
                  },
                }}
              />
            </View>
          );
        }}
        renderDropIndicator={() => (
          <View className="flex-1 pr-2">
            <ReorderSlot shape="pill" />
          </View>
        )}
        onReorder={({ from, to }) => reorder(from, to)}
        onDragStart={onReorderLift}
        onIndexChange={onReorderStep}
        onDragEnd={onReorderDrop}
        cellAnimations={LIFT}
        // The lifted chip draws its lime border from `useIsActive`.
        shouldUpdateActiveItem
        autoscrollThreshold={AUTOSCROLL_ZONE}
        autoscrollSpeedByDepth={autoscrollSpeed}
        ListHeaderComponent={<View style={EDGE_SPACER} />}
        ListFooterComponent={tailRow}
        onScroll={onScroll}
        // A finger on the strip takes it back from a glide.
        onScrollBeginDrag={glide.stop}
        onLayout={(e) => setFrame(e.nativeEvent.layout.width)}
        onContentSizeChange={(w) => setContent(w)}
        contentContainerStyle={{ alignItems: 'center' }}
        showsHorizontalScrollIndicator={false}
        // A chip takes the tap with the keyboard up: by default the row spent
        // it on dismissing the keyboard, so a chip needed a second tap after typing reps.
        keyboardShouldPersistTaps="handled"
        // No stretch at the ends: while it relaxes, Android 12+ hands it the
        // next touch, so a chip tapped right after a swipe hit the end was lost.
        overScrollMode="never"
      />
      <EdgeFade edge="left" room={roomStart} />
      <EdgeFade edge="right" room={roomEnd} />
    </View>
  );
};
