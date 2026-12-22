import { useLiveQuery } from '@/db/useLiveQuery';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';

import type { WorkoutStatus } from '@/db/schema';

import {
  ChevronRightIcon,
  DumbbellIcon,
  HistoryIcon,
  PlayIcon,
  SparksIcon,
} from '@/components/icons';
import { TabScreen } from '@/components/TabScreen';
import {
  BlockingOverlay,
  Card,
  FadeInUp,
  HoldButton,
  NavRow,
  PressableScale,
  SectionSkeleton,
  SkeletonCard,
  useToast,
  SectionLabel,
} from '@/components/ui';
import { CARD_TITLE, ITEM_TITLE, LEAD_TEXT, META_TEXT } from '@/components/ui/typography';
import { useAuth } from '@/features/auth/auth-context';
import { HowItWorksLink } from '@/features/docs/HowItWorksLink';
import { ManualButton } from '@/features/manuals/ManualButton';
import { TrainingDataCard } from '@/features/plan/TrainingDataCard';
import { isRmTestWeek } from '@/features/training/progression';
import { presetProgramCopy } from '@/features/training/programs';
import { SplitPreviewSheet } from '@/features/training/components/SplitPreviewSheet';
import { SplitRow } from '@/features/training/components/SplitRow';
import { StartButton } from '@/features/training/components/StartButton';
import { abandonEnrollment } from '@/features/training/enroll';
import { InjuriesSection } from '@/features/training/injuries/components/InjuriesSection';
import { useInjuryLocks } from '@/features/training/injuries/useInjuryLocks';
import { trainingJumps } from '@/features/training/jumps';
import {
  WEEKDAY_KEY,
  dayDisplayName,
  routineDisplayName,
  scheduleLabel,
} from '@/features/training/labels';
import { TRAINING_MANUALS } from '@/features/training/manuals';
import { ownProgramsQuery, recommendedProgramsQuery } from '@/features/training/programs.repo';
import { resumableEnrollmentsQuery, resumePlace } from '@/features/training/resume.repo';
import {
  carriedOverFrom,
  nextPendingSplit,
  weekdayOfDate,
  type ScheduledDay,
} from '@/features/training/schedule';
import {
  activeWorkoutQuery,
  completedDaysQuery,
  freeSessionsQuery,
} from '@/features/training/session.repo';
import { useEnrollment } from '@/features/training/useEnrollment';
import { useResumeProgram } from '@/features/training/useResumeProgram';
import { useStartFreeSession } from '@/features/training/useStartFreeSession';
import { useStartSplit } from '@/features/training/useStartSplit';
import { useI18n, useT } from '@/i18n';
import { useBlockingTask } from '@/lib/useBlockingTask';
import { useTheme } from '@/theme/theme-context';

/**
 * Train tab, the daily work, one heading per section: the current program first
 * — the split up next with its Start, the rest of the week to read — or, with
 * none, the ended one to continue; then the free session and the way to every
 * program (`/training/programs`, owner's request 2026-12-21: the catalogue made
 * the tab a long scroll; with nothing running the programs come first), the
 * warm-ups, injuries and the training data, last. Splits come up IN ORDER: a
 * split whose weekday passed is still the one up next (carried over), so the
 * plan is finished rather than left with a hole. Another split of the week can
 * be trained today instead, from its preview (a swap: the one up next stays next).
 */
