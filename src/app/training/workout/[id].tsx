import { useKeepAwake } from 'expo-keep-awake';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Text, View } from 'react-native';
import {
  KeyboardAwareScrollView,
  type KeyboardAwareScrollViewRef,
} from 'react-native-keyboard-controller';

import { CheckIcon, PlusIcon, XIcon } from '@/components/icons';
import { TopBar } from '@/components/TopBar';
import {
  BlockingOverlay,
  Button,
  Card,
  IconButton,
  KEYBOARD_CLEARANCE,
  Screen,
  SegmentedControl,
  TextLink,
  useDialog,
  useKeyboardTakeover,
  useSheetOwnsKeyboard,
} from '@/components/ui';
import { CARD_TITLE, ITEM_TITLE, LEAD_TEXT, META_TEXT } from '@/components/ui/typography';
import type { Exercise, PlannedSlot, SetLog, WorkoutLog } from '@/db/schema';
import { useLiveQuery } from '@/db/useLiveQuery';
import { useAuth } from '@/features/auth/auth-context';
import { ManualButton } from '@/features/manuals/ManualButton';
import {
  endRest,
  extendRest,
  redrawSession,
  showSession,
  startRest,
} from '@/features/notifications/rest-notification';
import { ensureNotificationPermission } from '@/features/notifications/service';
import { getRoutine, reorderSplitFromNowOn } from '@/features/training/authoring.repo';
import { closeSession } from '@/features/training/close-session';
import { AddExerciseSheet } from '@/features/training/components/AddExerciseSheet';
import { EffortSheet } from '@/features/training/components/EffortSheet';
import { ExerciseCard, type RequestEffort } from '@/features/training/components/ExerciseCard';
import { RestTimer } from '@/features/training/components/RestTimer';
import {
  SessionControlBar,
  type FocusedRow,
  type RowControls,
} from '@/features/training/components/SessionControlBar';
import {
  SessionChipStrip,
  type SessionChip,
} from '@/features/training/components/SessionChipStrip';
import { effortModeFor } from '@/features/training/effort-mode';
import { enrollmentQuery } from '@/features/training/enroll';
import { isExerciseDone } from '@/features/training/exercise-done';
import { isFreeSession } from '@/features/training/free-session';
import { notedExercisesQuery } from '@/features/training/exercise-notes.repo';
import { exerciseSettingsQuery } from '@/features/training/exercise-settings.repo';
import { exerciseFactsQuery } from '@/features/training/exercises.repo';
import { lockNames } from '@/features/training/injuries/locks';
import { TRAINING_MANUALS } from '@/features/training/manuals';
import { useInjuryLocks } from '@/features/training/injuries/useInjuryLocks';
import {
  dayDisplayName,
  exerciseDisplayName,
  exerciseShortName,
  targetLine,
} from '@/features/training/labels';
import { getWorkoutDay } from '@/features/training/programs.repo';
import { isRmTestWeek } from '@/features/training/progression';
import { restState, useActiveRest } from '@/features/training/rest-state';
import { nextSetSummary, type NextSet } from '@/features/training/rest-summary';
import { addSessionExercise } from '@/features/training/session-add';
import { isReopened } from '@/features/training/session-end';
import {
  chronologyMove,
  mergeOrder,
  pendingElsewhere,
  sessionNext,
  sessionOrder,
  slotState,
} from '@/features/training/session-order';
import {
  sessionState,
  type ActiveSession,
  type NextSetCopy,
} from '@/features/training/session-state';
import {
  getWorkout,
  markRemainingSkipped,
  previousSessionSets,
  previousWeekPlan,
  reorderSnapshot,
  setLogsQuery,
  setWarmupDone,
  workoutQuery,
  type PreviousSession,
} from '@/features/training/session.repo';
import { nextSetPrefill, weightText } from '@/features/training/set-prefill';
import { expandRows } from '@/features/training/set-rows';
import { muscleIndex } from '@/features/training/stats.repo';
import { priorSharedSets } from '@/features/training/strength';
import { useSetPrefill } from '@/features/training/useSetPrefill';
import { useSuggestionSetting } from '@/features/training/useSuggestionSetting';
import { prefillSourceKey } from '@/features/training/variants';
import { readFocusSlot, writeFocusSlot, type Effort } from '@/features/training/workout-drafts';
import { useI18n, useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { playSound } from '@/lib/sounds';
import type { Units } from '@/lib/storage';
import { useBlockingTask } from '@/lib/useBlockingTask';
import { useNumberFormat } from '@/lib/useNumberFormat';
import { UNIT_SEGMENTS, useEquipmentUnits } from '@/lib/useUnits';
import { useTheme } from '@/theme/theme-context';

const pad2 = (n: number) => String(n).padStart(2, '0');

/** Ticking session clock, isolated so the 1 s re-render stays in this leaf. */
const ElapsedClock = ({ startedAt }: { startedAt: Date }) => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const s = Math.max(0, Math.floor((now - startedAt.getTime()) / 1000));
  const h = Math.floor(s / 3600);
  const label = h
    ? `${h}:${pad2(Math.floor((s % 3600) / 60))}:${pad2(s % 60)}`
    : `${Math.floor(s / 60)}:${pad2(s % 60)}`;
  return <Text className="font-mono-medium text-xs tabular-nums text-ink-300">{label}</Text>;
};

