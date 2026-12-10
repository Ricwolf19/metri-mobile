import type {
  HostInstance,
  LayoutChangeEvent,
  NativeScrollEvent,
  NativeSyntheticEvent,
} from 'react-native';

import type { TranslationKey } from '@/i18n';

/** A place a jump lands: the id its heading anchors (`SectionLabel`'s or `JumpAnchor`'s), and its name. */
type JumpStop = { id: string; label: TranslationKey };

/**
 * One section of a tab: a chip of its jump row. Its `subsections`, in page
 * order, are listed under it in the sheet of every section (never as chips of
 * their own: the row stays one chip per section).
 */
export type JumpItem = JumpStop & { subsections?: readonly JumpStop[] };

/** Room left between the pinned row and the section a jump lands on. */
export const JUMP_GAP = 12;

/**
 * How far down the visible page a section's top has to come before it counts
 * as the one being read: a third of the way under the row, so a heading that
 * just slid in under it is already the current section.
 */
const READ_LINE = 1 / 3;

/** Unreached scroll that still counts as the end of the page. */
const END_SLACK = 2;

/** Scroll past the in-flow row's top that still leaves it in place. */
const PIN_SLACK = 0.5;

/** Where the scroll view stands: its offset, its visible height, its content's height. */
export type ScrollView = { y: number; height: number; content: number };

/**
 * Whether the page has scrolled the in-flow row past its top, so the pinned
 * copy takes its place. A worklet: the UI thread shows the copy on the very
 * frame the row reaches the top, and the JS side reads the same rule for what
 * only it can switch (the screen reader, the lit chip). An unmeasured
 * row (`rowY` Infinity) never pins.
 */
export const isPinned = (scrollY: number, rowY: number): boolean => {
  'worklet';
  return scrollY > rowY + PIN_SLACK;
};

/**
 * The offset that puts a section `anchorY` down the content just under the
 * pinned row (`covered` tall), clamped to the page's end when it is known.
 */
export const jumpOffset = (anchorY: number, covered: number, maxScroll?: number): number => {
  const y = Math.max(0, anchorY - covered - JUMP_GAP);
  return maxScroll == null ? y : Math.min(y, Math.max(0, maxScroll));
};

/**
 * The anchor being read: the last one whose top has passed the reading line
 * under the pinned row. At the end of the page every one left is in view and
 * none can climb any further, so the last one that shows wins — or the last
 * section, short, could never be lit.
 */
export const sectionInView = (
  tops: readonly { id: string; y: number }[],
  view: ScrollView,
  covered: number,
): string | null => {
  if (!tops.length || view.height <= 0) return null;
  const atEnd = view.y + view.height >= view.content - END_SLACK;
  const line = atEnd
    ? view.y + view.height - 1
    : view.y + covered + (view.height - covered) * READ_LINE;
  let current: string | null = null;
  for (const top of [...tops].sort((a, b) => a.y - b.y)) if (top.y <= line) current = top.id;
  return current;
};

/**
 * The section whose chip stands for anchor `id`: the section itself, or the
 * one a subsection belongs to. Null for none (an anchor no chip names).
 */
export const sectionOf = (items: readonly JumpItem[], id: string | null): string | null => {
  if (id == null) return null;
  for (const item of items) {
    if (item.id === id || item.subsections?.some((s) => s.id === id)) return item.id;
  }
  return null;
};

/** A section heading's view: where it sits, relative to the scroll content. */
export type JumpNode = Pick<HostInstance, 'measureLayout'>;

/** What the jump needs from the scroll view (`KeyboardAwareScrollView`'s handle). */
export type JumpScroll = {
  scrollTo: (to: { y: number; animated: boolean }) => void;
  /** The content container every anchor is measured against. Missing from
   * React Native's types, present at runtime since 0.7x. */
  getInnerViewRef?: () => HostInstance | null;
};

/** One of the row's two strips of chips: scrolled sideways to match its twin. */
export type JumpStrip = { scrollTo: (to: { x: number; animated: boolean }) => void };

/** The in-flow row (under the title) or its pinned copy (over the page). */
export type StripSlot = 'flow' | 'pinned';

type Scroll = NativeSyntheticEvent<NativeScrollEvent>;

const viewOf = ({ nativeEvent: e }: Scroll): ScrollView => ({
  y: e.contentOffset.y,
  height: e.layoutMeasurement.height,
  content: e.contentSize.height,
});

/**
 * A tab's jump row, the bookkeeping half: a module-scope factory (the shape of
 * `scroll-edge` and the hold-at-top controller), so the anchors, the scroll
 * position and the jump in flight live outside render and the handlers the
 * scroll view holds never change. React only hears two answers, and only
 * when they flip: the anchor being read and whether the row is pinned.
 *
 * Anchors measure themselves against the scroll content (`measureLayout`), on
 * demand: a heading's own layout never says when a block above it grew. A
 * jump to a section that has not mounted yet (a `Deferred` one) waits for it
 * and lands as it arrives. After a jump the row holds the anchor it went to
 * until a finger moves the page: at the end of the page the one tapped may be
 * unable to climb under the row, and the reading line alone would light
 * another.
 *
 * The row is drawn twice (`SectionJump.tsx`): in the content under the title,
 * and pinned over the page once that one has scrolled away. Each strip of
 * chips scrolls sideways on its own, so whichever is shown hands its offset to
 * the hidden one (`strip`): the handover never jumps sideways.
 */
