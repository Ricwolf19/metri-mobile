import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Text, View } from 'react-native';

import { CheckIcon } from '@/components/icons';
import { TopBar } from '@/components/TopBar';
import {
  BlockingOverlay,
  Card,
  Deferred,
  Screen,
  SectionLabel,
  SectionSkeleton,
  SkeletonCard,
  Stat,
  StatRow,
  TextLink,
} from '@/components/ui';
import { HINT_TEXT, LEAD_TEXT, META_TEXT } from '@/components/ui/typography';
import { useLiveQuery } from '@/db/useLiveQuery';
import { useAuth } from '@/features/auth/auth-context';
import { LeaveTo } from '@/features/photos/components/LeaveTo';
import { sessionShareModel, type SessionShareData } from '@/features/share/models';
import { ShareCardPreview } from '@/features/share/ShareCardPreview';
import { ShareSheet } from '@/features/share/ShareSheet';
import { EffortCheckList } from '@/features/training/components/EffortCheckList';
import { ReopenSessionButton } from '@/features/training/components/ReopenSessionButton';
import { SessionTimeCard } from '@/features/training/components/SessionTimeCard';
import { SummaryExerciseSets } from '@/features/training/components/SummaryExerciseSets';
import { SummaryFooter } from '@/features/training/components/SummaryFooter';
import { SummaryRecords } from '@/features/training/components/SummaryRecords';
import { SummaryTopExercise } from '@/features/training/components/SummaryTopExercise';
import { SummaryVsLast } from '@/features/training/components/SummaryVsLast';
import { sessionAnomalies } from '@/features/training/effort-anomalies.repo';
import { effortModeFor } from '@/features/training/effort-mode';
import { enrollmentQuery } from '@/features/training/enroll';
import { isFreeSession } from '@/features/training/free-session';
import { dayDisplayName } from '@/features/training/labels';
import { PainCheck } from '@/features/training/injuries/components/PainCheck';
import { isBeginnerPreset } from '@/features/training/programs';
import { getWorkoutDay } from '@/features/training/programs.repo';
import { fromKgHalf } from '@/features/training/progression';
import { canReopenFromSummary } from '@/features/training/session-end';
import { durationText } from '@/features/training/session-report';
import { sessionReport } from '@/features/training/session-report.repo';
import {
  activeWorkoutQuery,
  reopenWorkout,
  setLogsQuery,
  workoutQuery,
} from '@/features/training/session.repo';
import { useI18n, useT } from '@/i18n';
import { useBlockingTask } from '@/lib/useBlockingTask';
import { useDateFormat } from '@/lib/useDateFormat';
import { useNumberFormat } from '@/lib/useNumberFormat';
import { useEquipmentUnits } from '@/lib/useUnits';
import { useTheme } from '@/theme/theme-context';

/**
 * What a finished session added up to — reached on its own when the last
 * planned set settles (`finished=1`, which also offers "Back to session" in
 * the top bar), or read later from a day's sessions. Owner-scoped: the route
 * is deep-linkable. Everything on it is computed by `sessionReport` from the
 * live rows; its card is the share template itself, live, and Share and Done
 * stay fixed at the bottom.
 */
