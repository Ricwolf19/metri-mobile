/**
 * A flick's glide on a sideways strip (owner's request, 2026-12-21: a fast
 * flick toward the session's last exercise stopped dead once the finger let
 * go). The strip carries the release speed on by itself, a frame at a time
 * (`useScrollGlide`'s `flingTo`), decelerating to rest — a timing with an
 * ease-out, never a spring, clamped to the strip's ends so it never bounces.
 * Every function is a worklet: the strip runs them in its scroll handler on the
 * UI thread. Offsets and speeds are the scroll's own: dp, and dp per second,
 * positive toward the end of the strip.
 */

/** Below this release speed a lift is a stop, not a flick: a slow drag ends where the finger left it. */
export const FLING_MIN_SPEED = 300;

/**
 * How far a flick carries, as a time: the glide covers `speed × FLING_TIME_S`.
 * A fast flick (≈3000 dp/s) carries ≈900 dp — a phone's width and more, so a
 * dozen chips are crossed in one or two flicks.
 */
export const FLING_TIME_S = 0.3;

/**
 * The glide is an ease-out cubic, whose speed at its start is 3 × distance /
 * duration: a duration of 3 × distance / speed starts it at exactly the
 * finger's speed, so nothing jumps at the release. An uncut glide therefore
 * lasts 3 × `FLING_TIME_S`; one cut short by an end lasts less and still comes
 * to rest at that end, its speed falling to nothing there.
 */
const EASE_OUT_START = 3;
const FLING_MIN_MS = 120;
const FLING_MAX_MS = EASE_OUT_START * FLING_TIME_S * 1000;

/** A finger's last sample older than this says nothing of the release: it had stopped. */
export const STALE_MS = 80;

/** The finger's track while it drags the strip: the last offset, its time (ms) and the speed so far. */
export type VelocityTrack = { x: number; t: number; v: number };

/** A drag begins: no speed yet. */
export const startTrack = (x: number, t: number): VelocityTrack => {
  'worklet';
  return { x, t, v: 0 };
};

/**
 * One scroll sample of the drag. The speed is smoothed over the last few
 * samples (a frame's jitter is not the flick); a sample in the same
 * millisecond as the last says nothing new and is skipped.
 */
export const trackStep = (prev: VelocityTrack, x: number, t: number): VelocityTrack => {
  'worklet';
  const dt = t - prev.t;
  if (!(dt > 0)) return prev;
  const instant = ((x - prev.x) / dt) * 1000;
  const v = prev.v === 0 ? instant : 0.6 * instant + 0.4 * prev.v;
  return { x, t, v };
};

/**
 * The speed the strip leaves the finger at. `reported` is what the scroll
 * view says at the end of the drag (dp per ms, as React Native sends it); its
 * SIGN is not the same on Android and iOS, so the direction comes from the
 * drag itself (the track), and the size from the report — the platform's own
 * velocity tracker. With no report, the track's speed, unless it went stale.
 */
export const releaseVelocity = (
  reported: number | undefined,
  track: VelocityTrack,
  now: number,
): number => {
  'worklet';
  const fresh = now - track.t <= STALE_MS;
  const sign = track.v !== 0 ? Math.sign(track.v) : Math.sign(reported ?? 0);
  const size =
    reported != null && Number.isFinite(reported) && reported !== 0
      ? Math.abs(reported) * 1000
      : fresh
        ? Math.abs(track.v)
        : 0;
  return sign * size;
};

export type FlingGlide = { to: number; duration: number };

/**
 * Where a flick released at `offset` with `velocity` comes to rest, and how
 * long the glide there takes; null for no glide (too slow, nowhere to go, or
 * already at the end it is heading for). The target is clamped to
 * `[0, max]` — the strip's scrollable range — so it settles AT an end, never past it.
 */
export const flingGlide = (offset: number, velocity: number, max: number): FlingGlide | null => {
  'worklet';
  if (!Number.isFinite(offset) || !Number.isFinite(velocity) || !(max > 0)) return null;
  const speed = Math.abs(velocity);
  if (speed < FLING_MIN_SPEED) return null;
  const from = Math.min(max, Math.max(0, offset));
  const to = Math.min(max, Math.max(0, from + velocity * FLING_TIME_S));
  const distance = Math.abs(to - from);
  if (distance < 1) return null;
  const duration = Math.min(
    FLING_MAX_MS,
    Math.max(FLING_MIN_MS, ((EASE_OUT_START * distance) / speed) * 1000),
  );
  return { to, duration };
};

/** What a horizontal scroll view's end-of-drag event carries that a glide needs. */
type DragEnd = {
  contentOffset: { x: number };
  contentSize: { width: number };
  layoutMeasurement: { width: number };
  velocity?: { x: number };
};

/**
 * A sideways strip's glide on from the end of a drag (`onEndDrag`): from
 * where the finger let go, at the speed it left (`releaseVelocity`), inside
 * what the strip can scroll; null when the drag simply ends there.
 */
export const releaseGlide = (e: DragEnd, track: VelocityTrack, now: number): FlingGlide | null => {
  'worklet';
  return flingGlide(
    e.contentOffset.x,
    releaseVelocity(e.velocity?.x, track, now),
    Math.max(0, e.contentSize.width - e.layoutMeasurement.width),
  );
};
