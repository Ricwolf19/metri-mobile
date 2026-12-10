import { useEffect, useRef, useState } from 'react';
import { ScrollView, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { useAnimatedRef, useReducedMotion } from 'react-native-reanimated';

import { edgeRoom, type Surface } from './edge-fade';
import { EdgeFade } from './EdgeFade';
import { useScrollGlide } from './scroll-glide';

type Props = {
  children: React.ReactNode;
  /** Classes for the item row itself; defaults to `gap-2`. */
  className?: string;
  /**
   * A content x to put in the middle of the frame on the first layout — for a
   * strip whose natural start is not its first item (the session's step strip
   * opens on the button's preset, the smaller and larger values either side).
   */
  centerX?: number;
  /**
   * A content x to keep in view as it changes — the selected chip of a strip
   * that doubles as navigation. Unlike `centerX` it follows every change, so
   * the current item is never parked off the edge.
   */
  focusX?: number;
  /**
   * The fill behind the row, for one placed straight on a box that paints its
   * own. Usually omitted: the fade reads what the nearest `Card`, `Sheet` or
   * `<OnSurface>` declared.
   */
  surface?: Surface;
  /**
   * The side padding of the box the row spans (`gutter.ts`), in dp: the row
   * reaches through it on both sides, so its content scrolls out to the box's
   * real edge and the fades sit there. Clipped at the padding line instead, a
   * strip stopped 17.5–20 dp short of the surface's edge and the fade left
   * bare background beyond it. At rest the items sit exactly where they did.
   * Only for a row that spans the box's whole padded width: never one sharing
   * its line with something else, nor one inside a nested inset box.
   */
  bleed?: number;
  /**
   * Stretch the item row to the frame while its items fit, so items that grow
   * (`flexGrow`) share the whole width — a segmented track — and scroll at
   * their own width only once they overflow it.
   */
  fill?: boolean;
  /** The strip's own scroll view, for a caller that scrolls it to match a twin
   * strip (the jump row's in-flow and pinned copies). */
  stripRef?: (node: ScrollView | null) => void;
  /** Told the sideways offset of every scroll, a twin's following included. */
  onScrollX?: (x: number) => void;
};

/**
 * Slack before an edge counts as reached. Generous on purpose: the fade sits on
 * top of the row, so a few pixels of unreached scroll are not worth dissolving
 * the first or last item.
 */
const EDGE = 12;

/**
 * The offset that puts content x `x` in the middle of the frame, inside the
 * scroll range.
 */
const centredOn = (x: number, frame: number, content: number): number =>
  Math.max(0, Math.min(content - frame, x - frame / 2));

/**
 * One line of content that scrolls sideways when it overflows, its edge
 * dissolving into the surface behind it wherever something is still hidden
 * there — as far as something is: a fade thins as its end comes into reach
 * and the last chip arrives clear (`fadeOpacity`). A row rather than a
 * wrapping strip: wrapped badges grow downwards and push the content the
 * screen is about below the fold. The fade takes no room of its own, so the
 * row keeps its full width for content.
 */
export const ScrollRow = ({
  children,
  className,
  centerX,
  focusX,
  surface,
  bleed = 0,
  fill = false,
  stripRef,
  onScrollX,
}: Props) => {
  const ref = useAnimatedRef<ScrollView>();
  const [frame, setFrame] = useState(0);
  const [content, setContent] = useState(0);
  const [offset, setOffset] = useState(0);
  // Where the row stands as its scroll events tell it, for a glide to start from.
  const at = useRef(0);
  const centered = useRef(false);
  // Following the focus is motion: it jumps under the system's reduced motion.
  const reduced = useReducedMotion();
  // The glide to a followed item, stepped on the UI thread (`scroll-glide.ts`).
  const glide = useScrollGlide(ref);

  // The strip's handle for a caller that moves it (the jump row's twin copies).
  useEffect(() => {
    stripRef?.(ref.current);
    return () => stripRef?.(null);
  }, [stripRef, ref]);

  // Once per mount, as soon as both sizes are known and the row overflows: the
  // row is a native scroll view, so the initial position is an imperative call,
  // not a prop. The scroll event it emits updates the fades like any other
  // scroll. Callers measure x inside the item row, which starts `bleed` into
  // the content. A row that still fits has nothing to centre yet, so the one
  // shot waits — a segmented track lays out fitted first and only then, its
  // labels measured, as a strip that scrolls.
  useEffect(() => {
    if (centered.current || centerX == null || !frame || content <= frame + 1) return;
    centered.current = true;
    ref.current?.scrollTo({ x: centredOn(bleed + centerX, frame, content), animated: false });
  }, [centerX, frame, content, bleed, ref]);

  // The glide is the row's own, a frame at a time, never the scroll view's
  // animated scroll (owner's report, 2026-12-10): that one reports itself as
  // momentum, and a React Native scroll view takes every touch on its items
  // while momentum runs — a chip tapped as the jump row followed the section
  // being read only stopped the row. A drag takes the row back (`onScrollBeginDrag`).
  useEffect(() => {
    if (focusX == null || !frame || !content) return;
    const to = centredOn(bleed + focusX, frame, content);
    if (reduced) {
      glide.stop();
      ref.current?.scrollTo({ x: to, animated: false });
      return;
    }
    glide.glideTo(at.current, to);
  }, [focusX, frame, content, bleed, reduced, glide, ref]);

  // What each end still hides. The row re-renders on every scroll event
  // already (it keeps the geometry for its centring), so its fades follow the
  // scroll in that same render: no shared value, no animation, nothing more
  // per row at rest — these rows repeat down lists.
  const room = edgeRoom(frame, content, offset, EDGE);

  // Every scroll event carries the current geometry, so the fades cannot go
  // stale: `onScroll` alone misses the last frame of a fling, which once left
  // the edge cue sitting over the very item the user had just scrolled to.
  const track = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, layoutMeasurement, contentSize } = e.nativeEvent;
    at.current = contentOffset.x;
    setOffset(contentOffset.x);
    setFrame(layoutMeasurement.width);
    setContent(contentSize.width);
    onScrollX?.(contentOffset.x);
  };

  return (
    // Wider than its box by the gutter on each side, the padding handing the
    // room back to the first and last item: the frame, and so the clip and the
    // fades, reach the surface's edge.
    <View style={bleed ? { marginHorizontal: -bleed } : undefined}>
      <ScrollView
        ref={ref}
        horizontal
        showsHorizontalScrollIndicator={false}
        // A chip takes the tap with the keyboard up: by default the row spent
        // it on dismissing the keyboard, so a "Last training" weight or a chip
        // of the session strip needed a second tap after typing reps.
        keyboardShouldPersistTaps="handled"
        // No stretch at the ends: while it relaxes, Android 12+ hands it the
        // next touch, so a chip tapped right after a swipe hit the end was lost.
        overScrollMode="never"
        onScroll={track}
        onScrollBeginDrag={glide.stop}
        onScrollEndDrag={track}
        onMomentumScrollEnd={track}
        scrollEventThrottle={16}
        onLayout={(e) => setFrame(e.nativeEvent.layout.width)}
        onContentSizeChange={(w) => setContent(w)}
        contentContainerStyle={
          fill
            ? { paddingHorizontal: bleed, flexGrow: 1 }
            : bleed
              ? { paddingHorizontal: bleed }
              : undefined
        }
      >
        <View
          style={fill ? { flexGrow: 1 } : undefined}
          className={['flex-row items-center', className ?? 'gap-2'].join(' ')}
        >
          {children}
        </View>
      </ScrollView>
      {room.start > 0 ? <EdgeFade edge="left" surface={surface} room={room.start} /> : null}
      {room.end > 0 ? <EdgeFade edge="right" surface={surface} room={room.end} /> : null}
    </View>
  );
};
