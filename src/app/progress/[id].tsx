import { Image } from 'expo-image';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';

import { CameraIcon, GalleryIcon, ShareIcon } from '@/components/icons';
import { TopBar } from '@/components/TopBar';
import {
  Button,
  ChipRow,
  HoldButton,
  Screen,
  SCREEN_GUTTER,
  SectionLabel,
  useToast,
} from '@/components/ui';
import { META_TEXT } from '@/components/ui/typography';
import type { ProgressPhoto, ProgressPose } from '@/db/schema';
import { keepUnlockedWhile } from '@/features/app-lock/lock';
import { LockGate } from '@/features/app-lock/LockGate';
import { useAuth } from '@/features/auth/auth-context';
import { pickPhotoFromLibrary } from '@/features/photos/capture';
import { photoForPose, poseLabelKey, POSES } from '@/features/photos/checkins';
import { ClipPlayer } from '@/features/photos/components/ClipPlayer';
import { LeaveTo } from '@/features/photos/components/LeaveTo';
import { PoseBrowser } from '@/features/photos/components/PoseBrowser';
import {
  ReplacePhotoSheet,
  type ReplacePick,
} from '@/features/photos/components/ReplacePhotoSheet';
import { takenTimeText } from '@/features/photos/format';
import { pickedTakenAt } from '@/features/photos/import-plan';
import { mediaUri } from '@/features/photos/media';
import { addMedia, deleteMedia, setMediaPose } from '@/features/photos/photos.repo';
import { useProgressLog, type ProgressEntry } from '@/features/photos/useProgressLog';
import { useT } from '@/i18n';
import { announce } from '@/lib/announce';
import { shareFailed, shareFile } from '@/lib/share-file';
import { captureError } from '@/lib/telemetry';
import { useClockFormat } from '@/lib/useClockFormat';
import { useDateFormat } from '@/lib/useDateFormat';
import { useTheme } from '@/theme/theme-context';

/** A check-in's pose: what the viewer shows once its photo is replaced under it. */
type PoseOf = { checkinId: string; pose: ProgressPose };

type ScreenProps = {
  media: ProgressPhoto;
  entry: ProgressEntry;
  /** Show another of the check-in's photos in place (the pose strip). */
  onShow: (mediaId: string) => void;
  /**
   * This photo is about to be replaced (a retake, a gallery pick): the parent
   * follows the pose to the new photo instead of leaving when this row goes.
   */
  onFollow: (pose: PoseOf) => void;
  /** The photo or clip was deleted: the parent leaves once this screen is gone. */
  onDeleted: () => void;
};

/** A clip's "No pose" chip. */
const NO_POSE = 'none';
type PoseChoice = ProgressPose | typeof NO_POSE;

