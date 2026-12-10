import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { PlaySolidIcon, WarningIcon } from '@/components/icons';
import { BlockingOverlay, Button, Card, SectionLabel, Skeleton } from '@/components/ui';
import { CARD_TITLE, LEAD_TEXT, META_TEXT } from '@/components/ui/typography';
import { useLiveQuery } from '@/db/useLiveQuery';
import { dateFromKey } from '@/features/training/adherence.repo';
import { SplitPreviewSheet } from '@/features/training/components/SplitPreviewSheet';
import { LOCK_HEX } from '@/features/training/injuries/locks';
import { useInjuryLocks } from '@/features/training/injuries/useInjuryLocks';
import { dayDisplayName, scheduleLabel, WEEKDAY_KEY } from '@/features/training/labels';
import { presetProgramCopy } from '@/features/training/programs';
import { carriedOverFrom, weekdayOfDate, type ScheduledDay } from '@/features/training/schedule';
import {
  activeWorkoutQuery,
  completedDaysQuery,
  splitPreview,
} from '@/features/training/session.repo';
import { useEnrollment } from '@/features/training/useEnrollment';
import { useStartSplit } from '@/features/training/useStartSplit';
import { useI18n, useT } from '@/i18n';
import { useTheme } from '@/theme/theme-context';

import { nextTraining } from '../next-training';

type Props = { userId: string; today: string };

/**
 * The training a lifter opens the app for: the session under way with
 * Continue, else the split up next (the Train tab's rule) with a compact Start
 * that runs the Train tab's own start flow. The row itself opens the split to
 * read, as it does there. With no program, the way to the Train tab.
 */
