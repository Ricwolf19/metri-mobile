import { useCameraPermissions, type CameraType, type CameraView } from 'expo-camera';
import { useKeepAwake } from 'expo-keep-awake';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Platform, Text, View, type LayoutChangeEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  EyeIcon,
  EyeOffIcon,
  FlipCameraIcon,
  GalleryIcon,
  GridIcon,
  XIcon,
} from '@/components/icons';
import {
  Button,
  HoldButton,
  IconButton,
  SegmentedControl,
  Slider,
  useToast,
  type Segment,
} from '@/components/ui';
import { HINT_TEXT } from '@/components/ui/typography';
import type { ProgressPose } from '@/db/schema';
import { keepUnlockedWhile } from '@/features/app-lock/lock';
import { LockGate } from '@/features/app-lock/LockGate';
import { useAuth } from '@/features/auth/auth-context';
import { pickClipFromLibrary, pickPhotoFromLibrary } from '@/features/photos/capture';
import {
  CLIP_IMPORT_MAX_MS,
  CLIP_MAX_S,
  nextTimer,
  poseAfterSave,
  poseOnModeSwitch,
  readOverlayLook,
  recordedMs,
  recordingText,
  takenPoses,
  type CaptureMode,
  type OverlayLook,
  type OverlaySource,
  type TimerSeconds,
} from '@/features/photos/capture-flow';
import {
  ghostFor,
  isPose,
  nextMissingPose,
  photoForPose,
  poseLabelKey,
  poseTakenElsewhere,
} from '@/features/photos/checkins';
import { CaptureFrame, type CaptureReview } from '@/features/photos/components/CaptureFrame';
import { CapturePoseStrip } from '@/features/photos/components/CapturePoseStrip';
import { CaptureShutter } from '@/features/photos/components/CaptureShutter';
import { CaptureTimerButton } from '@/features/photos/components/CaptureTimerButton';
import { pickedTakenAt } from '@/features/photos/import-plan';
import { mediaFileExists, mediaUri } from '@/features/photos/media';
import { addMedia, getCheckin } from '@/features/photos/photos.repo';
import { poseHowToKey } from '@/features/photos/pose-guide';
import { useProgressLog } from '@/features/photos/useProgressLog';
import { useT } from '@/i18n';
import { announce } from '@/lib/announce';
import { haptic } from '@/lib/haptics';
import { playSound } from '@/lib/sounds';
import { settings } from '@/lib/storage';
import { captureError } from '@/lib/telemetry';
import { useTodayKey } from '@/lib/useTodayKey';
import { useTheme } from '@/theme/theme-context';

/** Its own tag: a session's keep-awake must survive this screen closing. */
const KEEP_AWAKE_TAG = 'progress-capture';

// Remembered for the life of the process, so the next check-in opens set up
// the way the last one was shot (a phone propped on the same shelf, 10 s).
// The front camera first: the lifter sees themselves and the overlay while posing. The
// overlay itself (guide or last photo, shown, strength) is remembered on the device.
let lastFacing: CameraType = 'front';
let lastTimer: TimerSeconds = 0;
const lastLook = { grid: true };

/**
 * The guided progress camera (`/progress/capture`): the five poses of a
 * check-in in order, each in the same 3:4 frame with the thirds grid and, laid
 * over the view, the pose guide (how to stand, drawn) or last time's photo of
 * that pose, faint by default, with a line on how to stand; a self-timer that
 * counts down out loud, and silent clips of up to three minutes. Every shot is reviewed,
 * then saved straight into the app (never the gallery), and the walk moves to
 * the next pose still missing. The pose strip stands in both modes (a clip
 * names the pose it shows, or none) and stays live while a shot is reviewed,
 * so a pick there re-tags the shot (owner's report, 2026-12-10: in clip mode
 * the pose could not be switched without leaving the view).
 *
 * Params: `checkin` (add to that one, and return to it when done), `pose`
 * (start there; one the named check-in holds is a retake of that pose alone,
 * and the camera goes back once it is replaced), `mode` ('video' opens on
 * clips). With no check-in named, the shots join today's latest check-in, or a new one created on the FIRST save
 * — leaving without saving leaves nothing behind.
 */