const Training = () => {
  const router = useRouter();
  const t = useT();
  const { locale } = useI18n();
  const toast = useToast();
  const { user } = useAuth();
  const { brand, muted } = useTheme();
  const userId = user?.id ?? '';

  // Arriving from a finished session: hold the wait the workout screen was
  // already showing until this tab has its data, so the hand-off is one screen
  // rather than a flash of a half-built list.
  const { settling } = useLocalSearchParams<{ settling?: string }>();
  const [settled, setSettled] = useState(settling !== '1');

  const { enrollment, structure, loaded } = useEnrollment(userId);
  const { data: actives } = useLiveQuery(activeWorkoutQuery(userId), [userId]);
  const { data: recommended } = useLiveQuery(recommendedProgramsQuery(), []);
  const { data: own } = useLiveQuery(ownProgramsQuery(userId), [userId]);
  const activeWorkout = actives[0] ?? null;
  // An ended program to pick back up (owner's request, 2026-12-21): offered while none runs.
  const { data: resumables } = useLiveQuery(resumableEnrollmentsQuery(userId), [userId]);
  const { data: freeSessions } = useLiveQuery(freeSessionsQuery(userId), [userId]);
  // Live, so a session deleted from the history un-greys its split on return.
  const { data: completedRows } = useLiveQuery(
    completedDaysQuery(enrollment?.id ?? '', enrollment?.currentWeek ?? 0),
    [enrollment?.id, enrollment?.currentWeek],
  );

  if (!settled && loaded) setSettled(true);

  // Starting runs Home's flow too (`useStartSplit`); abandoning is this tab's alone.
  const starter = useStartSplit(userId);
  const freeStarter = useStartFreeSession(userId);
  const resumer = useResumeProgram(userId);
  const blocking = useBlockingTask<'abandoning'>();
  // A split opened to read (the ones not up yet, and the ones already done).
  const [preview, setPreview] = useState<ScheduledDay | null>(null);
  // Its exercises that load a problem the lifter reported say so (owner's call, 2026-12-10).
  const locks = useInjuryLocks(userId);
  // The plan as a card: built when asked for, from the current phase's splits.
  // Snapshot on focus: an overnight tab shows the right day without a clock read in render.
  const [now, setNow] = useState(() => new Date());
  useFocusEffect(useCallback(() => setNow(new Date()), []));
  const today = weekdayOfDate(now);

  if (!user) return null;

  const days = structure?.days ?? [];
  const ordered = [...days].sort((a, b) => a.orderIndex - b.orderIndex);
  const resolvedIds = new Set(completedRows.map((r) => r.dayId));
  const pending = nextPendingSplit(days, resolvedIds);
  const activeProgramId = structure?.program?.id ?? null;
  // The catalogue's counts, the program running now left out as the catalogue leaves it.
  const readyCount = recommended.filter((p) => p.id !== activeProgramId).length;
  const ownCount = own.filter((p) => p.id !== activeProgramId).length;

  const resolvedStatus = new Map<string, WorkoutStatus>(
    completedRows.map((r) => [r.dayId, r.status]),
  );
  const resolvedAs = (dayId: string): 'done' | 'skipped' | null => {
    const status = resolvedStatus.get(dayId);
    return status === 'completed' ? 'done' : status === 'skipped' ? 'skipped' : null;
  };
  // The split up next was planned for a weekday that passed: say so, it is carried over.
  const carriedNote = (day: ScheduledDay) => {
    const from = carriedOverFrom(day.weekday, today);
    return from != null ? t('training.carriedOver', { day: t(WEEKDAY_KEY[from]) }) : null;
  };

  // Both flows write a tree of rows synchronously; the overlay paints first so
  // the tap never looks ignored. `onGo` runs once the start goes ahead (after
  // the recovery warning, if it asked).
  const begin = (dayId: string, onGo?: () => void) => {
    const routine = structure?.currentRoutine;
    if (enrollment && routine) starter.start(enrollment, routine, dayId, { onGo });
  };
  // A split of the week not trained yet can be trained today in place of the
  // one up next: it counts for its own slot, and the one up next stays next.
  const swapFor = (day: ScheduledDay) =>
    pending && day.id !== pending.id && !resolvedIds.has(day.id)
      ? {
          next: dayDisplayName(pending, t),
          disabled: playDisabled,
          onStart: () => begin(day.id, () => setPreview(null)),
        }
      : null;

  const abandon = () => {
    if (!enrollment) return;
    blocking.start('abandoning', () => {
      abandonEnrollment(enrollment.id);
      toast.info(t('training.abandonedToast'));
    });
  };

  const playDisabled = !!activeWorkout;
  const enrolled = loaded && !!enrollment && !!structure?.program;
  const openWarmups = () => router.push('/training/warmups');
  const openPrograms = () => router.push('/training/programs');

  // The newest ended program, while none runs: where it stood, read once per enrollment row.
  const ended = loaded && !enrollment ? (resumables[0] ?? null) : null;
  const endedName = ended
    ? (presetProgramCopy(ended.enrollment.programId, locale)?.name ?? ended.programName)
    : '';
  const endedPlace = ended ? resumePlace(ended.enrollment, t) : null;

  // The way to every program: a card that asks for one while nothing runs, a row otherwise.
  const programsEntry = (
    <>
      <SectionLabel
        label={t('programs.title')}
        anchor="programs"
        className={enrolled || ended ? undefined : 'mt-0'}
        // After the free session's row, a line; under a program's card, its edge is enough.
        rule={enrolled}
      />
      {enrolled || ended ? (
        <NavRow
          icon={<SparksIcon color={muted} size={20} />}
          title={t('programs.entry')}
          line={t('programs.entrySub', { ready: readyCount, own: ownCount })}
          onPress={openPrograms}
        />
      ) : (
        <PressableScale onPress={openPrograms}>
          <Card className="flex-row items-center border-brand/30 bg-brand/10">
            <View className="mr-4 h-11 w-11 items-center justify-center rounded-field bg-brand/15">
              <SparksIcon color={brand} size={22} />
            </View>
            <View className="min-w-0 flex-1 pr-2">
              <Text className={CARD_TITLE}>{t('programs.chooseTitle')}</Text>
              <Text className={`mt-0.5 ${LEAD_TEXT}`}>{t('programs.chooseSub')}</Text>
            </View>
            <ChevronRightIcon color={brand} />
          </Card>
        </PressableScale>
      )}
      {/* Nothing running: the guide to programs and the week, a quieter second way on. */}
      {enrolled || ended ? null : (
        <HowItWorksLink docId="how-training-programs#finding-a-program" className="mt-1" />
      )}
    </>
  );

  // A session tied to no program (owner's request, 2026-12-21): one row and its Start.
  const freeEntry = (
    <>
      {/* Ruled only after the programs' row: under a card, the card's edge parts them. */}
      <SectionLabel label={t('freeSession.title')} anchor="free" rule={!enrolled && !!ended} />
      {/* NavRow's geometry (the 44 dp tile, the text at the same x), its Start for a chevron. */}
      <View className="min-h-11 flex-row items-center py-2">
        <View className="mr-4 h-11 w-11 items-center justify-center rounded-field bg-ink-800">
          <DumbbellIcon color={muted} size={20} />
        </View>
        <View className="min-w-0 flex-1 pr-2">
          <Text numberOfLines={2} className={ITEM_TITLE}>
            {t('freeSession.rowTitle')}
          </Text>
          <Text className={`mt-0.5 ${LEAD_TEXT}`}>{t('freeSession.rowSub')}</Text>
        </View>
        <StartButton
          accessibilityLabel={t('freeSession.start')}
          disabled={playDisabled}
          onPress={freeStarter.start}
        />
      </View>
      {/* With a program the history is its card's "Sessions"; without one, it is here. */}
      {!enrolled && freeSessions.length ? (
        <NavRow
          icon={<HistoryIcon color={muted} size={20} />}
          title={t('freeSession.history')}
          onPress={() => router.push('/training/history')}
        />
      ) : null}
    </>
  );

  return (
    <TabScreen title={t('tab.train')} jump={trainingJumps({ program: enrolled, resume: !!ended })}>
      {activeWorkout ? (
        <FadeInUp>
          <PressableScale
            onPress={() =>
              router.push({ pathname: '/training/workout/[id]', params: { id: activeWorkout.id } })
            }
          >
            <View className="mb-4 flex-row items-center rounded-card border border-brand/30 bg-brand/10 p-5">
              <View className="mr-4 h-11 w-11 items-center justify-center rounded-field bg-brand/15">
                <PlayIcon color={brand} size={22} />
              </View>
              <View className="flex-1">
                <Text className="text-base font-sans-bold text-brand">{t('training.resume')}</Text>
                <Text className={`mt-0.5 ${LEAD_TEXT}`}>{t('training.resumeBody')}</Text>
              </View>
              <ChevronRightIcon color={brand} />
            </View>
          </PressableScale>
        </FadeInUp>
      ) : null}

      {!loaded ? (
        // The program's section and the one under it, at their own heights and spacing.
        <>
          <SectionSkeleton className="mt-0">
            <SkeletonCard lines={2} rows={3} />
          </SectionSkeleton>
          <SectionSkeleton lead={1}>
            <SkeletonCard rows={2} />
          </SectionSkeleton>
        </>
      ) : null}

      {loaded && enrollment && structure?.program ? (
        <FadeInUp delay={60}>
          <SectionLabel
            label={t('training.currentProgram')}
            anchor="program"
            info={<ManualButton manual={TRAINING_MANUALS.program} />}
            className="mt-0"
          />
          <Card>
            <Text className={CARD_TITLE}>
              {presetProgramCopy(structure.program.id, locale)?.name ?? structure.program.name}
            </Text>
            <Text className={`mt-0.5 ${META_TEXT}`}>
              {structure.currentRoutine
                ? `${routineDisplayName(structure.currentRoutine, t)} · `
                : ''}
              {t('training.weekOf', { week: structure.programWeek, total: structure.totalWeeks })}
            </Text>
            {/* The block's test week: informational (sky), a tap opens the guide on how. */}
            {isRmTestWeek(structure.currentRoutine, enrollment.currentWeek) ? (
              <PressableScale
                onPress={() =>
                  router.push({ pathname: '/docs/[id]', params: { id: 'when-to-test-rm' } })
                }
                accessibilityRole="button"
                // A 25 dp pill: the slop takes it past the 44 dp floor.
                hitSlop={{ top: 10, bottom: 10 }}
                className="mt-2 self-start rounded-full border border-info/30 bg-info/10 px-3 py-1"
              >
                <Text className="text-xs font-sans-semibold text-info">
                  {t('training.rmTestWeek')}
                </Text>
              </PressableScale>
            ) : null}

            {pending ? (
              <>
                <Text accessibilityRole="header" className={`mb-2 mt-5 ${CARD_TITLE}`}>
                  {t(pending.weekday === today ? 'training.today' : 'training.upNext')}
                </Text>
                <SplitRow
                  name={dayDisplayName(pending, t)}
                  label={scheduleLabel(pending, t)}
                  note={carriedNote(pending)}
                  emphasis="next"
                  disabled={playDisabled}
                  onPlay={() => begin(pending.id)}
                  onOpen={() => setPreview(pending)}
                />
              </>
            ) : null}

            {ordered.length > 1 ? (
              <>
                <Text accessibilityRole="header" className={`mt-5 ${CARD_TITLE}`}>
                  {t('training.thisWeek')}
                </Text>
                <Text className={`mb-2 mt-0.5 ${LEAD_TEXT}`}>{t('training.inOrderHint')}</Text>
                {/* Rows on the card's surface between hairlines, never boxes inside it. */}
                {ordered
                  .filter((day) => day.id !== pending?.id)
                  .map((day, i) => (
                    <SplitRow
                      key={day.id}
                      name={dayDisplayName(day, t)}
                      label={scheduleLabel(day, t)}
                      emphasis="other"
                      resolved={resolvedAs(day.id)}
                      onOpen={() => setPreview(day)}
                      className={i > 0 ? 'border-t border-ink-700' : ''}
                    />
                  ))}
              </>
            ) : null}

            {/* A row of the card set apart by a hairline, not a box inside it. */}
            <View className="mt-4 border-t border-ink-700 pt-1">
              <NavRow
                onCard
                icon={<HistoryIcon color={muted} size={20} />}
                title={t('training.sessions')}
                line={t('training.sessionsSub')}
                onPress={() => router.push('/training/history')}
              />
            </View>

            <View className="mt-4">
              <HoldButton
                size="sm"
                label={t('training.holdAbandon')}
                disabled={playDisabled}
                onComplete={abandon}
              />
            </View>
          </Card>
        </FadeInUp>
      ) : null}

      {/* An ended program, picked up where it was left (owner's request, 2026-12-21). */}
      {ended ? (
        <FadeInUp delay={60}>
          <SectionLabel label={t('resume.title')} anchor="program" className="mt-0" />
          <Card className="flex-row items-center gap-3">
            <PressableScale
              className="min-w-0 flex-1"
              onPress={() =>
                router.push({
                  pathname: '/training/program/[id]',
                  params: { id: ended.enrollment.programId },
                })
              }
            >
              <Text className={CARD_TITLE} numberOfLines={2}>
                {endedName}
              </Text>
              {endedPlace ? <Text className={`mt-0.5 ${META_TEXT}`}>{endedPlace}</Text> : null}
            </PressableScale>
            <StartButton
              label={t('resume.cta')}
              accessibilityLabel={t('resume.ctaNamed', { name: endedName })}
              disabled={playDisabled}
              onPress={() => resumer.resume(ended.enrollment)}
            />
          </Card>
        </FadeInUp>
      ) : null}

      {/* The daily work first; with nothing to run, the programs before the free session. */}
      {loaded && enrolled ? (
        <>
          {freeEntry}
          {programsEntry}
        </>
      ) : loaded ? (
        <>
          {programsEntry}
          {freeEntry}
        </>
      ) : null}

      {/* Around the session: the work most people skip, one tap from the plan. */}
      <SectionLabel label={t('warmup.title')} anchor="warmups" rule />
      {/* The heading's one row sits on the surface: no card around a lone companion. */}
      <NavRow
        icon={<SparksIcon color={muted} size={20} />}
        title={t('warmup.sub')}
        line={t('warmup.trainHint')}
        onPress={openWarmups}
      />

      {/* Injuries & pain after the work around the session (owner's call, 2026-12-10). */}
      <InjuriesSection userId={user.id} />

      {/* The lifter's training in and out, LAST and one row (owner's call, 2026-12-03): its
          export, import and AI prompt open in a sheet. */}
      <TrainingDataCard userId={user.id} anchor="trainingData" />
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
        swap={preview ? swapFor(preview) : null}
        onClose={() => setPreview(null)}
        locks={locks}
      />
      <BlockingOverlay
        visible={
          starter.starting ||
          freeStarter.starting ||
          resumer.resuming ||
          blocking.busy !== null ||
          !settled
        }
        // One overlay for every task: each runs only the job it was handed.
        onShow={() => {
          starter.onShow();
          freeStarter.onShow();
          resumer.onShow();
          blocking.onShow();
        }}
        label={
          starter.starting || freeStarter.starting
            ? t('training.startingWorkout')
            : resumer.resuming
              ? t('resume.continuing')
              : blocking.busy === 'abandoning'
                ? t('training.abandoning')
                : t('training.finishing')
        }
      />
    </TabScreen>
  );
};

export default Training;