const MediaScreen = ({ media, entry, onShow, onFollow, onDeleted }: ScreenProps) => {
  const toast = useToast();
  const t = useT();
  const router = useRouter();
  const { brand, muted } = useTheme();
  const { user } = useAuth();
  const { date, dateKey } = useDateFormat();
  const clock = useClockFormat();
  const [sharing, setSharing] = useState(false);
  const [pick, setPick] = useState<ReplacePick | null>(null);
  // The gallery already open: a second tap would open another over it.
  const picking = useRef(false);
  const isClip = media.kind === 'video';
  const userId = user?.id ?? '';
  // A photo filed under a pose of a check-in: it can be browsed beside the others, and replaced.
  const posed =
    !isClip && media.pose && media.checkinId
      ? { checkinId: media.checkinId, pose: media.pose }
      : null;
  const uri = mediaUri(media.uri);
  const aspect = media.width && media.height ? media.width / media.height : 3 / 4;
  const at = media.takenAt;
  const when = {
    date: date(at),
    time: takenTimeText(at, clock),
  };
  const poseName = media.pose ? t(poseLabelKey(media.pose)) : '';

  const capture = (pose: ProgressPose) => {
    if (posed && pose === posed.pose) onFollow(posed);
    router.push({
      pathname: '/progress/capture',
      params: { checkin: entry.checkin.id, pose },
    });
  };

  const fromGallery = async () => {
    if (picking.current) return;
    picking.current = true;
    try {
      const picked = await pickPhotoFromLibrary();
      if (picked) setPick({ uri: picked.uri, takenAt: pickedTakenAt(picked) });
    } catch (e) {
      captureError(e);
      toast.error(t('photos.importPickFailed'));
    } finally {
      picking.current = false;
    }
  };

  // The new files first, then one transaction swaps the rows, then the old files go
  // (`addMedia`): a failure keeps the photo there was. On success this screen re-keys onto
  // the new photo, the sheet with it.
  const replace = async (picked: ReplacePick) => {
    if (!posed) return;
    onFollow(posed);
    try {
      await addMedia(userId, {
        checkinId: posed.checkinId,
        kind: 'photo',
        pose: posed.pose,
        srcUri: picked.uri,
        ...(picked.takenAt ? { takenAt: picked.takenAt } : {}),
      });
      announce(t('photos.replaced', { pose: poseName.toLocaleLowerCase() }));
    } catch (e) {
      captureError(e);
      toast.error(t('photos.saveFailed'));
    }
  };

  const title = isClip
    ? t('photos.clip')
    : media.pose
      ? t(poseLabelKey(media.pose))
      : t('photos.untagged');

  // A clip leaves the phone only here, by the lifter's own hand. A closed share
  // sheet is an answer, not a failure. The sheet is another activity on
  // Android: the trip must not relock (and unmount) the viewer under it.
  const shareClip = async () => {
    if (sharing) return;
    setSharing(true);
    try {
      const outcome = await keepUnlockedWhile(() => shareFile(uri, 'video', t('photos.shareClip')));
      if (shareFailed(outcome)) toast.error(t('share.failed'));
    } finally {
      setSharing(false);
    }
  };

  return (
    <Screen
      scroll
      contentClassName="px-5 pb-10"
      header={<TopBar showBack title={title} subtitle={dateKey(entry.checkin.date)} />}
    >
      {posed ? (
        <View className="mb-4">
          <PoseBrowser entry={entry} currentId={media.id} onShow={onShow} onTake={capture} />
        </View>
      ) : null}
      {isClip ? (
        <ClipPlayer uri={uri} aspect={aspect} />
      ) : (
        <View className="overflow-hidden rounded-card bg-ink-800">
          <Image
            source={{ uri }}
            style={{ width: '100%', aspectRatio: aspect }}
            contentFit="contain"
            transition={150}
            accessibilityLabel={title}
          />
        </View>
      )}

      <Text className={`mt-3 ${META_TEXT}`}>
        {t(isClip ? 'photos.recordedAt' : 'photos.takenAt', when)}
      </Text>

      {isClip ? (
        <>
          <View className="mt-6">
            <Button
              variant="brandSoft"
              label={t('photos.shareClip')}
              loading={sharing}
              leftIcon={<ShareIcon color={brand} size={18} />}
              onPress={() => void shareClip()}
            />
          </View>
          {/* A clip names the pose it shows, or none (a set, a walk round the room). */}
          <SectionLabel label={t('photos.pose')} hint={t('photos.clipPoseHint')} className="mt-6" />
          <ChipRow<PoseChoice>
            items={[
              ...POSES.map((pose) => ({ value: pose, label: t(poseLabelKey(pose)) })),
              { value: NO_POSE, label: t('photos.untagged') },
            ]}
            value={media.pose ?? NO_POSE}
            onChange={(choice) =>
              setMediaPose(media.id, userId, choice === NO_POSE ? null : choice)
            }
            bleed={SCREEN_GUTTER}
          />
        </>
      ) : (
        <>
          <SectionLabel label={t('photos.pose')} hint={t('photos.poseHint')} className="mt-6" />
          <ChipRow<ProgressPose>
            items={POSES.map((pose) => ({ value: pose, label: t(poseLabelKey(pose)) }))}
            value={media.pose}
            onChange={(pose) => setMediaPose(media.id, userId, pose)}
            bleed={SCREEN_GUTTER}
          />
          {/* This pose alone, the rest of the check-in kept: the camera on it, or a photo from
              the gallery. Either replaces this one only once the new one is in. */}
          {posed ? (
            <>
              <SectionLabel
                label={t('photos.replacePose')}
                hint={t('photos.replacePoseHint')}
                className="mt-6"
              />
              <View className="gap-3">
                <Button
                  variant="secondary"
                  label={t('photos.retakePose')}
                  leftIcon={<CameraIcon color={muted} size={18} />}
                  onPress={() => capture(posed.pose)}
                />
                <Button
                  variant="secondary"
                  label={t('photos.replaceFromGallery')}
                  leftIcon={<GalleryIcon color={muted} size={18} />}
                  onPress={() => void fromGallery()}
                />
              </View>
              <ReplacePhotoSheet
                pick={pick}
                poseLabel={poseName}
                onReplace={replace}
                onClose={() => setPick(null)}
              />
            </>
          ) : null}
        </>
      )}

      <View className="mt-8">
        <HoldButton
          variant="danger"
          label={t(isClip ? 'photos.deleteClip' : 'photos.delete')}
          onComplete={() => {
            deleteMedia(media.id, userId);
            announce(t(isClip ? 'photos.clipDeleted' : 'photos.deletedToast'));
            onDeleted();
          }}
        />
      </View>
    </Screen>
  );
};

