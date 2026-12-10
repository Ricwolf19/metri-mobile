import { Text, View } from 'react-native';

import { BadgeRow } from '@/components/ui';
import { ITEM_TITLE, META_TEXT } from '@/components/ui/typography';
import { useI18n, useT } from '@/i18n';

import { LockTag } from '../injuries/components/LockTag';
import { NO_LOCKS, type LockIndex } from '../injuries/locks';
import { setGroupLine } from '../labels';
import { badgeDetail, badgeLabel } from '../programs/badge-copy';
import type { SplitPreviewRow } from '../session.repo';
import { formatRest } from '../session-timeline';

import { ExerciseDocButton } from './ExerciseDocButton';

/**
 * A split's exercises as a session would open them, to READ: the name with its
 * technique guide one tap away, each set group with its effort, the rest and
 * the cues (a pause spelled out, as on the session card). The Train tab's preview of a split not up yet and a
 * program's quick view both draw it. An exercise that loads a problem the
 * lifter reported carries its lock under the name (owner's call, 2026-12-10).
 */
export const SplitExercises = ({
  rows,
  onOpenExercise,
  locks = NO_LOCKS,
}: {
  rows: SplitPreviewRow[];
  /** Called before an exercise's guide opens — the host sheet closes on it. */
  onOpenExercise: () => void;
  /** The lifter's active problems (`useInjuryLocks`). */
  locks?: LockIndex;
}) => {
  const t = useT();
  const { locale } = useI18n();
  if (!rows.length) {
    return <Text className="text-center text-sm text-ink-300">{t('training.empty')}</Text>;
  }
  return (
    // One subject, the split: its exercises are rows on the sheet between hairlines,
    // never a box each (owner's call, 2026-12-03).
    <View>
      {rows.map((row, i) => {
        const multi = row.groups.length > 1;
        const lock = locks.lockOf(row.exerciseId);
        return (
          <View
            key={`${row.exerciseId}-${i}`}
            className={['flex-row gap-3 py-3', i > 0 ? 'border-t border-ink-700' : ''].join(' ')}
          >
            <Text className={`w-5 pt-0.5 font-mono-medium ${META_TEXT}`}>{i + 1}</Text>
            <View className="min-w-0 flex-1">
              <View className="flex-row items-start gap-3">
                <Text className={`min-w-0 flex-1 pt-1.5 ${ITEM_TITLE}`}>{row.name}</Text>
                <ExerciseDocButton exerciseId={row.exerciseId} size={16} onOpen={onOpenExercise} />
              </View>
              {lock ? <LockTag lock={lock} className="mt-1" /> : null}
              {row.groups.map((g, gi) => (
                <Text key={gi} className="mt-1 font-mono-medium text-xs text-ink-300">
                  {setGroupLine(
                    g,
                    multi ? (gi === 0 ? t('training.topSet') : t('training.backOff')) : null,
                    t,
                  )}
                </Text>
              ))}
              {row.restSeconds ? (
                <Text className={`mt-1 ${META_TEXT}`}>
                  {t('training.rest')} {formatRest(row.restSeconds)}
                </Text>
              ) : null}
              {row.badges.length ? (
                <View className="mt-2">
                  <BadgeRow
                    mono
                    tone="brand"
                    items={row.badges.map((b, bi) => {
                      const detail = badgeDetail(b, locale);
                      const label = badgeLabel(b, locale);
                      return detail
                        ? {
                            value: `${b}-${bi}`,
                            label: `${label} · ${detail}`,
                            tone: 'info' as const,
                          }
                        : { value: `${b}-${bi}`, label };
                    })}
                  />
                </View>
              ) : null}
            </View>
          </View>
        );
      })}
    </View>
  );
};
