import { Pressable, Text, View } from 'react-native';

import { CONTROL_FONT_SCALE } from '@/components/ui/typography';
import type { ProgressPose } from '@/db/schema';
import { useT } from '@/i18n';

import { photoForPose, poseLabelKey, POSES, type CheckinEntry } from '../checkins';
import { MediaThumb } from './MediaThumb';
import { PoseSlot } from './PoseSlot';

/**
 * A check-in's poses as one row of small tiles over the photo viewer, the shown
 * one ringed in lime: a tap shows that pose's photo in place, an empty one opens
 * the camera on it (owner's request, 2026-12-21: browse a check-in by pose
 * without going back to it between photos).
 */
export const PoseBrowser = ({
  entry,
  currentId,
  onShow,
  onTake,
}: {
  entry: CheckinEntry;
  currentId: string;
  onShow: (mediaId: string) => void;
  onTake: (pose: ProgressPose) => void;
}) => {
  const t = useT();
  return (
    <View className="flex-row gap-2">
      {POSES.map((pose) => {
        const photo = photoForPose(entry, pose);
        const current = photo?.id === currentId;
        const label = t(poseLabelKey(pose));
        return (
          <Pressable
            key={pose}
            onPress={() => {
              if (!photo) onTake(pose);
              else if (!current) onShow(photo.id);
            }}
            accessibilityRole="button"
            accessibilityState={{ selected: current }}
            accessibilityLabel={
              photo ? t('photos.showPose', { pose: label }) : t('photos.addPose', { pose: label })
            }
            className="min-h-11 min-w-0 flex-1"
          >
            <View
              className={`rounded-field border-2 ${current ? 'border-lime-400' : 'border-transparent'}`}
            >
              {photo ? <MediaThumb media={photo} /> : <PoseSlot />}
            </View>
            <Text
              numberOfLines={1}
              maxFontSizeMultiplier={CONTROL_FONT_SCALE}
              className={`mt-1 text-center text-xs ${
                current ? 'font-sans-semibold text-accent' : photo ? 'text-ink-200' : 'text-ink-500'
              }`}
            >
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
};