export const NextTrainingSection = ({ userId, today }: Props) => {
  const t = useT();
  const { locale } = useI18n();
  const router = useRouter();
  const { brandContrast } = useTheme();
  const { enrollment, structure, loaded } = useEnrollment(userId);
  const { data: actives } = useLiveQuery(activeWorkoutQuery(userId), [userId]);
  // Live, so a session finished or deleted moves Home on to the next split.
  const { data: completedRows } = useLiveQuery(
    completedDaysQuery(enrollment?.id ?? '', enrollment?.currentWeek ?? 0),
    [enrollment?.id, enrollment?.currentWeek],
  );
  const starter = useStartSplit(userId);
  // The split opened to read; null when the sheet is closed.
  const [preview, setPreview] = useState<ScheduledDay | null>(null);
  // The split's exercises that load a problem the lifter reported (owner's call, 2026-12-10).
  const locks = useInjuryLocks(userId);

  const state = nextTraining({
    loaded,
    openWorkout: actives[0] ?? null,
    enrolled: !!enrollment && !!structure?.program,
    days: structure?.days ?? [],
    resolved: new Set(completedRows.map((r) => r.dayId)),
  });
  const weekday = weekdayOfDate(dateFromKey(today));
  const program = structure?.program
    ? [
        presetProgramCopy(structure.program.id, locale)?.name ?? structure.program.name,
        t('training.weekOf', { week: structure.programWeek, total: structure.totalWeeks }),
      ].join(' · ')
    : null;

  const toTrain = () => router.navigate('/training');

  const body = (() => {
    switch (state.kind) {
      case 'loading':
        return <Skeleton className="h-24" />;
      case 'open':
        return (
          <View className="flex-row items-center rounded-card border border-brand/30 bg-brand/10 p-4">
            <View className="min-w-0 flex-1 pr-3">
              <Text className="font-mono-medium text-xs uppercase tracking-wider text-brand">
                {t('home.inProgress')}
              </Text>
              <Text className="mt-1 text-lg font-sans-bold text-ink-50">
                {state.day ? dayDisplayName(state.day, t) : t('training.resume')}
              </Text>
            </View>
            {/* Its own box: a compact button aligns itself to the top of a row. */}
            <View>
              <Button
                label={t('home.continue')}
                variant="brand"
                fullWidth={false}
                leftIcon={<PlaySolidIcon color={brandContrast} size={16} />}
                onPress={() =>
                  router.push({
                    pathname: '/training/workout/[id]',
                    params: { id: state.workoutId },
                  })
                }
              />
            </View>
          </View>
        );
      case 'next': {
        const { day } = state;
        const name = dayDisplayName(day, t);
        const routine = structure?.currentRoutine ?? null;
        // A split whose weekday passed is still the one up next: say it is carried over.
        const from = carriedOverFrom(day.weekday, weekday);
        const carried =
          from != null ? t('training.carriedOver', { day: t(WEEKDAY_KEY[from]) }) : null;
        // Read only while a problem is active: a few indexed rows.
        const lockedHere =
          locks.active.length && enrollment
            ? splitPreview(day.id, enrollment.currentWeek, locale).filter((r) =>
                locks.lockOf(r.exerciseId),
              ).length
            : 0;
        const lockedLine = lockedHere ? t('injury.programNotice', { n: lockedHere }) : null;
        return (
          <View className="flex-row items-center rounded-card border border-brand/30 bg-brand/10 p-4">
            <Pressable
              onPress={() => setPreview(day)}
              accessibilityRole="button"
              accessibilityLabel={[name, program, carried, lockedLine].filter(Boolean).join('. ')}
              accessibilityHint={t('home.previewHint')}
              className="min-w-0 flex-1 pr-3"
            >
              <Text className="font-mono-medium text-xs uppercase tracking-wider text-brand">
                {t(day.weekday === weekday ? 'training.today' : 'training.upNext')}
              </Text>
              <Text className="mt-1 text-lg font-sans-bold text-ink-50">{name}</Text>
              {program ? <Text className={`mt-0.5 ${META_TEXT}`}>{program}</Text> : null}
              {carried ? <Text className="mt-0.5 text-xs text-info">{carried}</Text> : null}
              {lockedLine ? (
                <View className="mt-1 flex-row items-center gap-1.5">
                  <WarningIcon color={LOCK_HEX} size={13} />
                  <Text className="min-w-0 shrink text-xs font-sans-semibold text-red-400">
                    {lockedLine}
                  </Text>
                </View>
              ) : null}
            </Pressable>
            <View>
              <Button
                label={t('training.start')}
                accessibilityLabel={t('training.playSplit', { name })}
                variant="brand"
                fullWidth={false}
                disabled={!enrollment || !routine}
                leftIcon={<PlaySolidIcon color={brandContrast} size={16} />}
                onPress={() => {
                  if (enrollment && routine) starter.start(enrollment, routine, day.id);
                }}
              />
            </View>
          </View>
        );
      }
      case 'weekDone':
        return (
          <Card>
            <Text className={CARD_TITLE}>{t('home.weekDoneTitle')}</Text>
            {program ? <Text className={`mt-0.5 ${META_TEXT}`}>{program}</Text> : null}
            <Text className={`mt-2 ${LEAD_TEXT}`}>{t('home.weekDoneBody')}</Text>
            <View className="mt-4">
              <Button label={t('home.openTrain')} variant="secondary" onPress={toTrain} />
            </View>
          </Card>
        );
      case 'none':
        return (
          <Card>
            <Text className={CARD_TITLE}>{t('home.noProgramTitle')}</Text>
            <Text className={`mt-1 ${LEAD_TEXT}`}>{t('home.noProgramBody')}</Text>
            <View className="mt-4">
              <Button label={t('home.choosePlan')} variant="brandSoft" onPress={toTrain} />
            </View>
          </Card>
        );
    }
  })();

  return (
    <>
      {/* First on Home (owner's call, 2026-12-03): the reason the app is opened. */}
      <SectionLabel label={t('home.training')} className="mt-0" />
      {body}
      <SplitPreviewSheet
        split={
          preview && enrollment
            ? {
                day: preview,
                weekNumber: enrollment.currentWeek,
                title: dayDisplayName(preview, t),
                subtitle: scheduleLabel(preview, t),
              }
            : null
        }
        onClose={() => setPreview(null)}
        locks={locks}
      />
      <BlockingOverlay
        visible={starter.starting}
        onShow={starter.onShow}
        label={t('training.startingWorkout')}
      />
    </>
  );
};
