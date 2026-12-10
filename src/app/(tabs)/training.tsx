import { useLiveQuery } from '@/db/useLiveQuery';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';

import type { WorkoutStatus } from '@/db/schema';

import {
  ChevronRightIcon,
  HistoryIcon,
  PlayIcon,
  PlusIcon,
  ScanQrIcon,
  SparksIcon,
} from '@/components/icons';
import { TabScreen } from '@/components/TabScreen';
import {
  BlockingOverlay,
  Card,
  ClampedText,
  FadeInUp,
  HoldButton,
  PressableScale,
  Skeleton,
  useToast,
  SectionLabel,
} from '@/components/ui';
import { CARD_TITLE, HINT_TEXT, ITEM_TITLE, LEAD_TEXT } from '@/components/ui/typography';
import { useAuth } from '@/features/auth/auth-context';
import { ManualButton } from '@/features/manuals/ManualButton';
import { TrainingDataCard } from '@/features/plan/TrainingDataCard';
import { isRmTestWeek } from '@/features/training/progression';
import { ProgramSection } from '@/features/training/components/ProgramSection';
import { isHomePreset, presetProgramCopy } from '@/features/training/programs';
import { SplitPreviewSheet } from '@/features/training/components/SplitPreviewSheet';
import { SplitRow } from '@/features/training/components/SplitRow';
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
import {
  carriedOverFrom,
  nextPendingSplit,
  weekdayOfDate,
  type ScheduledDay,
} from '@/features/training/schedule';
import { activeWorkoutQuery, completedDaysQuery } from '@/features/training/session.repo';
import { useEnrollment } from '@/features/training/useEnrollment';
import { useStartSplit } from '@/features/training/useStartSplit';
import { useI18n, useT } from '@/i18n';
import { useBlockingTask } from '@/lib/useBlockingTask';
import { useTheme } from '@/theme/theme-context';

