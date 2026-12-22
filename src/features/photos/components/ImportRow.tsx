import { Text, View } from 'react-native';

import { XIcon } from '@/components/icons';
import { ChipRow, IconButton, type ChipItem } from '@/components/ui';
import { HINT_TEXT, META_TEXT, withInk } from '@/components/ui/typography';
import type { ProgressPose } from '@/db/schema';
import { formatClockTime } from '@/features/training/schedule';
import { useT } from '@/i18n';
import { useClockFormat } from '@/lib/useClockFormat';
import { useTheme } from '@/theme/theme-context';

import { poseLabelKey, POSES } from '../checkins';
import type { DraftItem } from '../import-plan';
import { PickedThumb } from './PickedThumb';

const NONE = 'none';
type PoseChoice = ProgressPose | typeof NONE;

/**
 * One picked photo or clip in the import's tagging step: the file, when it
 * was taken (when it says), the pose chips — one tap tags it, a pose another
 * photo of its check-in holds swaps the two — and a way to leave it out.
 */
export const ImportRow = ({
  item,
  failed,
  onTag,
  onRemove,
}: {
  item: DraftItem;
  /** It could not be read on the last try. */
  failed: boolean;
  onTag: (pose: ProgressPose | null) => void;
  onRemove: () => void;
}) => {
  const t = useT();
  const clock = useClockFormat();
  const { muted } = useTheme();
  const kind = t(item.kind === 'video' ? 'photos.clip' : 'photos.photo');
  const at = item.takenAt;
  const when = at ? formatClockTime(at.getHours() * 60 + at.getMinutes(), clock) : null;
  const choices: ChipItem<PoseChoice>[] = [
    ...POSES.map((pose) => ({ value: pose, label: t(poseLabelKey(pose)) })),
    { value: NONE, label: t('photos.untagged') },
  ];
  return (
    <View className="flex-row items-center gap-3 py-2">
      <View className="w-14">
        <PickedThumb uri={item.uri} kind={item.kind} durationMs={item.durationMs} />
      </View>
      <View className="min-w-0 flex-1">
        <Text numberOfLines={1} className={META_TEXT}>
          {when ? `${kind} · ${when}` : kind}
        </Text>
        <View className="mt-1.5">
          <ChipRow<PoseChoice>
            items={choices}
            value={item.pose ?? NONE}
            onChange={(choice) => onTag(choice === NONE ? null : choice)}
            accessibilityLabel={t('photos.pose')}
          />
        </View>
        {failed ? (
          <Text className={`mt-1.5 ${withInk(HINT_TEXT, 'text-red-400')}`}>
            {t('photos.importUnreadable')}
          </Text>
        ) : null}
      </View>
      <IconButton
        icon={<XIcon color={muted} size={16} />}
        onPress={onRemove}
        accessibilityLabel={t('photos.importRemove', { item: when ? `${kind} · ${when}` : kind })}
        tone="ghost"
      />
    </View>
  );
};