const CaptureContent = () => {
  const params = useLocalSearchParams<{ checkin?: string; pose?: string; mode?: string }>();
  const router = useRouter();
  const t = useT();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const { muted, brand, navTheme } = useTheme();
  // The nav text colour: light glyphs on the camera surface.
  const light = String(navTheme.colors.text);
  const { user } = useAuth();
  useKeepAwake(KEEP_AWAKE_TAG, { suppressDeactivateWarnings: true });
  const today = useTodayKey();
  const { entries } = useProgressLog(user?.id ?? '', user?.sex ?? null);
  const [permission, requestPermission] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  // A picker already open: a second tap would open another over it (a ref, not
  // state — the tap lands before any re-render could disable the button).
  const picking = useRef(false);

  const [opened] = useState(() => {
    const named =
      user && typeof params.checkin === 'string' && getCheckin(params.checkin, user.id)
        ? params.checkin
        : null;
    const id = named ?? entries.find((e) => e.checkin.date === today)?.checkin.id ?? null;
    const entry = entries.find((e) => e.checkin.id === id) ?? null;
    const mode: CaptureMode = params.mode === 'video' ? 'video' : 'photo';
    const asked = isPose(params.pose) ? params.pose : null;
    return {
      fromCheckin: named !== null,
      // Opened on one pose a check-in already holds (the viewer's "Retake this pose"): once
      // its new photo is in, the camera goes back rather than walking the poses still missing.
      retake:
        named !== null &&
        mode === 'photo' &&
        asked !== null &&
        entry !== null &&
        photoForPose(entry, asked) !== null
          ? asked
          : null,
      checkinId: id,
      // A clip opens on the pose asked for, or none; a photo always names one.
      pose: mode === 'video' ? asked : (asked ?? nextMissingPose(entry) ?? 'front'),
      mode,
    };
  });
  const [checkinId, setCheckinId] = useState(opened.checkinId);
  const [pose, setPose] = useState<ProgressPose | null>(opened.pose);
  const [mode, setMode] = useState<CaptureMode>(opened.mode);
  const [facing, setFacing] = useState<CameraType>(lastFacing);
  const [timer, setTimer] = useState<TimerSeconds>(lastTimer);
  const [grid, setGrid] = useState(lastLook.grid);
  const [look, setLook] = useState<OverlayLook>(() =>
    readOverlayLook(settings.getCaptureOverlay()),
  );
  const changeLook = (patch: Partial<OverlayLook>) => {
    const next = { ...look, ...patch };
    settings.setCaptureOverlay(next);
    setLook(next);
  };
  // Ghost files that would not draw: dropped, controls and all.
  const [brokenGhosts, setBrokenGhosts] = useState<ReadonlySet<string>>(() => new Set());
  const [ready, setReady] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [recordingSince, setRecordingSince] = useState<number | null>(null);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [shooting, setShooting] = useState(false);
  const [review, setReview] = useState<CaptureReview | null>(null);
  const [saving, setSaving] = useState(false);
  const [frame, setFrame] = useState<{ width: number; height: number } | null>(null);

  // The countdown and the recording clock, cleared if the screen goes first.
  const timers = useRef<{
    countdown: ReturnType<typeof setTimeout> | null;
    clock: ReturnType<typeof setInterval> | null;
  }>({ countdown: null, clock: null });
  useEffect(() => {
    const live = timers.current;
    return () => {
      if (live.countdown) clearTimeout(live.countdown);
      if (live.clock) clearInterval(live.clock);
    };
  }, []);

  // Ask for the camera on arrival, once; a refusal leaves the card's button.
  const asked = useRef(false);
  useEffect(() => {
    if (!permission || permission.granted || !permission.canAskAgain || asked.current) return;
    asked.current = true;
    void keepUnlockedWhile(requestPermission);
  }, [permission, requestPermission]);

  const entry = entries.find((e) => e.checkin.id === checkinId) ?? null;
  const date = entry?.checkin.date ?? today;
  // Last time's photo of this pose: an EARLIER check-in's, and only one whose file still
  // draws — with none, neither its switch nor its strength shows (owner's report, 2026-12-10).
  // The file check is a stat; the compiler keeps the result while its inputs stand, so the
  // recording clock's four renders a second never repeat it.
  const ghost =
    mode === 'photo' && pose && look.source === 'last'
      ? ghostFor(
          entries,
          pose,
          { id: checkinId, date },
          (p) => !brokenGhosts.has(p.uri) && mediaFileExists(p.uri),
        )
      : null;

  if (!user) return <Redirect href="/progress" />;

  const done = takenPoses(entry, mode);
  const recording = recordingSince !== null;
  const busy = countdown !== null || recording || shooting || saving;
  // Mid-sentence: "your first left side photo".
  const poseWord = pose ? t(poseLabelKey(pose)).toLocaleLowerCase() : '';
  // Something is already in this check-in: Done opens it.
  const doneId = entry && entry.photos.length + entry.videos.length > 0 ? entry.checkin.id : null;

  const finish = (id: string | null) => {
    if (opened.fromCheckin || !id) router.back();
    else router.replace({ pathname: '/progress/checkin/[id]', params: { id } });
  };

  const takePhoto = async () => {
    const cam = camera.current;
    if (!cam) return;
    setShooting(true);
    try {
      const shot = await cam.takePictureAsync({ quality: 0.92 });
      if (shot?.uri) setReview({ kind: 'photo', uri: shot.uri });
    } catch (e) {
      captureError(e);
      toast.error(t('capture.shotFailed'));
    } finally {
      setShooting(false);
    }
  };

  const record = async () => {
    const cam = camera.current;
    if (!cam) return;
    const startedAt = Date.now();
    setRecordingSince(startedAt);
    setElapsedMs(0);
    timers.current.clock = setInterval(() => setElapsedMs(Date.now() - startedAt), 250);
    try {
      // iOS applies the frame's bitrate only with a codec named: H.264, which every phone,
      // computer and browser plays.
      const clip = await cam.recordAsync({
        maxDuration: CLIP_MAX_S,
        ...(Platform.OS === 'ios' ? { codec: 'avc1' as const } : {}),
      });
      if (clip?.uri) {
        setReview({ kind: 'video', uri: clip.uri, durationMs: recordedMs(startedAt, Date.now()) });
      }
    } catch (e) {
      captureError(e);
      toast.error(t('capture.shotFailed'));
    } finally {
      if (timers.current.clock) clearInterval(timers.current.clock);
      timers.current.clock = null;
      setRecordingSince(null);
    }
  };

  const capture = () => void (mode === 'photo' ? takePhoto() : record());

  const tick = (left: number) => {
    if (left <= 0) {
      timers.current.countdown = null;
      setCountdown(null);
      capture();
      return;
    }
    setCountdown(left);
    playSound('timerTick');
    haptic('tick');
    announce(String(left));
    timers.current.countdown = setTimeout(() => tick(left - 1), 1000);
  };

  const cancelCountdown = () => {
    if (timers.current.countdown) clearTimeout(timers.current.countdown);
    timers.current.countdown = null;
    setCountdown(null);
  };

  const onShutter = () => {
    if (recording) {
      camera.current?.stopRecording();
      return;
    }
    if (busy || review) return;
    if (timer > 0) tick(timer);
    else capture();
  };

  const fromGallery = async () => {
    if (busy || picking.current) return;
    picking.current = true;
    try {
      if (mode === 'photo') {
        const picked = await pickPhotoFromLibrary();
        if (picked) setReview({ kind: 'photo', uri: picked.uri, takenAt: pickedTakenAt(picked) });
        return;
      }
      const clip = await pickClipFromLibrary();
      if (!clip) return;
      if (clip.durationMs != null && clip.durationMs > CLIP_IMPORT_MAX_MS) {
        toast.error(t('capture.clipTooLong'));
        return;
      }
      setReview({ kind: 'video', uri: clip.uri, durationMs: clip.durationMs });
    } catch (e) {
      captureError(e);
      toast.error(t('capture.shotFailed'));
    } finally {
      picking.current = false;
    }
  };

  const switchMode = (next: CaptureMode) => {
    setPose(poseOnModeSwitch(next, pose, nextMissingPose(entry)));
    setMode(next);
  };

  const onUse = async () => {
    if (!review || saving) return;
    setSaving(true);
    // A photo always names a pose (photo mode never stands on "no pose").
    const savedPose = review.kind === 'photo' ? (pose ?? nextMissingPose(entry) ?? 'front') : pose;
    try {
      // The check-in the shots go into, else today's new one — created by the
      // first save itself, so a save that fails leaves nothing behind.
      const into = checkinId && getCheckin(checkinId, user.id) ? checkinId : null;
      const saved = await addMedia(user.id, {
        ...(into ? { checkinId: into } : { checkinId: null, date: today }),
        kind: review.kind,
        pose: savedPose,
        srcUri: review.uri,
        durationMs: review.kind === 'video' ? review.durationMs : null,
        ...(review.kind === 'photo' && review.takenAt ? { takenAt: review.takenAt } : {}),
      });
      const id = saved.checkinId ?? into;
      setCheckinId(id);
      haptic('confirm');
      setReview(null);
      if (review.kind === 'video') {
        // The camera stays for the next clip (another pose, another set); Done leaves.
        // The clip lands out of sight, so it is told.
        toast.success(t('capture.clipSaved'));
        return;
      }
      if (savedPose && savedPose === opened.retake) {
        finish(id);
        return;
      }
      const next = savedPose ? poseAfterSave(done, savedPose) : null;
      if (next) {
        setPose(next);
        return;
      }
      announce(t('capture.checkinDone'));
      finish(id);
    } catch (e) {
      captureError(e);
      toast.error(t('capture.saveFailed'));
    } finally {
      setSaving(false);
    }
  };

  const onArea = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    const w = Math.floor(Math.min(width, (height * 3) / 4));
    const next = { width: w, height: Math.floor((w * 4) / 3) };
    setFrame((prev) =>
      prev && prev.width === next.width && prev.height === next.height ? prev : next,
    );
  };

  const modes: Segment<CaptureMode>[] = [
    { value: 'photo', label: t('capture.modePhoto') },
    { value: 'video', label: t('capture.modeClip') },
  ];

  const sources: Segment<OverlaySource>[] = [
    { value: 'guide', label: t('capture.sourceGuide') },
    { value: 'last', label: t('capture.sourceLast') },
  ];

  // What is laid over the view while lining up a photo: the pose guide (always there to draw),
  // or last time's photo when an earlier check-in has the pose. Never over a shot in review.
  const overlay: OverlaySource | null =
    mode !== 'photo' || review || !pose
      ? null
      : look.source === 'guide'
        ? 'guide'
        : ghost
          ? 'last'
          : null;
  const overlayShown = overlay !== null && look.shown;
  // A photo of a pose this check-in already holds: Use deletes the one there, so it is a hold.
  const replacing = review?.kind === 'photo' && pose !== null && done.has(pose);

  // The line under the frame: how to stand for the pose, else what to know.
  const hint = (() => {
    if (review) return replacing ? t('capture.retakeHint', { pose: poseWord }) : null;
    if (mode === 'video') return t('capture.clipHint');
    if (!pose) return null;
    if (look.source === 'last' && !ghost) {
      return poseTakenElsewhere(entries, pose, checkinId)
        ? t('capture.ghostNone', { pose: poseWord })
        : t('capture.ghostFirst', { pose: poseWord });
    }
    return t(poseHowToKey(pose));
  })();

  return (
    <View className="flex-1 bg-ink-950" style={{ paddingTop: insets.top + 8 }}>
      <View className="flex-row items-center justify-between px-4">
        <IconButton
          icon={<XIcon color={light} size={18} />}
          onPress={() => router.back()}
          accessibilityLabel={t('capture.close')}
          disabled={recording}
        />
        <View className="flex-row items-center gap-3">
          <CaptureTimerButton
            seconds={timer}
            disabled={busy || review !== null}
            onPress={() => {
              const next = nextTimer(timer);
              lastTimer = next;
              haptic('tick');
              setTimer(next);
            }}
          />
          <IconButton
            icon={<GridIcon color={grid ? brand : muted} size={17} />}
            onPress={() => {
              lastLook.grid = !grid;
              haptic(grid ? 'toggleOff' : 'toggleOn');
              setGrid(!grid);
            }}
            accessibilityLabel={t(grid ? 'capture.gridOn' : 'capture.gridOff')}
          />
          {overlay ? (
            <IconButton
              icon={
                look.shown ? (
                  <EyeIcon color={brand} size={17} />
                ) : (
                  <EyeOffIcon color={muted} size={17} />
                )
              }
              onPress={() => {
                haptic(look.shown ? 'toggleOff' : 'toggleOn');
                changeLook({ shown: !look.shown });
              }}
              accessibilityLabel={
                overlay === 'guide'
                  ? t(look.shown ? 'capture.guideOn' : 'capture.guideOff')
                  : t(look.shown ? 'capture.ghostOn' : 'capture.ghostOff')
              }
            />
          ) : null}
          {doneId ? (
            <Button
              size="sm"
              variant="brandSoft"
              fullWidth={false}
              label={t('capture.done')}
              disabled={busy}
              onPress={() => finish(doneId)}
            />
          ) : null}
        </View>
      </View>

      <View className="mt-3 px-4">
        <CapturePoseStrip
          current={pose}
          done={done}
          allowNone={mode === 'video'}
          disabled={busy}
          onPick={setPose}
        />
      </View>

      {/* Measured INSIDE the side margins: a padded box reports its padding as
          room, and the frame came out wider than the screen allows. */}
      <View className="mt-3 flex-1 px-3">
        <View
          className="flex-1 items-center justify-center"
          onLayout={onArea}
          testID="capture-area"
        >
          {frame ? (
            <CaptureFrame
              size={frame}
              cameraRef={camera}
              permission={permission}
              requestPermission={requestPermission}
              facing={facing}
              mode={mode}
              ghostUri={overlayShown && overlay === 'last' && ghost ? mediaUri(ghost.uri) : null}
              ghostOpacity={look.strength}
              guidePose={overlayShown && overlay === 'guide' ? pose : null}
              grid={grid}
              countdown={countdown}
              onCancelCountdown={cancelCountdown}
              recordingLabel={recording ? recordingText(elapsedMs) : null}
              review={review}
              onReady={() => setReady(true)}
              onMountError={() => toast.error(t('capture.shotFailed'))}
              onGhostError={() => {
                if (ghost) setBrokenGhosts((prev) => new Set(prev).add(ghost.uri));
              }}
            />
          ) : null}
        </View>
      </View>

      <View className="px-5" style={{ paddingBottom: insets.bottom + 12 }}>
        <View className="min-h-11 justify-center">
          {hint ? (
            <Text numberOfLines={2} className={`text-center ${HINT_TEXT}`}>
              {hint}
            </Text>
          ) : null}
        </View>

        {/* The overlay's source and strength, on one line: the strength only over something
            drawn, its room kept so the switch never moves. */}
        {mode === 'photo' && !review ? (
          <View className="mt-2 min-h-11 flex-row items-center gap-3">
            <View className="flex-1">
              <SegmentedControl
                size="sm"
                segments={sources}
                value={look.source}
                onChange={(source) => changeLook({ source })}
                disabled={busy}
              />
            </View>
            <View className="flex-1">
              {overlayShown ? (
                <Slider
                  value={look.strength}
                  onChange={(strength) => changeLook({ strength })}
                  step={0.05}
                  accessibilityLabel={t(
                    overlay === 'guide' ? 'capture.guideStrength' : 'capture.ghostOpacity',
                  )}
                  valueText={(v) => t('compare.percent', { n: Math.round(v * 100) })}
                />
              ) : null}
            </View>
          </View>
        ) : null}

        <View className="mt-2">
          <SegmentedControl
            size="sm"
            segments={modes}
            value={mode}
            onChange={switchMode}
            disabled={busy || review !== null}
          />
        </View>

        {review ? (
          <View className="mt-4 min-h-[72px] flex-row items-center gap-3">
            <View className="flex-1">
              <Button
                label={t('capture.retake')}
                variant="secondary"
                disabled={saving}
                onPress={() => setReview(null)}
              />
            </View>
            <View className="flex-1">
              {replacing ? (
                <HoldButton
                  variant="secondary"
                  label={t('capture.replace')}
                  disabled={saving}
                  onComplete={onUse}
                />
              ) : (
                <Button
                  label={t(review.kind === 'photo' ? 'capture.use' : 'capture.useClip')}
                  variant="brand"
                  loading={saving}
                  onPress={() => void onUse()}
                />
              )}
            </View>
          </View>
        ) : (
          <View className="mt-4 flex-row items-center justify-between px-6">
            <IconButton
              icon={<GalleryIcon color={light} size={18} />}
              onPress={() => void fromGallery()}
              accessibilityLabel={t(mode === 'photo' ? 'capture.gallery' : 'capture.galleryClip')}
              disabled={busy}
            />
            <CaptureShutter
              mode={mode}
              recording={recording}
              disabled={!permission?.granted || !ready || (busy && !recording)}
              onPress={onShutter}
              accessibilityLabel={
                mode === 'photo'
                  ? t('capture.shutter', { pose: poseWord })
                  : t(recording ? 'capture.stop' : 'capture.record')
              }
            />
            <IconButton
              icon={<FlipCameraIcon color={light} size={18} />}
              onPress={() => {
                const next = facing === 'front' ? 'back' : 'front';
                lastFacing = next;
                setFacing(next);
              }}
              accessibilityLabel={t('capture.flip')}
              disabled={busy}
            />
          </View>
        )}
      </View>
    </View>
  );
};

/** Behind the private-section lock: the ghost is an earlier progress photo. */
const Capture = () => (
  <LockGate section="photos">
    <CaptureContent />
  </LockGate>
);

export default Capture;
