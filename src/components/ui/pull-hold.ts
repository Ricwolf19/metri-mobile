/**
 * The pull at the top of a tab that opens the spotlight (owner; Obsidian mobile's
 * "pull down to open the command palette"): drag down at the very top, and let
 * go once it says so. A pure state machine, so the gesture is testable without
 * a scroll view:
 *
 *   idle ──finger down at the top──▶ touched ──pulled down──▶ pulling ──▶ armed ──let go──▶ released
 *   idle ──drag begins at the top─────────────────────────▶ pulling ──▶ armed ──let go──▶ released
 *
 * Two sources report a pull, because a pull at the top is not one event on
 * every platform. Drop neither:
 *
 * - The scroll view's own drag events (`beginDrag`, `scroll`, `endDrag`), when
 *   it takes the drag. iOS bounces, so a pull is a negative offset that arms
 *   once it is `ARM_PULL` deep (and disarms when pushed back); Android moves
 *   nothing at the top (`overScrollMode="never"`, no negative offset, no scroll
 *   event while the finger pulls), so there a drag that never moved the
 *   content arms after `ARM_MS`.
 * - The finger itself (`touchStart`, `touchMove`, `touchEnd`, `touchCancel`:
 *   the scroll view's raw touch events, which steal nothing), when the scroll
 *   view never takes the touch: content that fits the screen is never dragged
 *   on Android, and a pull begun at rest at the top could go unseen there
 *   (owner's report, 2026-12-03, Pixel 8: it opened only once the page had
 *   been scrolled a little first). It arms by how far the finger went down,
 *   `ARM_TRAVEL`. A scroll view that does take the touch cancels the finger's
 *   touches, and its drag events carry the pull on.
 *
 * "At the top" is within `TOP_SLOP` of it: a page resting a pixel off zero
 * read as scrolled, so no pull could start there. Letting go armed opens;
 * letting go sooner, or scrolling the content, does nothing.
 */
type PullPhase = 'idle' | 'touched' | 'pulling' | 'armed' | 'released';

/** What reports the pull under way: the scroll view's drag, or the finger's own touches. */
type PullSource = 'drag' | 'finger';

export type PullHold = {
  phase: PullPhase;
  /** The indicator is up ("Pull to search" / "Release to search"). */
  shown: boolean;
  /** The platform reported the pull as a negative offset (iOS): it arms by depth, not time. */
  overscrolled: boolean;
  source: PullSource | null;
  /** Where the finger went down, in page coordinates: the finger's pull is measured from it. */
  origin: { x: number; y: number } | null;
};

export type PullHoldEvent =
  /** The scroll view took the drag, `y` the content's offset as it did. */
  | { type: 'beginDrag'; y: number }
  | { type: 'scroll'; y: number }
  /** `SHOW_MS` into the drag: still a pull, so the indicator comes up. */
  | { type: 'show' }
  /** `ARM_MS` into the drag: a pull that never moved the content arms (Android). */
  | { type: 'arm' }
  | { type: 'endDrag' }
  /** The pull never reported its end (the system took the touch): let it go. */
  | { type: 'cancel' }
  /** A finger went down at (`x`, `y`) on the page, the content `offset` down. */
  | { type: 'touchStart'; x: number; y: number; offset: number; fingers: number }
  | { type: 'touchMove'; x: number; y: number; fingers: number }
  | { type: 'touchEnd' }
  /** The finger's touches were taken (by the scroll view, as a drag). */
  | { type: 'touchCancel' };

/** A drag still at the top this long is a pull, not a scroll's first instant: the indicator shows. */
export const SHOW_MS = 80;
/** How long a drag lasts before letting go opens (where the platform reports no depth). */
export const ARM_MS = 300;
/** How deep an iOS pull goes before letting go opens; pushed back past half of it, it disarms. */
export const ARM_PULL = 40;
/**
 * How far down a finger moves before it is a pull: past both platforms' own
 * slop (Android's 8 dp, iOS's ~10 pt), so a scroll view that takes the touch
 * has cancelled it first.
 */
