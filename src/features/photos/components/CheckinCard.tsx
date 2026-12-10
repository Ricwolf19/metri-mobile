import { Pressable, Text, View } from 'react-native';

import { CheckIcon, ChevronRightIcon } from '@/components/icons';
import { Card, PressableScale, ScrollRow, TIGHT_GUTTER } from '@/components/ui';
import { CARD_TITLE, META_TEXT } from '@/components/ui/typography';
import type { ProgressPhoto, ProgressPose } from '@/db/schema';
import { siteLabelKey, type SiteId } from '@/features/body/sites';
import { useT } from '@/i18n';
import type { Units } from '@/lib/storage';
import { useDateFormat } from '@/lib/useDateFormat';
import { useNumberFormat } from '@/lib/useNumberFormat';
import { useTheme } from '@/theme/theme-context';

import { photoForPose, poseLabelKey, POSES, type TimelineFilter } from '../checkins';
import { avgWeightText, bytesText, mediaLabel, phaseLine, siteText, totalBytes } from '../format';
import type { ProgressEntry } from '../useProgressLog';
import { MediaThumb } from './MediaThumb';
import { PoseSlot } from './PoseSlot';

/** The timeline is picking check-ins (to delete many at once): a tap toggles, nothing opens. */
type Selection = { selected: boolean; onToggle: () => void };

type Props = {
  entry: ProgressEntry;
  filter: TimelineFilter;
  keySite: SiteId;
  units: Units;
  onOpen: (checkinId: string) => void;
  onOpenMedia: (mediaId: string) => void;
  onAddPose: (checkinId: string, pose: ProgressPose) => void;
  /** A long press on the header starts picking, with this check-in picked. */
  onStartSelect?: (checkinId: string) => void;
  selection?: Selection;
};

/** The round check a picked card shows where its chevron was: a shape, never colour alone. */
const SelectMark = ({ selected }: { selected: boolean }) => {
  const { brandContrast } = useTheme();
  return (
    <View
      className={`h-6 w-6 items-center justify-center rounded-full border-2 ${
        selected ? 'border-brand bg-brand' : 'border-ink-500'
      }`}
    >
      {selected ? <CheckIcon color={brandContrast} size={14} strokeWidth={3} /> : null}
    </View>
  );
};

/**
 * One check-in on the timeline: its date, the phase week and what the body
 * log said that week, then what it holds for the filter in force — every pose
 * slot in capture order (an empty one opens the camera on it) with photos that
 * have no pose and the clips under them, ONE pose large beside the numbers, or
 * only the clips. The header opens the check-in, a thumbnail opens that photo
 * or clip; a long press on the header starts picking check-ins, and while
 * picking the whole card is one checkbox.
 */