/**
 * Train tab, one heading per section: the current program first — the split up
 * next with its Start, the rest of the week to read — then the ready-made plans,
 * the ones for a home, the lifter's own (with create and scan), warm-ups and
 * the training data. Splits come up IN ORDER: a split whose weekday passed is
 * still the one up next (carried over), so the plan is finished rather than
 * left with a hole. Another split of the week can be trained today instead,
 * from its preview (a swap: the one up next stays next).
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
  // Live, so a session deleted from the history un-greys its split on return.
  const { data: completedRows } = useLiveQuery(
    completedDaysQuery(enrollment?.id ?? '', enrollment?.currentWeek ?? 0),
    [enrollment?.id, enrollment?.currentWeek],
  );

  if (!settled && loaded) setSettled(true);

  // Starting runs Home's flow too (`useStartSplit`); abandoning is this tab's alone.
  const starter = useStartSplit(userId);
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
  const ownVisible = own.filter((p) => p.id !== activeProgramId);
  // The home presets get a section of their own: their kit is what sets them apart.
  const recommendedVisible = recommended.filter(
    (p) => p.id !== activeProgramId && !isHomePreset(p.id),
  );
  const homeVisible = recommended.filter((p) => p.id !== activeProgramId && isHomePreset(p.id));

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

  return (
    <TabScreen
      title={t('tab.train')}
      jump={trainingJumps({
        program: enrolled,
        recommended: recommendedVisible.length > 0,
        atHome: homeVisible.length > 0,
      })}
    >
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
                <Text className="mt-0.5 text-sm text-ink-300">{t('training.resumeBody')}</Text>
              </View>
              <ChevronRightIcon color={brand} />
            </View>
          </PressableScale>
        </FadeInUp>
      ) : null}

      {!loaded ? (
        <View className="gap-3">
          <Skeleton className="h-40" />
          <Skeleton className="h-40" />
        </View>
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
            <Text className="text-xl font-sans-bold text-ink-50">
              {presetProgramCopy(structure.program.id, locale)?.name ?? structure.program.name}
            </Text>
            <Text className="mt-0.5 text-sm text-ink-300">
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
                <Text
                  accessibilityRole="header"
                  className="mb-2 mt-5 text-base font-sans-semibold text-brand"
                >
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
              <PressableScale onPress={() => router.push('/training/history')}>
                <View className="min-h-11 flex-row items-center py-3">
                  <HistoryIcon color={muted} size={18} />
                  <View className="ml-3 min-w-0 flex-1 pr-2">
                    <Text className={ITEM_TITLE}>{t('training.sessions')}</Text>
                    <Text className={`mt-0.5 ${HINT_TEXT}`}>{t('training.sessionsSub')}</Text>
                  </View>
                  <ChevronRightIcon color={muted} size={18} />
                </View>
              </PressableScale>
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

      {/* Each kind of program under a heading of its own: the ready-made plans,
          the ones for a home, then the lifter's own with the ways to add one. */}
      <ProgramSection
        label={t('training.recommended')}
        anchor="recommended"
        icon={<SparksIcon color={brand} size={18} />}
        programs={recommendedVisible}
        className={enrolled ? undefined : 'mt-0'}
      />
      <ProgramSection
        label={t('training.atHome')}
        anchor="atHome"
        hint={t('training.atHomeHint')}
        programs={homeVisible}
      />
      <ProgramSection
        label={t('training.yourPrograms')}
        anchor="yourPrograms"
        programs={ownVisible}
      >
        <PressableScale onPress={() => router.push('/training/edit/new')}>
          <Card className="flex-row items-center border-brand/30 bg-brand/10">
            <View className="mr-4 h-11 w-11 items-center justify-center rounded-field bg-brand/15">
              <PlusIcon color={brand} size={22} />
            </View>
            <View className="flex-1 pr-2">
              <Text className={CARD_TITLE}>{t('editor.createOwn')}</Text>
              <Text className="mt-0.5 text-sm text-ink-300">{t('editor.createOwnSub')}</Text>
            </View>
            <ChevronRightIcon color={brand} />
          </Card>
        </PressableScale>
        {/* A program another lifter shows as QR codes joins "Your programs". */}
        <PressableScale onPress={() => router.push('/training/scan')}>
          <Card className="flex-row items-center">
            <View className="mr-4 h-11 w-11 items-center justify-center rounded-field bg-ink-800">
              <ScanQrIcon color={muted} size={20} />
            </View>
            <View className="flex-1 pr-2">
              <Text className={CARD_TITLE}>{t('programShare.scan')}</Text>
              <Text className="mt-0.5 text-sm text-ink-300">{t('programShare.scanSub')}</Text>
            </View>
            <ChevronRightIcon color={muted} />
          </Card>
        </PressableScale>
      </ProgramSection>

      {/* Around the session: the work most people skip, one tap from the plan. */}
      <SectionLabel label={t('warmup.title')} anchor="warmups" />
      {/* The heading's one row sits on the surface: no card around a lone companion. */}
      <PressableScale onPress={openWarmups}>
        <View className="min-h-11 flex-row items-center">
          <View className="mr-4 h-11 w-11 items-center justify-center rounded-field bg-ink-800">
            <SparksIcon color={muted} size={20} />
          </View>
          <View className="min-w-0 flex-1 pr-2">
            <Text className={CARD_TITLE}>{t('warmup.sub')}</Text>
            <ClampedText lines={2} onReadMore={openWarmups} className={`mt-0.5 ${LEAD_TEXT}`}>
              {t('warmup.trainHint')}
            </ClampedText>
          </View>
          <ChevronRightIcon color={muted} />
        </View>
      </PressableScale>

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
        visible={starter.starting || blocking.busy !== null || !settled}
        // One overlay for both tasks: each runs only the job it was handed.
        onShow={() => {
          starter.onShow();
          blocking.onShow();
        }}
        label={
          starter.starting
            ? t('training.startingWorkout')
            : blocking.busy === 'abandoning'
              ? t('training.abandoning')
              : t('training.finishing')
        }
      />
    </TabScreen>
  );
};

export default Training;