export const PULL_SLOP = 16;
/** How far down a finger pulls before letting go opens; back past half of it, it disarms. */
export const ARM_TRAVEL = 64;
/** A pull that has not ended this long after it began lost its end: the indicator goes. */
export const STALE_MS = 6000;
/** Offsets up to this still read as the top: a page resting a pixel or two off zero is not scrolled. */
const TOP_SLOP = 2;

export const INITIAL_PULL: PullHold = {
  phase: 'idle',
  shown: false,
  overscrolled: false,
  source: null,
  origin: null,
};

const RELEASED: PullHold = { ...INITIAL_PULL, phase: 'released' };

const atTop = (offset: number) => offset <= TOP_SLOP;

/** A pull under way: the indicator is up, and letting go may open. */
export const isLive = (s: PullHold) => s.phase === 'pulling' || s.phase === 'armed';

const onDragScroll = (s: PullHold, y: number): PullHold => {
  // The content moved: the finger is scrolling the page, not pulling.
  if (y > TOP_SLOP) return INITIAL_PULL;
  if (y < 0) {
    const depth = -y;
    const armed = depth >= ARM_PULL || (s.phase === 'armed' && depth > ARM_PULL / 2);
    return { ...s, phase: armed ? 'armed' : 'pulling', shown: true, overscrolled: true };
  }
  // Back at the top after a bounce (iOS): pushed all the way back, it disarms.
  // At the top with no bounce (Android's one overscroll event) nothing changes.
  return s.overscrolled ? { ...s, phase: 'pulling' } : s;
};

const onFingerMove = (s: PullHold, x: number, y: number): PullHold => {
  if (!s.origin) return s;
  const dx = x - s.origin.x;
  const dy = y - s.origin.y;
  if (s.phase === 'touched') {
    const pulling = dy >= PULL_SLOP && dy > Math.abs(dx);
    // Up, or sideways: the finger scrolls the page or a strip, not a pull.
    if (!pulling) return dy <= -PULL_SLOP || Math.abs(dx) >= PULL_SLOP ? INITIAL_PULL : s;
  }
  const armed = dy >= ARM_TRAVEL || (s.phase === 'armed' && dy > ARM_TRAVEL / 2);
  return { ...s, phase: armed ? 'armed' : 'pulling', shown: true };
};

export const reducePullHold = (s: PullHold, e: PullHoldEvent): PullHold => {
  switch (e.type) {
    case 'beginDrag':
      // A finger pull the scroll view takes over keeps its indicator up.
      return atTop(e.y)
        ? { ...INITIAL_PULL, phase: 'pulling', source: 'drag', shown: s.shown }
        : INITIAL_PULL;
    case 'scroll':
      if (s.source === 'drag') return isLive(s) ? onDragScroll(s, e.y) : s;
      return s.source === 'finger' && !atTop(e.y) ? INITIAL_PULL : s;
    case 'show':
      return s.source === 'drag' && isLive(s) ? { ...s, shown: true } : s;
    case 'arm':
      return s.source === 'drag' && s.phase === 'pulling' && !s.overscrolled
        ? { ...s, phase: 'armed', shown: true }
        : s;
    case 'endDrag':
      if (s.source === 'finger') return s;
      return s.phase === 'armed' ? RELEASED : INITIAL_PULL;
    case 'cancel':
      return INITIAL_PULL;
    case 'touchStart':
      return e.fingers === 1 && atTop(e.offset)
        ? { ...INITIAL_PULL, phase: 'touched', source: 'finger', origin: { x: e.x, y: e.y } }
        : INITIAL_PULL;
    case 'touchMove':
      if (s.source !== 'finger') return s;
      return e.fingers === 1 ? onFingerMove(s, e.x, e.y) : INITIAL_PULL;
    case 'touchEnd':
      if (s.source !== 'finger') return s;
      return s.phase === 'armed' ? RELEASED : INITIAL_PULL;
    case 'touchCancel':
      return s.source === 'finger' ? INITIAL_PULL : s;
  }
};