export const CheckinCard = ({
  entry,
  filter,
  keySite,
  units,
  onOpen,
  onOpenMedia,
  onAddPose,
  onStartSelect,
  selection,
}: Props) => {
  const t = useT();
  const { dateKey } = useDateFormat();
  const { style } = useNumberFormat();
  const { muted } = useTheme();
  const { checkin, stats } = entry;
  const date = dateKey(checkin.date);
  const phase = phaseLine(t, stats);
  const avg = avgWeightText(stats, units, style);
  const site = siteText(stats.siteCm, units, style);
  const pills = [
    avg ? t('photos.weekAvg', { value: avg }) : null,
    site ? `${t(siteLabelKey(keySite))} ${site}` : null,
  ].filter((p): p is string => p !== null);
  const bytes = totalBytes([...entry.photos, ...entry.videos]);
  const meta = [phase, bytes > 0 ? bytesText(bytes, style) : null].filter(Boolean).join(' · ');

  // Under the pose slots: photos without a pose, then the clips.
  const extras =
    filter === 'video' ? entry.videos : [...entry.photos.filter((p) => !p.pose), ...entry.videos];

  const open = () => onOpen(checkin.id);
  const startSelect = onStartSelect ? () => onStartSelect(checkin.id) : undefined;

  const facts = (
    <>
      <Text numberOfLines={1} className={CARD_TITLE} accessibilityRole="header">
        {date}
      </Text>
      {meta ? (
        <Text numberOfLines={1} className={`mt-0.5 ${META_TEXT}`}>
          {meta}
        </Text>
      ) : null}
      {pills.length ? (
        <View className="mt-2 flex-row gap-1.5">
          {pills.map((pill) => (
            <View
              key={pill}
              className="min-w-0 shrink rounded-full border border-ink-700 bg-ink-900 px-2 py-0.5"
            >
              <Text numberOfLines={1} className="font-mono-medium text-[11px] text-ink-200">
                {pill}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
    </>
  );

  // An untagged photo or a clip in the strip under the slots.
  const extraThumb = (m: ProgressPhoto, width: string) => (
    <Pressable
      key={m.id}
      onPress={() => onOpenMedia(m.id)}
      accessibilityRole="button"
      accessibilityLabel={mediaLabel(t, m)}
      className={width}
    >
      <MediaThumb media={m} />
    </Pressable>
  );

  const header = selection ? (
    <View className="min-h-11 flex-row items-center">
      <View className="min-w-0 flex-1 pr-2">{facts}</View>
      <SelectMark selected={selection.selected} />
    </View>
  ) : (
    <PressableScale
      onPress={open}
      onLongPress={startSelect}
      accessibilityRole="button"
      accessibilityLabel={t('photos.openCheckin', { date })}
      accessibilityActions={startSelect ? [{ name: 'select', label: t('photos.select') }] : []}
      onAccessibilityAction={startSelect}
      className="min-h-11 flex-row items-center"
    >
      <View className="min-w-0 flex-1 pr-2">{facts}</View>
      <ChevronRightIcon color={muted} size={18} />
    </PressableScale>
  );

  const body = (() => {
    if (filter !== 'all' && filter !== 'video') {
      const photo = photoForPose(entry, filter);
      return (
        <Card padded={false} className="flex-row items-center gap-4 p-3">
          {photo ? (
            <Pressable
              onPress={() => onOpenMedia(photo.id)}
              accessibilityRole="button"
              accessibilityLabel={mediaLabel(t, photo)}
              className="w-28"
            >
              <MediaThumb media={photo} />
            </Pressable>
          ) : null}
          <View className="min-w-0 flex-1">{header}</View>
        </Card>
      );
    }
    return (
      <Card padded={false} className="p-4">
        {header}

        {filter === 'all' ? (
          <View className="mt-3 flex-row gap-1.5">
            {POSES.map((pose) => {
              const photo = photoForPose(entry, pose);
              return photo ? (
                <Pressable
                  key={pose}
                  onPress={() => onOpenMedia(photo.id)}
                  accessibilityRole="button"
                  accessibilityLabel={mediaLabel(t, photo)}
                  className="flex-1"
                >
                  <MediaThumb media={photo} />
                </Pressable>
              ) : (
                <Pressable
                  key={pose}
                  onPress={() => onAddPose(checkin.id, pose)}
                  accessibilityRole="button"
                  accessibilityLabel={t('photos.addPose', { pose: t(poseLabelKey(pose)) })}
                  className="flex-1"
                >
                  <PoseSlot />
                </Pressable>
              );
            })}
          </View>
        ) : null}

        {extras.length ? (
          <View className="mt-3">
            {/* Through the card's own p-4, to its edge. */}
            <ScrollRow className="gap-1.5" bleed={TIGHT_GUTTER}>
              {extras.map((m) => extraThumb(m, filter === 'video' ? 'w-20' : 'w-16'))}
            </ScrollRow>
          </View>
        ) : null}
      </Card>
    );
  })();

  if (!selection) return <View className="mb-3">{body}</View>;

  // Picking: the card is one checkbox, its thumbnails and slots out of reach.
  return (
    <Pressable
      onPress={selection.onToggle}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selection.selected }}
      accessibilityLabel={[date, meta].filter(Boolean).join(', ')}
      className="mb-3"
    >
      <View pointerEvents="none" importantForAccessibility="no-hide-descendants">
        {body}
      </View>
      {selection.selected ? (
        <View
          pointerEvents="none"
          className="absolute inset-0 rounded-card border-2 border-brand"
        />
      ) : null}
    </Pressable>
  );
};
