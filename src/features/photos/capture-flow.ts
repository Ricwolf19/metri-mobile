import type { ProgressPose } from '@/db/schema';

import { POSES, type CheckinEntry } from './checkins';

/**
 * The progress camera's rules, kept out of the screen so they can be tested:
 * the self-timer steps, where the walk through the poses goes after a save,
 * the pose each mode stands on, and how long a clip may be.
 */

/** Seconds; 0 = off. One tap on the timer button moves to the next. */
const TIMER_STEPS = [0, 3, 5, 10] as const;
export type TimerSeconds = (typeof TIMER_STEPS)[number];

export const nextTimer = (current: TimerSeconds): TimerSeconds =>
  TIMER_STEPS[(TIMER_STEPS.indexOf(current) + 1) % TIMER_STEPS.length];

/**
 * A recorded clip stops by itself here: a posing round, a set, a walk round
 * the room — not a film (owner's call, 2026-12-10: 15 s cut a posing routine
 * short). At `CLIP_BITRATE` three minutes is about 180 MB on the phone.
 */
export const CLIP_MAX_S = 180;
const CLIP_MAX_MS = CLIP_MAX_S * 1000;
/** A clip picked from the gallery is held to the same three minutes; a longer one is refused. */
export const CLIP_IMPORT_MAX_MS = CLIP_MAX_MS;
/**
 * Bits per second a clip is recorded at: 1080p at 8 Mb/s is about 1 MB a
 * second, roughly half the rate the cameras pick for 1080p on their own, and
 * still sharp for a body standing in a room.
 */
export const CLIP_BITRATE = 8_000_000;

/**
 * What the camera lays over its view while lining up a photo (owner's request,
 * 2026-12-21): the built-in pose guide or last time's photo of the pose, shown or
 * hidden, at a strength — LOW by default, a reference only, never a double
 * exposure. Remembered per device (`settings.getCaptureOverlay`).
 */
export type OverlaySource = 'guide' | 'last';
export type OverlayLook = { shown: boolean; source: OverlaySource; strength: number };

export const OVERLAY_DEFAULT: OverlayLook = { shown: true, source: 'guide', strength: 0.1 };

/** The stored look, field by field: anything an older build (or nothing) wrote reads as the default. */
export const readOverlayLook = (raw: unknown): OverlayLook => {
  const stored = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const { shown, source, strength } = stored;
  return {
    shown: typeof shown === 'boolean' ? shown : OVERLAY_DEFAULT.shown,
    source: source === 'guide' || source === 'last' ? source : OVERLAY_DEFAULT.source,
    strength:
      typeof strength === 'number' && Number.isFinite(strength)
        ? Math.min(1, Math.max(0, strength))
        : OVERLAY_DEFAULT.strength,
  };
};

export type CaptureMode = 'photo' | 'video';

/**
 * The poses this check-in already holds for the mode: a photo of each in photo
 * mode, at least one clip of each in clip mode (a check, never a gate — a pose
 * takes any number of clips).
 */
export const takenPoses = (
  entry: CheckinEntry | null,
  mode: CaptureMode,
): ReadonlySet<ProgressPose> =>
  new Set(
    (mode === 'photo' ? (entry?.photos ?? []) : (entry?.videos ?? [])).flatMap((m) =>
      m.pose ? [m.pose] : [],
    ),
  );

/**
 * The pose the camera stands on after a switch of mode. A clip may name no pose
 * (a set, a walk round the room — `null`), a photo always names one: coming
 * back to photos from "no pose" lands on the first pose still missing.
 */
export const poseOnModeSwitch = (
  next: CaptureMode,
  pose: ProgressPose | null,
  missing: ProgressPose | null,
): ProgressPose | null => (next === 'photo' && pose === null ? (missing ?? POSES[0]) : pose);

/**
 * After `saved` is in, the pose to take next: the first one after it in
 * capture order (wrapping round) the check-in still lacks. Null when all five
 * are in — the check-in is complete.
 */
export const poseAfterSave = (
  done: ReadonlySet<ProgressPose>,
  saved: ProgressPose,
): ProgressPose | null => {
  const at = POSES.indexOf(saved);
  for (let step = 1; step < POSES.length; step += 1) {
    const pose = POSES[(at + step) % POSES.length];
    if (pose !== saved && !done.has(pose)) return pose;
  }
  return null;
};

/** How long a clip ran: from the tap to its end, never past the cap (the stop lands a little late). */
export const recordedMs = (startedAt: number, endedAt: number): number =>
  Math.max(0, Math.min(endedAt - startedAt, CLIP_MAX_MS));

/** "0:07 / 3:00" while recording. */
export const recordingText = (elapsedMs: number): string => {
  const s = Math.min(CLIP_MAX_S, Math.floor(elapsedMs / 1000));
  return `${clockText(s)} / ${clockText(CLIP_MAX_S)}`;
};

/** Whole seconds as "m:ss". */
const clockText = (seconds: number): string =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