const MediaContent = () => {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const { entries } = useProgressLog(user?.id ?? '', user?.sex ?? null);
  // What is shown: the linked item, another of its check-in's photos picked on the pose strip,
  // and — once a replace is under way — that pose's photo, whichever row holds it.
  const [shown, setShown] = useState<{ id: string; follow: PoseOf | null }>({
    id,
    follow: null,
  });
  // Read live, so a re-tagged pose shows at once. Deep-linkable: the entries are
  // the signed-in user's own, so another account's id finds nothing.
  let found: { media: ProgressPhoto; entry: ProgressEntry } | null = null;
  for (const entry of entries) {
    const media = [...entry.photos, ...entry.videos].find((m) => m.id === shown.id);
    if (media) {
      found = { media, entry };
      break;
    }
  }
  // The shown photo was replaced (here, or by a retake from the camera): its pose's new photo.
  const { follow } = shown;
  if (!found && follow) {
    const entry = entries.find((e) => e.checkin.id === follow.checkinId);
    const media = entry ? photoForPose(entry, follow.pose) : null;
    // From here on it is the photo shown: a later re-tag must not hand the pose to another.
    if (entry && media) {
      found = { media, entry };
      setShown({ id: media.id, follow: null });
    }
  }
  // Deleted here: draw nothing, and go back once this screen is gone (the
  // "gone" redirect below would navigate a second time).
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    if (leaving) router.back();
  }, [leaving, router]);

  if (!user) return <Redirect href="/" />;
  if (leaving) return null;
  // Gone from elsewhere (deleted in its check-in, or a stale link): back down to the timeline
  // already in the stack — a `<Redirect>` replaced and stacked a second one.
  if (!found) return <LeaveTo href="/progress" />;
  return (
    <MediaScreen
      key={found.media.id}
      media={found.media}
      entry={found.entry}
      onShow={(next) => setShown({ id: next, follow: null })}
      onFollow={(pose) => setShown((prev) => ({ ...prev, follow: pose }))}
      onDeleted={() => setLeaving(true)}
    />
  );
};

/** Behind the private-section lock when the lifter turned it on (`features/app-lock`). */
const MediaViewer = () => (
  <LockGate section="photos">
    <MediaContent />
  </LockGate>
);

export default MediaViewer;