/**
 * The session's scroller. A sheet over the session owns the keyboard (the
 * weight sheet's fields, the add-exercise search): the sets behind must not
 * scroll for it, nor shift as it opens and closes. A leaf, so a keyboard
 * showing or hiding re-renders this alone, not the whole session. Its `ref`
 * reaches the scroll view (a prop like any other): an exercise's finish card
 * scrolls into view as it lands. Dragged with the keyboard up, the page is
 * the lifter's: the keyboard's hide leaves it where they left it
 * (`useKeyboardTakeover`), as a scroll `Screen` does.
 */
const SessionScroll = ({
  onScrollBeginDrag,
  ...props
}: React.ComponentProps<typeof KeyboardAwareScrollView>) => {
  const sheetOwnsKeyboard = useSheetOwnsKeyboard();
  const takeover = useKeyboardTakeover();
  return (
    <KeyboardAwareScrollView
      {...props}
      enabled={!sheetOwnsKeyboard}
      disableScrollOnKeyboardHide={takeover.held}
      onScrollBeginDrag={(event) => {
        takeover.onScrollBeginDrag();
        onScrollBeginDrag?.(event);
      }}
    />
  );
};

const WorkoutSession = () => {
  const { id, slot: focusSlot } = useLocalSearchParams<{ id: string; slot?: string }>();
  const { locale } = useI18n();
  const router = useRouter();
  const t = useT();
  const dialog = useDialog();
  const { user } = useAuth();
  const { brandContrast, muted, danger } = useTheme();
  // The unmount can outlive the Activity (process killed, reload, OS teardown);
  // releasing the lock then rejects, and there is nothing left to keep awake.
  useKeepAwake(undefined, { suppressDeactivateWarnings: true });

  // Live, so a swap or a routine edit landing in the snapshot re-renders the
  // cards; the sync read covers the first frame before the query resolves.
  const logId = typeof id === 'string' ? id : '';
  const { data: logRows } = useLiveQuery(workoutQuery(logId), [logId]);
  const log = logRows[0] ?? (logId ? getWorkout(logId) : null);
  const workoutDayId = log?.workoutDayId ?? null;

  // A rest left behind by another session is stale: drop it and its notification.
  useEffect(() => {
    const current = restState.get();
    if (current && current.workoutId !== id) void endRest();
  }, [id]);

  const { units: unit, setUnits } = useEquipmentUnits();
  const { style } = useNumberFormat();
  // The page in view, by slot: the strip's order is not the snapshot's (missed
  // exercises sit at the end) and a reorder must not move the page under the lifter.
  // A notification's `?slot=` wins; otherwise the page the lifter left open
  // (leaving training mode unmounts this screen; coming back must not reset).
  const [pageSlot, setPageSlot] = useState<string | null>(
    () => focusSlot ?? (typeof id === 'string' ? readFocusSlot(id) : null),
  );
  // The screen is singular per workout (`workoutScreenId`), so a later push —
  // the rest notification's `?slot=` — lands on this instance with new params
  // instead of mounting a copy. Follow it to that exercise's page.
  const [seenSlot, setSeenSlot] = useState(focusSlot);
  if (focusSlot !== seenSlot) {
    setSeenSlot(focusSlot);
    if (focusSlot) setPageSlot(focusSlot);
  }
  // One effort sheet serves every set row; the row awaits the resolver. If the
  // screen unmounts mid-pick (tab switch), resolve null so no await hangs.
  const [effortResolve, setEffortResolve] = useState<((e: Effort | null) => void) | null>(null);
  const effortResolveRef = useRef<((e: Effort | null) => void) | null>(null);
  useEffect(() => {
    return () => effortResolveRef.current?.(null);
  }, []);
  // The page in view, remembered for the next mount of this screen (the user
  // left training mode and came back). Above the early returns: hooks order.
  const snapshotNow = log?.plannedSnapshot ?? [];
  const focusedSlotId =
    (pageSlot && snapshotNow.some((p) => p.slotId === pageSlot) ? pageSlot : null) ??
    snapshotNow[0]?.slotId ??
    null;
  useEffect(() => {
    if (logId && focusedSlotId) writeFocusSlot(logId, focusedSlotId);
  }, [logId, focusedSlotId]);
  const activeRest = useActiveRest();
  const rest = activeRest?.workoutId === log?.id ? activeRest : null;
  // The docked bar's row: the card in view publishes it and fills the handle
  // its buttons call (`SessionControlBar`); null while no row is open.
  const [focusRow, setFocusRow] = useState<FocusedRow | null>(null);
  const rowControls = useRef<RowControls>(null);
  // The sets' scroller: a finish card landing under the last set scrolls into view.
  const scrollRef = useRef<KeyboardAwareScrollViewRef>(null);
  // The docked unit sits under the scroll view; a focused field must clear it.
  const [dockHeight, setDockHeight] = useState(0);
  const blocking = useBlockingTask<'finishing' | 'discarding'>();
  // One finish per session: the last set's check and the header's can land together.
  const finishing = useRef(false);

  const day = workoutDayId ? getWorkoutDay(workoutDayId) : null;
  const routine = day ? getRoutine(day.routineId) : null;
  // The enrollment the session belongs to: its template decides the defaults
  // below, and it holds the lifter's effort pick (`user_programs.effort_mode`).
  // Live, so a change on the program screen reaches a session already open.
  const userProgramId = log?.userProgramId ?? '';
  const { data: enrollmentRows } = useLiveQuery(enrollmentQuery(user?.id ?? '', userProgramId), [
    user?.id,
    userProgramId,
  ]);
  const enrollment = enrollmentRows[0] ?? null;
  // A free session (no program, `free-session.ts`) is logging only: effort is
  // never required, its exercises are today's, and nothing asks about the plan.
  const free = isFreeSession(log);
  const effortMode = free ? 'free' : effortModeFor(enrollment?.programId, enrollment?.effortMode);
  // A beginner's Foundations session opens its sets empty unless the lifter
  // switched prefill on in Settings.
  const { enabled: prefill } = useSetPrefill(enrollment?.programId);
  // The set suggestion: off on the built-in programs and with no program, a
  // switch (off until turned on) on a custom one. Live, like the effort mode.
  const { enabled: suggest } = useSuggestionSetting(enrollment?.programId);
  const { data: sets } = useLiveQuery(setLogsQuery(typeof id === 'string' ? id : ''), [id]);

  // Prefill source per snapshot slot, keyed by the exercise ON the slot and
  // re-read when a slot swaps exercise, so a variant never inherits another
  // variant's loads: the previous session of that exercise — this split of
  // the phase first, then the phase, then anywhere (`previousSessionSets`) —
  // feeds the card's "Last training" line, set-by-set seeding and the
  // notification's next set. The log fixes the lifter, split and enrollment.
  const prefillKey = prefillSourceKey(log?.plannedSnapshot ?? []);
  const previousBySlot = useMemo(() => {
    if (!log?.plannedSnapshot) return new Map<string, PreviousSession | null>();
    const byExercise = previousSessionSets(
      log,
      log.plannedSnapshot.map((p) => p.exerciseId),
    );
    return new Map(
      log.plannedSnapshot.map((p) => [p.slotId, byExercise.get(p.exerciseId) ?? null]),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [log?.id, prefillKey]);
  // What each card needs to know about its exercise beyond the snapshot, keyed
  // by the exercise ON the slot (never the slot): a swap shows the variant's
  // own tag and its own saved load. Deps are load-bearing (AGENTS.md).
  const exerciseIds = (log?.plannedSnapshot ?? []).map((p) => p.exerciseId);
  const { data: factRows } = useLiveQuery(exerciseFactsQuery(exerciseIds), [prefillKey]);
  const { data: settingRows } = useLiveQuery(exerciseSettingsQuery(user?.id ?? '', exerciseIds), [
    user?.id,
    prefillKey,
  ]);
  const { data: notedRows } = useLiveQuery(notedExercisesQuery(user?.id ?? '', exerciseIds), [
    user?.id,
    prefillKey,
  ]);
  const notedIds = new Set(notedRows.map((r) => r.exerciseId));
  // The lifter's active problems: a locked exercise's chip and page say so (owner's call, 2026-12-10).
  const locks = useInjuryLocks(user?.id ?? '');
  const chipLock = (p: PlannedSlot): Pick<SessionChip, 'locked'> => {
    const lock = locks.lockOf(p.exerciseId);
    return lock ? { locked: t('injury.lockedChip', { problems: lockNames(lock, t) }) } : {};
  };
  // What the session already holds — the planned exercise of a swapped slot too —
  // so neither the add sheet nor a swap offers a second copy of it.
  const sessionExerciseIds = useMemo(
    () =>
      new Set(
        (log?.plannedSnapshot ?? []).flatMap((p) =>
          p.originalExerciseId ? [p.exerciseId, p.originalExerciseId] : [p.exerciseId],
        ),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [prefillKey],
  );
  const [addOpen, setAddOpen] = useState(false);
  const factsById = new Map(factRows.map((r) => [r.id, r]));
  const settingById = new Map(settingRows.map((r) => [r.exerciseId, r]));
  // What each exercise trains, read once: the set suggestion counts the work
  // already done on the same muscle groups (`priorSharedSets`), today and in
  // each session of its history (the card hands it to `suggestionHistory`).
  const muscles = useMemo(() => muscleIndex(), []);
  // What the slot in view asked last week, for its week objective line: read
  // per slot and week, never per render (`previousWeekPlan`).
  const focusedSlot = snapshotNow.find((p) => p.slotId === focusedSlotId) ?? null;
  const previousWeek = useMemo(
    () =>
      focusedSlot && workoutDayId && log
        ? previousWeekPlan({ workoutDayId, weekNumber: log.weekNumber, slot: focusedSlot })
        : null,
    // The slot's id and its `added` mark are all the read depends on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [focusedSlotId, focusedSlot?.added?.at, workoutDayId, log?.weekNumber],
  );

  const plannedSetsOf = (p: PlannedSlot) => p.setGroups.reduce((x, g) => x + g.sets, 0);
  const workingSetsFor = (exerciseId: string) =>
    sets.filter((s) => !s.isWarmup && s.exerciseId === exerciseId);
  const doneFor = (exerciseId: string) => workingSetsFor(exerciseId).length;

  /**
   * The next set as frozen copy for the notification: what the card will show
   * once the lifter gets there, prefilled by the same chain the row uses.
   * `justLogged` is folded in because the live query lags the write by a tick.
   */
  const nextSetCopy = (
    planned: PlannedSlot[],
    upcoming: NextSet,
    justLogged?: SetLog,
  ): NextSetCopy | null => {
    if (upcoming.kind === 'done') return null;
    const slot = planned.find((p) => p.slotId === upcoming.slotId);
    if (!slot) return null;
    const rows = expandRows(slot.setGroups, t);
    const row = rows[upcoming.setNumber - 1];
    const logged = workingSetsFor(slot.exerciseId);
    if (justLogged?.exerciseId === slot.exerciseId && !logged.some((s) => s.id === justLogged.id))
      logged.push(justLogged);
    const fill = nextSetPrefill({
      index: upcoming.setNumber - 1,
      planReps: row?.reps,
      prevPlanReps: upcoming.setNumber > 1 ? rows[upcoming.setNumber - 2]?.reps : undefined,
      previous: previousBySlot.get(slot.slotId)?.sets ?? [],
      logged,
    });
    return {
      slotId: slot.slotId,
      exerciseName: slot.name,
      setLabel: t('session.setOf', { n: upcoming.setNumber, total: upcoming.setTotal }),
      targetLabel: row ? targetLine(row, t) : '',
      // Prefill off, the row opens empty: the card must not name a load it won't show.
      weightLabel:
        prefill && fill.weightKg != null ? `${weightText(fill.weightKg, unit, style)} ${unit}` : '',
    };
  };

  const sessionRecord = (workout: WorkoutLog, next: NextSetCopy | null): ActiveSession => ({
    workoutId: workout.id,
    startedAt: workout.startedAt.getTime(),
    title: t('session.notifTitle'),
    day: free ? t('freeSession.title') : day ? dayDisplayName(day, t) : undefined,
    next,
    doneLabel: t('training.restLast'),
  });

  // The "training in progress" notification lives from the first visit until
  // finish/abandon — deliberately NOT torn down on unmount: leaving the screen
  // (tab switch) does not end the session, and the check-in delay reads it.
  const liveWorkoutId = log?.status === 'in_progress' ? log.id : null;
  useEffect(() => {
    if (!liveWorkoutId || sessionState.get()?.workoutId === liveWorkoutId) return;
    const started = getWorkout(liveWorkoutId);
    if (!started) return;
    void ensureNotificationPermission().finally(() => {
      // The permission prompt can outlast the session: a quick finish/abandon
      // ends it first, and showing now would resurrect a notification (and
      // session record) for a workout that is already over.
      if (getWorkout(started.id)?.status !== 'in_progress') return;
      // The first face names the first open set; every logged set redraws it.
      const snapshot = started.plannedSnapshot ?? [];
      void showSession(
        sessionRecord(started, nextSetCopy(snapshot, sessionNext(snapshot, doneFor))),
      );
    });
    // The helpers close over the live sets and prefill maps: a stale read on
    // this one-time draw is corrected by the first logged set.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveWorkoutId, t]);

  // Anything else that changes the next set — a reorder, restoring a skip,
  // deleting a set, a swap, the unit — redraws the card from the session as it
  // now stands, so it never names a set that is no longer next. Logging and
  // skipping write their own face first; this then finds nothing to change.
  const nextSignature = JSON.stringify([
    log?.plannedSnapshot,
    sets.filter((s) => !s.isWarmup).map((s) => [s.id, s.weightKg, s.reps]),
    unit,
    style,
    prefill,
  ]);
  useEffect(() => {
    if (!liveWorkoutId) return;
    const record = sessionState.get();
    const workout = getWorkout(liveWorkoutId);
    if (record?.workoutId !== liveWorkoutId || !workout) return;
    const snapshot = workout.plannedSnapshot ?? [];
    const next = nextSetCopy(snapshot, sessionNext(snapshot, doneFor));
    if (JSON.stringify(next) === JSON.stringify(record.next ?? null)) return;
    void showSession(sessionRecord(workout, next));
    // The helpers read the same render's sets; the signature is what changes them.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveWorkoutId, nextSignature, t]);

  // The OS may kill the foreground service alone and take the card with it;
  // a re-post of the current face is idempotent and cheap.
  useEffect(() => {
    if (!liveWorkoutId) return;
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active' && sessionState.get()?.workoutId === liveWorkoutId) void redrawSession();
    });
    return () => sub.remove();
  }, [liveWorkoutId]);

  // While the finish (or discard) runs behind its overlay, the log stops being
  // in progress a frame before this screen is replaced: redirecting then would
  // race the summary for the navigation.
  if (!user || !log || (log.status !== 'in_progress' && blocking.busy === null)) {
    return <Redirect href="/training" />;
  }

  const planned = log.plannedSnapshot ?? [];

  const setsFor = (exerciseId: string) => sets.filter((s) => s.exerciseId === exerciseId);

  const totalPlannedSets = planned.reduce(
    (sum, p) => sum + p.setGroups.reduce((x, g) => x + g.sets, 0),
    0,
  );
  const doneSets = sets.filter((s) => !s.isWarmup).length;
  // Skipped sets fill the bar too: the session is "settled", not "trained".
  // Per exercise and never past its plan: an exercise skipped half done used to
  // count its logged sets on top of all its planned ones.
  const settledSets = planned.reduce((sum, p) => {
    const plan = plannedSetsOf(p);
    if (p.skipped) return sum + plan;
    const done = sets.filter((s) => s.exerciseId === p.exerciseId && !s.isWarmup).length;
    return sum + Math.min(plan, done + (p.skippedSets?.length ?? 0));
  }, 0);
  const progress = totalPlannedSets ? Math.min(1, settledSets / totalPlannedSets) : 0;

  const requestEffort: RequestEffort = () =>
    new Promise((resolve) => {
      const resolver = (e: Effort | null) => {
        if (e) haptic('tick');
        resolve(e);
        effortResolveRef.current = null;
        setEffortResolve(null);
      };
      effortResolveRef.current = resolver;
      setEffortResolve(() => resolver);
    });

  // A reopened session (finished once, back from its summary) can be finished
  // again but never abandoned: abandoning deletes its sets.
  const reopened = isReopened(log);
  // Every planned set logged or skipped: the header's check finishes without asking.
  const settled = sessionNext(planned, doneFor).kind === 'done';

  /**
   * The session is over: the end is stamped from the last set
   * (`finishWorkout` → `sessionEndAt`), never from a confirmation the lifter
   * may forget to give, and the summary replaces this screen — nested to
   * nested, so a replace, not a second Train tab. A rest still running ends at
   * once (`endRest` is the one place the alarm stops).
   */
  const finishNow = () => {
    if (finishing.current) return;
    finishing.current = true;
    if (restState.get()?.workoutId === log.id) void endRest();
    playSound('sessionDone');
    haptic('confirm');
    // The teardown is synchronous: it runs once the overlay is on screen, and
    // the overlay stays (`keep`) until the summary replaces this screen.
    blocking.start(
      'finishing',
      () => {
        closeSession('finish', log.id, log.userId);
        router.replace({
          pathname: '/training/summary/[id]',
          params: { id: log.id, finished: '1' },
        });
      },
      { keep: true },
    );
  };

  // The header's check, the one Finish. With every planned set settled
  // there is nothing to confirm; with sets still open the two header buttons
  // sit side by side and ending by a mis-tap marks those sets missed, so it
  // asks first. A rest still running ends as the question opens: the alarm
  // must not ring over it.
  const requestFinish = () => {
    if (restState.get()?.workoutId === log.id) void endRest();
    // A free session with nothing logged has nothing to save: ending it discards it.
    if (free && doneSets === 0 && !reopened) {
      cancel();
      return;
    }
    if (settled) {
      finishNow();
      return;
    }
    dialog.confirm({
      title: t('training.finishConfirm'),
      message: t('training.finishConfirmBody'),
      confirmLabel: t('training.finish'),
      onConfirm: finishNow,
    });
  };

  /**
   * After a set is logged: with nothing left anywhere, finish, so the last
   * check is the end. An exercise whose plan it settles keeps its page — its
   * finish card (`ExerciseDoneCard`) offers the next one (owner's call,
   * 2026-12-03: it used to page on by itself). Reads the snapshot it is
   * handed: the live query lags a write by a tick.
   */
  const advanceAfter = (plannedNow: PlannedSlot[], slotId: string, doneInSlot: number) => {
    const upcoming = nextSetSummary(plannedNow, slotId, doneInSlot, doneFor);
    if (upcoming.kind === 'done') finishNow();
    return upcoming;
  };

  // A skip moves on from where the session stands, not from the exercise
  // skipped: skipping one further down the list while another is half done
  // sends the lifter (and the notification) back to the half-done one. A skip
  // that settles an exercise with sets logged stays, on its finish card.
  const onSkipped = (patched: PlannedSlot) => {
    const plannedNow = planned.map((p) => (p.slotId === patched.slotId ? patched : p));
    const upcoming = sessionNext(plannedNow, doneFor);
    // The last open set skipped ends the session like the last one logged.
    if (upcoming.kind === 'done') {
      finishNow();
      return;
    }
    const finished = isExerciseDone({
      planned: plannedSetsOf(patched),
      logged: doneFor(patched.exerciseId),
      skipped: patched.skippedSets?.length ?? 0,
      skippedWhole: !!patched.skipped,
    });
    if (!finished && upcoming.slotId !== patched.slotId) setPageSlot(upcoming.slotId);
    void showSession(sessionRecord(log, nextSetCopy(plannedNow, upcoming)));
  };

  // Copy is frozen here (an event, not render) so the one notification can be
  // redrawn headlessly without i18n. The session face is written first and the
  // rest layered on it, so the card never shows a stale next set mid-rest.
  const onLogged = ({
    restSeconds,
    slotId,
    doneCount,
    logged,
    stay,
  }: {
    restSeconds: number;
    slotId: string;
    doneCount: number;
    logged: SetLog;
    stay: boolean;
  }) => {
    const startedAt = Date.now();
    // Read back, not from this render: the guard may have just marked another
    // exercise missed or moved this one up, and the next set must see that.
    const plannedNow = getWorkout(log.id)?.plannedSnapshot ?? planned;
    const upcoming = stay
      ? nextSetSummary(plannedNow, slotId, doneCount, doneFor)
      : advanceAfter(plannedNow, slotId, doneCount);
    // The last set finished the session (`advanceAfter`): no rest starts and
    // no face is drawn — the teardown takes the card down.
    if (!stay && upcoming.kind === 'done') return;
    const record = sessionRecord(log, nextSetCopy(plannedNow, upcoming, logged));
    const restPayload = {
      workoutId: log.id,
      slotId,
      startedAt,
      endsAt: startedAt + restSeconds * 1000,
      copy: {
        restingTitle: t('training.restOngoingTitle'),
        overTitle: t('training.restDoneTitle'),
        skipLabel: t('training.skip'),
        readyLabel: t('training.restReady'),
        plus30Label: t('training.restPlus30'),
        plus60Label: t('training.restPlus1'),
      },
    };
    void showSession(record).finally(() =>
      ensureNotificationPermission().finally(() => startRest(restPayload)),
    );
  };

  // The teardown is synchronous and the tab must settle: `dismissTo` returns to
  // the Train tab that is already mounted (a `replace` stacked a second copy of
  // every tab), and `settling` keeps the wait up while it re-runs its queries.
  const cancel = () =>
    dialog.confirm({
      title: t('training.cancelConfirm'),
      confirmLabel: t('training.cancelWorkout'),
      destructive: true,
      onConfirm: () => {
        playSound('discard');
        blocking.start(
          'discarding',
          () => {
            closeSession('abandon', log.id, log.userId);
            router.dismissTo({ pathname: '/training', params: { settling: '1' } });
          },
          { keep: true },
        );
      },
    });

  // The unit toggle lives in the pinned session strip (never in the top bar,
  // never scrolling away). It is the EQUIPMENT unit — the gym's plates — so
  // flipping it here never changes how body weight or food read elsewhere;
  // Settings edits the same key.
  const changeUnit = (next: Units) => setUnits(next);

  // One exercise per page: the chip strip is the navigation (it follows the
  // current page, a tap opens another), and the page holds nothing but the
  // exercise at hand. Missed exercises sit at the end of the strip, so the
  // numbering walks the strip's order, not the snapshot's.
  const { active, missed } = sessionOrder(planned, doneFor);
  const ordered = [...active, ...missed];
  const idx = Math.max(
    0,
    ordered.findIndex((p) => p.slotId === focusedSlotId),
  );
  const current = ordered[idx] ?? null;
  // Where the session heads once the exercise in view is done — the
  // notification's next set (`sessionNext`) — for its finish card's "Next
  // exercise". Nothing when it is that exercise itself or nothing is open.
  const heading = sessionNext(planned, doneFor);
  const nextUp = heading.kind !== 'done' && heading.slotId !== current?.slotId ? heading : null;
  /** A new order of the exercises in play; missed ones keep their snapshot places. */
  const writeActiveOrder = (activeIds: string[]) =>
    reorderSnapshot(
      log.id,
      mergeOrder(
        planned.map((p) => p.slotId),
        new Set(missed.map((p) => p.slotId)),
        activeIds,
      ),
    );
  // The session is recorded exercise by exercise. One left half done is
  // settled before a set goes anywhere else; then a first set ahead of
  // exercises not yet begun moves up to be next. Asked, then done.
  const guardOrder = (slotId: string) => (proceed: () => void) => {
    const checkOrder = () => {
      const moved = chronologyMove(active, slotId, doneFor);
      if (!moved) {
        proceed();
        return;
      }
      const slot = active.find((p) => p.slotId === slotId);
      dialog.confirm({
        title: t('training.orderMoveTitle'),
        message: t('training.orderMoveBody', {
          name: slot?.name ?? '',
          n: moved.indexOf(slotId) + 1,
        }),
        confirmLabel: t('training.orderMoveConfirm'),
        onConfirm: () => {
          writeActiveOrder(moved);
          proceed();
        },
      });
    };
    const pending = pendingElsewhere(planned, slotId, doneFor);
    if (!pending) {
      checkOrder();
      return;
    }
    dialog.show({
      title: t('training.pendingTitle', { name: pending.slot.name }),
      message: t('training.pendingBody', { n: pending.open }),
      actions: [
        {
          label: t('training.pendingGoBack'),
          style: 'confirm',
          onPress: () => setPageSlot(pending.slot.slotId),
        },
        {
          label: t('training.pendingMarkMissed'),
          style: 'destructive',
          onPress: () => {
            markRemainingSkipped(log.id, pending.slot.slotId);
            checkOrder();
          },
        },
        { label: t('common.cancel'), style: 'cancel' },
      ],
    });
  };
  // Reorder by drag (owner's call, 2026-12-03): the strip lifts a chip on a
  // hold and hands over the order it was dropped in (a screen reader's move
  // too). The snapshot takes it at once; then one question, whether the order
  // is today's or the split's from now on. The page stays where it was.
  const reorderChips = (activeIds: string[]) => {
    writeActiveOrder(activeIds);
    // A free session has no split to keep an order in.
    if (free) return;
    const order = mergeOrder(
      planned.map((p) => p.slotId),
      new Set(missed.map((p) => p.slotId)),
      activeIds,
    );
    dialog.show({
      title: t('training.reorderScopeTitle'),
      message: t('training.reorderScopeBody'),
      actions: [
        {
          label: t('training.reorderCycle'),
          style: 'confirm',
          onPress: () => reorderSplitFromNowOn(log.workoutDayId, order),
        },
        { label: t('training.reorderSessionOnly'), style: 'cancel' },
      ],
    });
  };
  // An exercise from the library joins today's session — for today, or kept
  // in the split from now on. It lands last among the exercises still in play.
  const addExercise = (exercise: Exercise) => {
    const add = (keep: boolean) => {
      const entry = addSessionExercise({
        logId: log.id,
        userId: user.id,
        exerciseId: exercise.id,
        keep,
        locale,
      });
      if (entry) setPageSlot(entry.slotId);
    };
    // A free session has no split to keep it in: it is today's, without asking.
    if (free) {
      add(false);
      return;
    }
    dialog.show({
      title: t('training.addScopeTitle', { name: exerciseDisplayName(exercise, locale) }),
      message: t('training.addScopeBody'),
      actions: [
        { label: t('training.addToday'), style: 'confirm', onPress: () => add(false) },
        { label: t('training.addKeep'), onPress: () => add(true) },
        { label: t('common.cancel'), style: 'cancel' },
      ],
    });
  };
  const chipOf = (p: PlannedSlot): SessionChip => ({
    ...chipLock(p),
    slotId: p.slotId,
    label: `${ordered.indexOf(p) + 1}. ${p.name}`,
    shortLabel: `${ordered.indexOf(p) + 1}. ${exerciseShortName({ id: p.exerciseId, name: p.name }, locale)}`,
    state: slotState(p, doneFor(p.exerciseId)),
    hasNote: notedIds.has(p.exerciseId),
  });

  // The strip is the navigation: it scrolls, a tap opens an exercise, and a
  // hold drags one to a new place. Paging arrows beside it cost a line's width
  // for what a scroll and a tap already do.
  const exerciseChips =
    planned.length > 0 ? (
      <View className="mb-3">
        <SessionChipStrip
          active={active.map(chipOf)}
          missed={missed.map(chipOf)}
          focused={current?.slotId ?? null}
          onPress={setPageSlot}
          onReorder={reorderChips}
          onAdd={() => setAddOpen(true)}
        />
      </View>
    ) : null;

  // The docked unit: the rest while one runs, then the bar driving the focused
  // set. Nothing else: a session finishes from the header's check alone — a
  // reopened one too, whose correction or extra set takes the bar like any.
  const docked = !!rest || !!focusRow;
  // A focused field clears the keyboard by the app-wide room plus the docked
  // unit riding on it under the scroll view, as measured.
  const scrollBottomOffset = KEYBOARD_CLEARANCE + (docked ? dockHeight : 0);

  return (
    <Screen
      edges={['top', 'bottom']}
      header={
        <TopBar
          showBack
          title={
            free ? t('freeSession.title') : day ? dayDisplayName(day, t) : t('training.workout')
          }
          // One line that scrolls (owner): wrapped, it grew the bar over the work area.
          titleScroll
          subtitle={
            free
              ? t('freeSession.sub')
              : [
                  t('training.weekN', { n: log.weekNumber }),
                  isRmTestWeek(routine, log.weekNumber) ? t('training.rmTest') : null,
                ]
                  .filter(Boolean)
                  .join(' · ')
          }
          right={
            // Finish sits in the corner, where a confirming check is looked for;
            // abandon steps inward and confirms. A reopened session has no
            // abandon: its sets were a finished session.
            <View className="flex-row items-center gap-2">
              {reopened ? null : (
                <IconButton
                  icon={<XIcon color={danger} size={18} />}
                  onPress={cancel}
                  accessibilityLabel={t('training.cancelWorkout')}
                />
              )}
              <IconButton
                icon={<CheckIcon color={brandContrast} size={18} />}
                onPress={requestFinish}
                accessibilityLabel={t('training.finish')}
                tone="brand"
              />
            </View>
          }
        />
      }
    >
      {/* Pinned session strip, stays put while the sets scroll. Split and week
       * live in the top bar, so it costs two compact rows. */}
      <View className="px-5 pb-3 pt-1">
        <View className="flex-row items-center gap-3">
          <View className="h-1 flex-1 overflow-hidden rounded-full bg-ink-800">
            <View
              className="h-full rounded-full bg-brand"
              style={{ width: `${progress * 100}%` }}
            />
          </View>
          <View className="flex-row items-center gap-2">
            <ElapsedClock startedAt={log.startedAt} />
            <Text className="text-xs text-ink-600">·</Text>
            <Text className="font-mono-medium text-xs tabular-nums text-ink-300">
              {free
                ? t('freeSession.setCount', { n: doneSets })
                : t('training.setsOf', { done: doneSets, total: totalPlannedSets })}
            </Text>
          </View>
        </View>
        {/* Unit toggle (small, pinned here, never in the top bar) · position. */}
        <View className="mt-2.5 flex-row items-center gap-3">
          <View className="w-20">
            <SegmentedControl
              segments={UNIT_SEGMENTS}
              value={unit}
              onChange={changeUnit}
              size="sm"
            />
          </View>
          <Text
            numberOfLines={2}
            className="min-w-0 flex-1 text-right font-mono-medium text-xs uppercase tracking-wider text-ink-400"
          >
            {planned.length ? t('training.exerciseOf', { n: idx + 1, total: planned.length }) : ''}
          </Text>
          {/* The session's manual: in the pinned strip, never among the set rows. */}
          <ManualButton manual={TRAINING_MANUALS.session} />
        </View>
      </View>

      {/* The screen's padding lifts everything under the scroll view above the
       * keyboard — the docked unit too — so a focused field keeps the app-wide
       * clearance for the actions under it (the set row's check, the note's
       * Save) plus that unit: with only its own 24 dp, it landed behind the
       * timer and its buttons under the keyboard. */}
      <SessionScroll
        ref={scrollRef}
        className="flex-1"
        contentContainerClassName="grow px-5 pb-2"
        bottomOffset={scrollBottomOffset}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        // No stretch at the ends (Android 12+): while it relaxes it catches the
        // next touch, so a swipe on the chip strip right after a scroll was lost.
        overScrollMode="never"
      >
        {exerciseChips}

        {/* Asked once, first: did the warm-up happen? A check records it on the
         * session; no per-exercise warm-up sets to log any more. */}
        {log.warmupDone == null ? (
          <Card className="mb-3 border-brand/25 bg-brand/5">
            <Text className={ITEM_TITLE}>{t('warmup.sessionTitle')}</Text>
            <Text className="mt-0.5 text-xs leading-4 text-ink-300">{t('warmup.ask')}</Text>
            <View className="mt-3 flex-row gap-2">
              <View className="flex-1">
                <Button
                  variant="brand"
                  label={t('warmup.markDone')}
                  leftIcon={<CheckIcon color={brandContrast} size={16} />}
                  onPress={() => setWarmupDone(log.id, true)}
                />
              </View>
              <View className="flex-1">
                <Button
                  variant="secondary"
                  label={t('warmup.markSkipped')}
                  leftIcon={<XIcon color={muted} size={16} />}
                  onPress={() => setWarmupDone(log.id, false)}
                />
              </View>
            </View>
            <View className="mt-2">
              <TextLink
                label={t('warmup.sessionOpen')}
                onPress={() => router.push('/training/warmups')}
              />
            </View>
          </Card>
        ) : (
          <View className="mb-3 flex-row items-center justify-between px-1">
            <Text className={META_TEXT}>
              {t(log.warmupDone ? 'warmup.done' : 'warmup.skipped')}
            </Text>
            <TextLink
              size="sm"
              label={t('warmup.change')}
              onPress={() => setWarmupDone(log.id, null)}
            />
          </View>
        )}

        {planned.length === 0 && free ? (
          // A free session opens empty: its first exercise is the lifter's to pick.
          <Card className="mt-2">
            <Text className={CARD_TITLE}>{t('freeSession.emptyTitle')}</Text>
            <Text className={`mt-1 ${LEAD_TEXT}`}>{t('freeSession.emptyBody')}</Text>
            <View className="mt-4">
              <Button
                variant="brand"
                label={t('freeSession.addFirst')}
                leftIcon={<PlusIcon color={brandContrast} size={16} />}
                onPress={() => setAddOpen(true)}
              />
            </View>
          </Card>
        ) : planned.length === 0 ? (
          <Text className="mt-10 text-center text-sm text-ink-300">{t('training.empty')}</Text>
        ) : current ? (
          <>
            <ExerciseCard
              key={current.slotId}
              workoutLogId={log.id}
              planned={current}
              sets={setsFor(current.exerciseId)}
              unit={unit}
              previous={previousBySlot.get(current.slotId) ?? null}
              sessionStartedAt={log.startedAt}
              muscles={muscles}
              priorShared={priorSharedSets(
                sets
                  .filter((s) => !s.isWarmup)
                  .map((s) => ({ exerciseId: s.exerciseId, at: s.createdAt.getTime() })),
                current.exerciseId,
                muscles,
              )}
              previousWeek={current.slotId === focusedSlotId ? previousWeek : null}
              prefill={prefill}
              suggest={suggest}
              effortMode={effortMode}
              logOnly={free}
              facts={factsById.get(current.exerciseId) ?? null}
              loadSetting={settingById.get(current.exerciseId) ?? null}
              userId={user.id}
              sex={user.sex ?? null}
              hasNote={notedIds.has(current.exerciseId)}
              sessionExerciseIds={sessionExerciseIds}
              locks={locks}
              guardOrder={guardOrder(current.slotId)}
              requestEffort={requestEffort}
              onSkipped={onSkipped}
              onLogged={onLogged}
              controlsRef={rowControls}
              onFocusRow={setFocusRow}
              next={nextUp ? { name: nextUp.exerciseName } : null}
              onNext={() => {
                if (nextUp) setPageSlot(nextUp.slotId);
              }}
              onDoneShown={() => scrollRef.current?.scrollToEnd({ animated: true })}
            />
          </>
        ) : null}
      </SessionScroll>

      {/* ONE docked unit under the scroll view (owner's call, 2026-12-01),
       * solid like the tab bar, above the bottom safe area and riding the
       * keyboard with the screen's padding: the rest on top while one runs (its
       * progress line is then the unit's top edge), then the bar driving the
       * focused set — always in reach, the correction's while one is open. No
       * Finish here (owner's call, 2026-12-01): a reopened session, the only
       * one left with every planned set settled, finishes from the header's
       * check like every other. */}
      {docked ? (
        <View
          onLayout={(e) => setDockHeight(e.nativeEvent.layout.height)}
          className={['bg-ink-900', rest ? '' : 'border-t border-ink-700'].join(' ')}
        >
          {rest ? (
            <RestTimer
              key={rest.startedAt}
              startedAt={rest.startedAt}
              endsAt={rest.endsAt}
              onExtend={(seconds) => void extendRest(seconds)}
              onDone={() => void endRest()}
            />
          ) : null}
          {rest && focusRow ? <View className="mx-4 h-px bg-ink-800" /> : null}
          {focusRow ? (
            <SessionControlBar
              row={focusRow}
              controlsRef={rowControls}
              unit={unit}
              effortMode={effortMode}
            />
          ) : null}
        </View>
      ) : null}

      {/* Effort sheet — the one place an effort gets reported, in the session's mode. */}
      <EffortSheet
        visible={!!effortResolve}
        mode={effortMode}
        onPick={(e) => effortResolve?.(e)}
        onClose={() => effortResolve?.(null)}
      />

      <AddExerciseSheet
        visible={addOpen}
        onClose={() => setAddOpen(false)}
        userId={user.id}
        exclude={sessionExerciseIds}
        onPick={addExercise}
      />
      <BlockingOverlay
        visible={blocking.busy !== null}
        onShow={blocking.onShow}
        label={t(blocking.busy === 'discarding' ? 'training.abandoning' : 'training.finishing')}
      />
    </Screen>
  );
};

export default WorkoutSession;