const SessionSummaryScreen = () => {
  const { id, finished } = useLocalSearchParams<{ id: string; finished?: string }>();
  const logId = typeof id === 'string' ? id : '';
  const router = useRouter();
  const t = useT();
  const { locale } = useI18n();
  const { user } = useAuth();
  const userId = user?.id ?? '';
  const { brandContrast } = useTheme();
  const { date } = useDateFormat();
  const { num, style } = useNumberFormat();
  const { units: unit } = useEquipmentUnits();
  const blocking = useBlockingTask<'reopening'>();
  const [sharing, setSharing] = useState(false);

  // Deps are load-bearing (AGENTS.md): each query is bound to its arguments.
  const { data: logRows } = useLiveQuery(workoutQuery(logId), [logId]);
  const { data: sets } = useLiveQuery(setLogsQuery(logId), [logId]);
  const log = logRows[0] ?? null;
  const userProgramId = log?.userProgramId ?? '';
  const { data: enrollmentRows } = useLiveQuery(enrollmentQuery(userId, userProgramId), [
    userId,
    userProgramId,
  ]);
  const { data: actives } = useLiveQuery(activeWorkoutQuery(userId), [userId]);

  // The report re-reads whenever the rows it is built from change (a synced
  // set, a correction made after reopening). Only the owner's session is read.
  const owned = !!log && log.userId === userId;
  const signature = JSON.stringify([
    owned,
    log?.status,
    log?.durationSeconds,
    log?.updatedAt?.getTime(),
    sets.map((s) => [s.id, s.weightKg, s.reps, s.rir, s.isFailure, s.isWarmup]),
  ]);
  const report = useMemo(
    () => (owned ? sessionReport(logId, userId, locale) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [logId, userId, locale, signature],
  );

  // The effort check: the patterns this session's ratings close (owner's request, 2026-12-21).
  // The beginner presets send every set to failure on purpose, so that is never a finding there.
  const programId = enrollmentRows[0]?.programId ?? null;
  const anomalies = useMemo(
    () =>
      owned && log?.status === 'completed'
        ? sessionAnomalies(
            userId,
            log,
            sets.filter((s) => !s.isWarmup).map((s) => s.exerciseId),
            { failureByDesign: isBeginnerPreset(programId) },
          )
        : [],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [userId, signature, programId],
  );

  if (!user || !log || log.userId !== user.id) return <LeaveTo href="/training" />;
  // Not finished (reopened elsewhere, a deep link into a live one): nothing to sum up.
  // While "Back to session" runs, the log reopens a frame before this screen is replaced.
  if (log.status !== 'completed' && blocking.busy === null) return <LeaveTo href="/training" />;
  if (!report) return null;

  // A free session has no split and no week: it says what it was (`free-session.ts`).
  const free = isFreeSession(log);
  const day = getWorkoutDay(log.workoutDayId);
  const splitName = free
    ? t('freeSession.title')
    : day
      ? dayDisplayName(day, t)
      : t('training.workout');
  const weekLine = free ? t('freeSession.sub') : t('training.weekN', { n: log.weekNumber });
  const enrollment = enrollmentRows[0] ?? null;
  const effortMode = free ? 'free' : effortModeFor(enrollment?.programId, enrollment?.effortMode);
  const { summary } = report;
  const prs = summary.exercises.filter((e) => e.isPr);
  // A card needs something logged: an empty session has nothing to share.
  const shareable = report.exercises.some((e) => e.sets.length);
  const shareData: SessionShareData = { summary, splitName, programLine: weekLine, unit };
  const fromFinish = finished === '1';
  const canReopen = canReopenFromSummary({
    log,
    fromFinish,
    openIds: actives.map((a) => a.id),
  });
  const nameOf = (exerciseId: string) =>
    report.exercises.find((e) => e.exerciseId === exerciseId)?.name ?? exerciseId;

  // From a finish the Train tab is where the session came from: `dismissTo` goes
  // back down to it (a replace stacked a second one) and `settling` holds the
  // wait while it re-reads. Read later, this screen goes back where it was opened.
  const leave = () => {
    if (fromFinish || !router.canGoBack()) {
      router.dismissTo({ pathname: '/training', params: { settling: '1' } });
    } else router.back();
  };
  const reopen = () =>
    blocking.start(
      'reopening',
      () => {
        // Nested to nested: the session takes this screen's place. Refused (another
        // session opened meanwhile, from sync), it is never replaced into a closed
        // log: the workout screen would bounce to a tab and stack a second one.
        if (reopenWorkout(log.id, user.id)) {
          router.replace({ pathname: '/training/workout/[id]', params: { id: log.id } });
        } else {
          router.dismissTo({ pathname: '/training', params: { settling: '1' } });
        }
      },
      { keep: true },
    );

  return (
    <Screen
      scroll
      edges={['top']}
      contentClassName="px-5 pb-8"
      header={
        <TopBar
          showBack
          onBack={leave}
          title={t('training.summaryScreen')}
          subtitle={splitName}
          right={canReopen ? <ReopenSessionButton onPress={reopen} /> : undefined}
        />
      }
      footer={<SummaryFooter onShare={shareable ? () => setSharing(true) : null} onDone={leave} />}
    >
      <View className="items-center pt-3">
        <View className="h-14 w-14 items-center justify-center rounded-full bg-brand">
          <CheckIcon color={brandContrast} size={28} />
        </View>
        <Text
          accessibilityRole="header"
          className="mt-4 text-center text-2xl font-sans-bold text-ink-50"
        >
          {t('training.summaryTitle')}
        </Text>
        <Text className={`mt-1 text-center ${LEAD_TEXT}`}>
          {splitName} · {weekLine}
        </Text>
        {log.completedAt ? (
          <Text className={`mt-0.5 text-center ${META_TEXT}`}>{date(log.completedAt)}</Text>
        ) : null}
      </View>

      {/* Two by two: four stats in one row leave ~70 dp a column. */}
      <Card className="mt-6 gap-4">
        <StatRow>
          <Stat
            label={t('training.summaryDuration')}
            value={durationText(report.durationSeconds)}
          />
          <Stat
            label={t('training.summaryVolume')}
            value={num(fromKgHalf(report.volumeKg, unit))}
            unit={unit}
          />
        </StatRow>
        <StatRow>
          <Stat
            label={t('training.summarySets')}
            value={
              report.setsPlanned
                ? `${num(report.setsDone)}/${num(report.setsPlanned)}`
                : num(report.setsDone)
            }
          />
          <Stat label={t('training.summaryPrCount')} value={num(prs.length)} />
        </StatRow>
        {report.missedSets > 0 ? (
          <Text className="text-sm font-sans-semibold text-red-400">
            {t('training.missedSets')}: {num(report.missedSets)}
          </Text>
        ) : null}
        {/* A record count of 0 on a first session is the rule, not a bad day: say so. */}
        {summary.exercises.some((e) => e.baseline) ? (
          <View className="gap-1">
            <Text className={HINT_TEXT}>{t('record.baselineNote')}</Text>
            <TextLink
              size="sm"
              label={t('record.howLink')}
              onPress={() =>
                router.push({ pathname: '/docs/[id]', params: { id: 'records-and-suggestions' } })
              }
            />
          </View>
        ) : null}
      </Card>

      {/* Right after a finish only: any pain? Quick, and skippable (owner's call, 2026-12-10). */}
      {fromFinish ? <PainCheck userId={user.id} /> : null}

      {summary.top ? <SummaryTopExercise top={summary.top} unit={unit} /> : null}

      {/* The card itself, live: the template the composer captures. A tap opens it. */}
      {shareable ? (
        <>
          <SectionLabel label={t('share.yourCard')} hint={t('share.yourCardHint')} />
          <ShareCardPreview
            model={sessionShareModel({ ...shareData, look: 'summary', format: 'story', t, style })}
            format="story"
            onPress={() => setSharing(true)}
          />
        </>
      ) : null}

      <SummaryRecords exercises={summary.exercises} unit={unit} />

      <Deferred
        id="summary.vsLast"
        fallback={
          <SectionSkeleton lead={1}>
            <SkeletonCard rows={4} />
          </SectionSkeleton>
        }
      >
        <SectionLabel
          label={t('training.summaryVsLast')}
          hint={
            report.vsLast
              ? t('training.summaryVsLastHint', {
                  when: [
                    t('training.weekN', { n: report.vsLast.weekNumber }),
                    report.vsLast.finishedAt ? date(report.vsLast.finishedAt) : null,
                  ]
                    .filter(Boolean)
                    .join(' · '),
                })
              : undefined
          }
        />
        <SummaryVsLast report={report} unit={unit} />
        {anomalies.length ? (
          <>
            <SectionLabel label={t('effortCheck.title')} hint={t('effortCheck.summaryHint')} />
            <EffortCheckList anomalies={anomalies} nameOf={nameOf} unit={unit} mode={effortMode} />
          </>
        ) : null}
      </Deferred>

      {report.timing ? (
        <Deferred
          id="summary.time"
          order={1}
          fallback={
            <SectionSkeleton lead={1}>
              <SkeletonCard stats={3} rows={2} />
            </SectionSkeleton>
          }
        >
          <SectionLabel label={t('training.timeTitle')} hint={t('training.timeHint')} />
          <SessionTimeCard timing={report.timing} nameOf={nameOf} />
        </Deferred>
      ) : null}

      {report.exercises.length ? (
        // Its height follows the session's exercises, so it is drawn by shape, never remembered.
        <Deferred
          order={2}
          fallback={
            <SectionSkeleton>
              <SkeletonCard rows={Math.min(report.exercises.length, 4)} />
            </SectionSkeleton>
          }
        >
          <SectionLabel label={t('training.summaryExercises')} />
          <SummaryExerciseSets exercises={report.exercises} unit={unit} mode={effortMode} />
        </Deferred>
      ) : null}

      <ShareSheet visible={sharing} onClose={() => setSharing(false)} data={shareData} />
      <BlockingOverlay
        visible={blocking.busy !== null}
        onShow={blocking.onShow}
        label={t('training.startingWorkout')}
      />
    </Screen>
  );
};

export default SessionSummaryScreen;
