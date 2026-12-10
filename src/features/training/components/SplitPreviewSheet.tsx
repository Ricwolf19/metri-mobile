import { useMemo } from 'react';
import { Text, View } from 'react-native';

import { PICKER_STOPS, ScrollArea, Sheet } from '@/components/ui';
import { LEAD_TEXT, META_TEXT } from '@/components/ui/typography';
import { useI18n, useT } from '@/i18n';

import type { LockIndex } from '../injuries/locks';
import { splitPreview } from '../session.repo';
import type { ScheduledDay } from '../schedule';

import { SplitExercises } from './SplitExercises';
import { StartButton } from './StartButton';

/** Training this split today in place of the one up next (a swap, never a skip). */
type SplitSwap = {
  /** The name of the split up next, which stays up next. */
  next: string;
  /** While a session is open nothing else starts. */
  disabled?: boolean;
  onStart: () => void;
};

type Props = {
  /** The split to read, with the program week its prescription is for; null when closed. */
  split: { day: ScheduledDay; weekNumber: number; title: string; subtitle: string | null } | null;
  /** Offered for a split of the week not trained yet while another is up next; absent elsewhere. */
  swap?: SplitSwap | null;
  onClose: () => void;
  /** The lifter's active problems: a locked exercise says so (`SplitExercises`). */
  locks?: LockIndex;
};

/**
 * A split's exercises for this week. Splits come up in order, and this is how
 * the others stay visible; one not trained yet can be trained TODAY instead of
 * the split up next (`swap`), its Start at the top beside what the swap does.
 */
export const SplitPreviewSheet = ({ split, swap = null, onClose, locks }: Props) => {
  const t = useT();
  const { locale } = useI18n();
  // Keyed on the id and week, not the object: the tab rebuilds `split` every render.
  const dayId = split?.day.id ?? null;
  const weekNumber = split?.weekNumber ?? 0;
  const rows = useMemo(
    () => (dayId ? splitPreview(dayId, weekNumber, locale) : []),
    [dayId, weekNumber, locale],
  );
  return (
    <Sheet visible={split !== null} onClose={onClose} snapPoints={PICKER_STOPS} openFull>
      <ScrollArea inSheet>
        <Text className="text-lg font-sans-bold text-ink-50">{split?.title ?? ''}</Text>
        {split?.subtitle ? (
          <Text className="mt-1 text-sm text-ink-300">{split.subtitle}</Text>
        ) : null}
        <Text className={`mt-1 ${META_TEXT}`}>{t('training.previewHint')}</Text>
        {swap && split ? (
          <View className="mt-4 flex-row items-center gap-3">
            <Text className={`min-w-0 flex-1 ${LEAD_TEXT}`}>
              {t('swapDay.lead', { next: swap.next })}
            </Text>
            <StartButton
              onPress={swap.onStart}
              disabled={swap.disabled}
              accessibilityLabel={t('swapDay.startLabel', { name: split.title, next: swap.next })}
            />
          </View>
        ) : null}
        <View className="mt-4">
          <SplitExercises rows={rows} onOpenExercise={onClose} locks={locks} />
        </View>
      </ScrollArea>
    </Sheet>
  );
};
