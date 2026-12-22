import { Image } from 'expo-image';
import { Text, View } from 'react-native';

import { HoldButton, ScrollArea, Sheet } from '@/components/ui';
import { BODY_TEXT, META_TEXT } from '@/components/ui/typography';
import { useT } from '@/i18n';
import { useClockFormat } from '@/lib/useClockFormat';
import { useDateFormat } from '@/lib/useDateFormat';

import { takenTimeText } from '../format';

export type ReplacePick = { uri: string; takenAt: Date | null };

/**
 * A photo picked from the gallery to stand in for one pose of a check-in,
 * before anything is written (owner's request, 2026-12-21): the photo, when its
 * file says it was taken, and the replace itself as a hold — the pose's current
 * photo is deleted. The X, the scrim and back cancel: nothing changes.
 */
export const ReplacePhotoSheet = ({
  pick,
  poseLabel,
  onReplace,
  onClose,
}: {
  pick: ReplacePick | null;
  /** "Front", "Left side". */
  poseLabel: string;
  onReplace: (pick: ReplacePick) => Promise<unknown>;
  onClose: () => void;
}) => {
  const t = useT();
  const { date } = useDateFormat();
  const clock = useClockFormat();
  return (
    <Sheet visible={pick !== null} onClose={onClose} title={t('photos.replaceTitle')}>
      {pick ? (
        <ScrollArea inSheet>
          <View className="items-center">
            <View
              className="w-3/5 overflow-hidden rounded-card bg-ink-800"
              style={{ aspectRatio: 3 / 4 }}
            >
              <Image
                source={{ uri: pick.uri }}
                style={{ width: '100%', height: '100%' }}
                contentFit="cover"
                accessibilityLabel={t('photos.replacePicked')}
              />
            </View>
            <Text className={`mt-2 text-center ${META_TEXT}`}>
              {pick.takenAt
                ? t('photos.takenAt', {
                    date: date(pick.takenAt),
                    time: takenTimeText(pick.takenAt, clock),
                  })
                : t('photos.replaceUndated')}
            </Text>
          </View>
          <Text className={`mt-4 ${BODY_TEXT}`}>
            {t('photos.replaceBody', { pose: poseLabel.toLocaleLowerCase() })}
          </Text>
          <View className="mt-4">
            <HoldButton
              variant="secondary"
              label={t('photos.replaceHold', { pose: poseLabel.toLocaleLowerCase() })}
              onComplete={() => onReplace(pick)}
            />
          </View>
        </ScrollArea>
      ) : null}
    </Sheet>
  );
};