export const makeSectionJump = () => {
  const anchors = new Map<string, JumpNode>();
  const tops = new Map<string, number>();
  const strips: Record<StripSlot, JumpStrip | null> = { flow: null, pinned: null };
  let scroll: () => JumpScroll | null = () => null;
  let animate = true;
  let tell: {
    active: (id: string | null) => void;
    pinned: (pinned: boolean) => void;
    rowTop: (y: number) => void;
  } = { active: () => {}, pinned: () => {}, rowTop: () => {} };
  let row = { y: 0, height: 0 };
  let view: ScrollView = { y: 0, height: 0, content: 0 };
  let held: string | null = null;
  let pending: string | null = null;
  let active: string | null = null;
  let pinned = false;

  const measure = (id: string, then?: (y: number) => void) => {
    const node = anchors.get(id);
    const inner = scroll()?.getInnerViewRef?.();
    if (!node || !inner) return;
    node.measureLayout(inner, (_x, y) => {
      tops.set(id, y);
      then?.(y);
    });
  };

  // The row lights only once it is pinned: at rest it is the page's index,
  // not a reading of it. A held jump lights its anchor either way.
  const refresh = () => {
    const nowPinned = row.height > 0 && isPinned(view.y, row.y);
    if (nowPinned !== pinned) {
      pinned = nowPinned;
      tell.pinned(pinned);
    }
    const next =
      held ??
      (pinned
        ? sectionInView(
            [...tops].map(([id, y]) => ({ id, y })),
            view,
            row.height,
          )
        : null);
    if (next !== active) {
      active = next;
      tell.active(active);
    }
  };

  const remeasure = () => {
    for (const id of anchors.keys()) measure(id);
    refresh();
  };

  const land = (id: string) =>
    measure(id, (y) => {
      const max = view.height > 0 ? view.content - view.height : undefined;
      scroll()?.scrollTo({ y: jumpOffset(y, row.height, max), animated: animate });
    });

  return {
    /** Point the controller at the scroll view and at what React re-renders on. */
    configure: (next: {
      scroll: () => JumpScroll | null;
      animate: boolean;
      onActive: (id: string | null) => void;
      onPinned: (pinned: boolean) => void;
      /** The in-flow row's top in the content, for the UI thread's `isPinned`. */
      onRowTop: (y: number) => void;
    }) => {
      scroll = next.scroll;
      animate = next.animate;
      tell = { active: next.onActive, pinned: next.onPinned, rowTop: next.onRowTop };
      if (row.height > 0) tell.rowTop(row.y);
    },
    register: (id: string, node: JumpNode) => {
      anchors.set(id, node);
      if (pending === id) {
        pending = null;
        land(id);
      } else measure(id, refresh);
    },
    unregister: (id: string, node: JumpNode) => {
      if (anchors.get(id) !== node) return;
      anchors.delete(id);
      tops.delete(id);
    },
    jumpTo: (id: string) => {
      held = id;
      refresh();
      if (anchors.has(id)) land(id);
      else pending = id;
    },
    /** The in-flow row's frame in the content: where it pins, and how much it covers. */
    onRowLayout: (e: LayoutChangeEvent) => {
      row = { y: e.nativeEvent.layout.y, height: e.nativeEvent.layout.height };
      tell.rowTop(row.y);
      refresh();
    },
    /**
     * A strip's handle and its sideways scroll. Only the strip on screen leads
     * (the in-flow one at rest, the pinned one once pinned); the hidden one
     * follows without animating, and its own scroll events, which that
     * follow fires, are not heard.
     */
    strip: (slot: StripSlot) => ({
      attach: (node: JumpStrip | null) => {
        strips[slot] = node;
      },
      onScrollX: (x: number) => {
        if (slot !== (pinned ? 'pinned' : 'flow')) return;
        strips[slot === 'pinned' ? 'flow' : 'pinned']?.scrollTo({ x, animated: false });
      },
    }),
    onScroll: (e: Scroll) => {
      view = viewOf(e);
      refresh();
    },
    // A finger on the page ends a jump's hold; the headings are measured again
    // now, before the reading starts, since whatever mounted above them since
    // has moved them.
    onScrollBeginDrag: (e: Scroll) => {
      held = null;
      pending = null;
      view = viewOf(e);
      remeasure();
    },
    onMomentumScrollEnd: (e: Scroll) => {
      view = viewOf(e);
      remeasure();
    },
  };
};

export type SectionJump = ReturnType<typeof makeSectionJump>;
