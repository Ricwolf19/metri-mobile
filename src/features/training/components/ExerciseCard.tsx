import { useRouter } from 'expo-router';
import {
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useState,
  type Ref,
} from 'react';
import { Pressable, Text, View } from 'react-native';

import { EditIcon, InfoCircleIcon, PlusIcon, SkipIcon, SwapIcon } from '@/components/icons';
import {
  BadgeRow,
  OnSurface,
  OptionSheet,
  SCREEN_GUTTER,
  type SelectItem,
  TextLink,
  useDialog,
  useToast,
} from '@/components/ui';
import { BODY_TEXT, CONTROL_FONT_SCALE, META_TEXT } from '@/components/ui/typography';
import type {
  EffortMode,
  Equipment,
  Exercise,
  ExerciseSetting,
  PlannedSlot,
  SetLog,
  Sex,
  SwapReason,
} from '@/db/schema';
import { lbToKg } from '@/features/bmr/calc';
import { useI18n, useT } from '@/i18n';
import { announce } from '@/lib/announce';
import { haptic } from '@/lib/haptics';
import { formatNumber, parseDecimal, parseInteger, snapTo } from '@/lib/numbers';
import type { Units } from '@/lib/storage';
import { useNumberFormat } from '@/lib/useNumberFormat';
import { useTheme } from '@/theme/theme-context';

import { dumbbellRack } from '../dumbbell-rack';
import { liveEffortNote, type LiveEffortNote } from '../effort-anomalies';
import { liveNoteCopy } from '../effort-anomaly-copy';
import { effortRequired, isNoEffort } from '../effort-mode';
import { exerciseDone, isExerciseDone } from '../exercise-done';
import { upsertExerciseSetting } from '../exercise-settings.repo';
import { visualIdFor } from '../exercise-visuals';
import { exercisesQuery, getExercise } from '../exercises.repo';
import { exerciseDisplayName, targetLine } from '../labels';
import { nextRung, stepAlong } from '../ladder';
import {
  clampInput,
  deriveLoad,
  exerciseHands,
  isPair,
  kgToUnit,
  machineLoadForTotal,
  machineLoadKind,
  PLATE_MACHINE_SEED,
  POST_MACHINE_SEED,
  rackWeights,
  reconcileLoad,
  rowInputMode,
  STACK_MACHINE_SEED,
  stackPins,
  unitToKg,
  weightOptional,
  type LoadDetail,
  type LoadMode,
  type MachineKind,
} from '../load';
import { sheetMode, typedMode } from '../load-sheet';
import { loadSummary } from '../load-summary';
import type { MuscleIndex } from '../muscle-load';
import { sideFieldFromTotal, sideStep, totalFromSide } from '../plate-math';
import { badgeDetail, badgeLabel } from '../programs/badge-copy';
import { takeRestBefore } from '../rest-taken';
import { seedRow } from '../row-seed';
import { DEFAULT_REST } from '../slot-draft';
import { bumpAnnouncement, setLoggedAnnouncement } from '../session-a11y';
import { sessionBadges } from '../session-badges';
import { LockBanner } from '../injuries/components/LockBanner';
import { NO_LOCKS, spareLocked, type LockIndex } from '../injuries/locks';
import { useInjuryWarning } from '../injuries/useInjuryWarning';
import {
  applySwap,
  deleteSet,
  logSet,
  overrideSnapshotLock,
  skipSnapshotExercise,
  skipSnapshotSet,
  updateSet,
  type PreviousSession,
  type SwapScope,
} from '../session.repo';
import { bumpValue, nextSetPrefill, weightText } from '../set-prefill';
import { expandRows, setRows } from '../set-rows';
import { isLoadless, rateSets } from '../strength';
import { ratedSessionsOf } from '../strength.repo';
import { useSetSuggestion } from '../useSetSuggestion';
import { similarExercises, swapOptions } from '../variants';
import type { PreviousWeek } from '../week-objective';
import {
  clearDraft,
  clearDraftLoads,
  editDraftKey,
  liveAfterDelete,
  liveDraftKey,
  readSessionDrafts,
  settleDeletedSet,
  useSessionDrafts,
  useSlotCounts,
  writeDraft,
  writeSlotCounts,
  type DraftKey,
  type Effort,
  type RowDraft,
} from '../workout-drafts';
import { ActiveSetRow } from './ActiveSetRow';
import { ExerciseDocButton } from './ExerciseDocButton';
import { ExerciseDoneCard } from './ExerciseDoneCard';
import { ExerciseFrames } from './ExerciseFrames';
import { LastTraining } from './LastTraining';
import { LoadPreviewSheet, type PreviewSet } from './LoadPreviewSheet';
import { MachineLoadChooser } from './MachineLoadChooser';
import type { FocusedRow, RowControls } from './SessionControlBar';
import { SessionNotes } from './SessionNotes';
import { LoggedRow, PendingRow, SkippedRow } from './SetRows';
import { SwapScopeSheet } from './SwapScopeSheet';
import { SwapSheet, swapOptionFor, type SwapOption } from './SwapSheet';
import { WeekObjectiveLine } from './WeekObjectiveLine';
import { WeightCalculatorSheet } from './WeightCalculatorSheet';

/** How long the "change it on the exercise page" hint stays after a load kind is chosen. */
const LOAD_HINT_MS = 12_000;

/** A glyph button in the page's action row (note, swap, skip): a real 44 dp box, no slop. */
const HEADER_BTN = 'h-11 w-11 items-center justify-center rounded-full active:bg-ink-700';

/** What the lifter reports after a set; `rir: null` = deliberately skipped. */
export type RequestEffort = () => Promise<Effort | null>;

type CardProps = {
  workoutLogId: string;
  planned: PlannedSlot;
  sets: SetLog[];
  unit: Units;
  /** The previous completed session of this exercise (prefill + "Last training"). */
  previous: PreviousSession | null;
  /** When the session began: the set suggestion reads the history before it. */
  sessionStartedAt: Date;
  /**
   * What each exercise trains (`muscleIndex`), read once by the screen: the
   * suggestion's history counts the work done before the exercise each time.
   */
  muscles: MuscleIndex;
  /**
   * Earlier sets this session on the exercise's muscle groups (`priorSharedSets`):
   * the suggestion accounts for the work already done.
   */
  priorShared: number;
  /** What the slot asked last week (`previousWeekPlan`), for the week objective line. */
  previousWeek: PreviousWeek | null;
  /**
   * The live row opens on the prefill chain (`nextSetPrefill`); off, it opens
   * empty and "Last training" is the only reference (`useSetPrefill`).
   */
  prefill: boolean;
  /**
   * The set suggestion is on (`useSuggestionSetting`: a custom program whose
   * switch is on). Off, the live row has no hint and the week objective no
   * direction words.
   */
  suggest: boolean;
  /**
   * How the session asks for effort (`effortModeFor`, the enrollment's pick or
   * the program's default): which sets may not log without one, and how every
   * effort on the card reads.
   */
  effortMode: EffortMode;
  /** A free session (`free-session.ts`): logging only, so no set row names a target. */
  logOnly?: boolean;
  /** How the exercise is loaded and whether each side is logged on its own. */
  facts: { equipment: Equipment | null; unilateral: boolean } | null;
  /** The owner's defaults for the exercise on the card (its last load config). */
  loadSetting: ExerciseSetting | null;
  userId: string;
  /** The lifter keeps a note on this exercise (the header pencil drops its "+"). */
  hasNote: boolean;
  /** Every exercise in the session: never offered again as a swap. */
  sessionExerciseIds: ReadonlySet<string>;
  /**
   * Runs `proceed` once the session allows this exercise's set: an exercise
   * left half done is settled first, and a first set ahead of exercises not
   * yet begun asks to move it up.
   */
  guardOrder: (proceed: () => void) => void;
  requestEffort: RequestEffort;
  /** A set or the whole exercise was just marked missed: the screen moves on, or finishes. */
  onSkipped: (patched: PlannedSlot) => void;
  onLogged: (info: {
    restSeconds: number;
    slotId: string;
    doneCount: number;
    /** The row just written: the live query has not caught up yet. */
    logged: SetLog;
    /** Never finishes the session (owner): an extra set, or an exercise added today, may have
     * more coming. */
    stay: boolean;
  }) => void;
  /**
   * The screen's docked bar (`SessionControlBar`) drives the focused row
   * through this handle: ± weight, ± reps, the effort pick.
   */
  controlsRef: Ref<RowControls>;
  /** What that bar shows of the focused row; null while there is none to drive. */
  onFocusRow: (row: FocusedRow | null) => void;
  /**
   * Where the session heads once this exercise is done (`sessionNext`), for
   * its finish card's "Next exercise"; null when no other exercise is open.
   */
  next: { name: string } | null;
  /** The finish card's "Next exercise": the screen pages there. */
  onNext: () => void;
  /** The finish card landed as the plan was settled: the screen scrolls it into view. */
  onDoneShown?: () => void;
  /** The lifter's, for the finish card's figure of the muscles (no still); unknown draws the default. */
  sex?: Sex | null;
  /**
   * The lifter's active problems (`useInjuryLocks`, owner's call 2026-12-10): an
   * exercise that loads one says so on the page, its first set asks once (a swap
   * or "Do it anyway", held), and the swap never offers one that loads it.
   */
  locks?: LockIndex;
};

/**
 * One exercise's page in the live session: its sets (logged, skipped, the live
 * row and a correction), swap and skip, the load sheets and, once its plan is
 * settled, its finish card (`ExerciseDoneCard`). The ± and effort controls are
 * the screen's docked bar, driving the row this card focuses (`controlsRef`,
 * `onFocusRow`). The workout screen mounts one at a time, keyed by slot, so
 * the card in view is the only one driving the bar. It sits straight on the
 * screen (owner's call, 2026-12-03): no card around the page, so the sets get
 * the width, and no title — the chip strip names the exercise above it.
 */
export const ExerciseCard = ({
  workoutLogId,
  planned,
  sets,
  unit,
  previous,
  sessionStartedAt,
  muscles,
  priorShared,
  previousWeek,
  prefill,
  suggest,
  effortMode,
  logOnly = false,
  facts,
  loadSetting,
  userId,
  hasNote,
  sessionExerciseIds,
  guardOrder,
  requestEffort,
  onSkipped,
  onLogged,
  controlsRef,
  onFocusRow,
  next,
  onNext,
  onDoneShown,
  sex = null,
  locks = NO_LOCKS,
}: CardProps) => {
  const t = useT();
  const { locale } = useI18n();
  const nf = useNumberFormat();
  const router = useRouter();
  const toast = useToast();
  const dialog = useDialog();
  const warnLocked = useInjuryWarning();
  const { brand, muted, info } = useTheme();
  // A soft lock: the page says so, and the first set asks until "Do it anyway"
  // is held for this exercise (kept on the snapshot, so a swap asks again).
  const lock = locks.lockOf(planned.exerciseId);
  const lockOverridden = planned.lockOverride?.exerciseId === planned.exerciseId;
  // The swap sheet's lists, read when it opens (never per render: the card
  // re-renders on every keystroke in the live row). Kept after closing, so
  // the sheet stays mounted and plays its fall.
  const [swap, setSwap] = useState<{
    current: SwapOption;
    variants: SwapOption[];
    others: SwapOption[];
  } | null>(null);
  const [swapOpen, setSwapOpen] = useState(false);
  // A variant picked but not yet scoped: the scope sheet asks why and for how long.
  const [pendingVariant, setPendingVariant] = useState<string | null>(null);
  // Drafts live in a module store keyed by workoutLogId: paging to another
  // exercise (or leaving training mode) unmounts this card, and the typed
  // values must survive that.
  const drafts = useSessionDrafts(workoutLogId);
  const { extra: extraRows } = useSlotCounts(workoutLogId, planned.slotId);
  // The load sheet and the row that opened it: it seeds from that row's draft
  // and applies there, never to whichever row the docked bar drives. The
  // target stays while the sheet plays its fall (`open` false); null = no row
  // to fill (the machine chooser above a finished exercise saves the setup only).
  const [calc, setCalc] = useState<{ key: DraftKey | null; open: boolean }>({
    key: null,
    open: false,
  });
  const openCalc = (key: DraftKey | null) => setCalc({ key, open: true });
  // The kind the sheet must open in when a stack was just chosen: the saved
  // setting and the row's draft still describe the plates for a tick.
  const [calcSeed, setCalcSeed] = useState<LoadDetail | null>(null);
  // The machine's loading, re-asked from the row's tag (plates per side, one post, stack).
  const [kindOpen, setKindOpen] = useState(false);
  // A logged set reopened for a correction; its draft lives under `editDraftKey`.
  const [editingId, setEditingId] = useState<string | null>(null);
  // The lifter's note, opened from the header pencil.
  const [noteOpen, setNoteOpen] = useState(false);
  // A logged weight on view as its plates / pin / dumbbells (read-only).
  const [preview, setPreview] = useState<PreviewSet | null>(null);
  // Shown once a machine's load kind is chosen: where to change it later.
  const [loadHint, setLoadHint] = useState(false);
  useEffect(() => {
    if (!loadHint) return;
    const id = setTimeout(() => setLoadHint(false), LOAD_HINT_MS);
    return () => clearTimeout(id);
  }, [loadHint]);

  const rows = useMemo(() => expandRows(planned.setGroups, t), [planned.setGroups, t]);
  const working = sets.filter((s) => !s.isWarmup);
  const doneCount = working.length;
  // Skipped rows are settled like logged ones: they hold their ordinal, and
  // the live row is the first ordinal neither skipped nor logged (`setRows`).
  const skippedSet = new Set(planned.skippedSets ?? []);
  const resolvedCount = doneCount + skippedSet.size;
  const planDone = resolvedCount >= rows.length;
  // The plan settled with something logged: the page closes on its finish card
  // instead of paging on (owner's call, 2026-12-03). An extra row open hides it
  // until that set is logged or dropped.
  const done = isExerciseDone({
    planned: rows.length,
    logged: doneCount,
    skipped: skippedSet.size,
    skippedWhole: !!planned.skipped,
  });
  const showDone = done && extraRows === 0;
  // It celebrates when a set logged (or skipped) while this page was in view
  // settled the plan; a page opened on an exercise already done draws it at rest.
  const [settledAtMount] = useState(resolvedCount);
  const celebrate = resolvedCount > settledAtMount;
  /**
   * A planned row says whether it measures effort; a set beyond the plan always
   * does — unless the program logs effort freely (`effortRequired`).
   */
  const wantsEffortAt = (i: number) => effortRequired(effortMode, rows[i]?.wantsEffort ?? true);
  // Snapshots from before the badges key existed carry `undefined` — normalize
  // instead of letting the row read `.length` off nothing.
  const badges = sessionBadges(planned.badges);

  const previousSets = previous?.sets ?? [];
  // The effort check's in-session line (owner's request, 2026-12-21): today's
  // sets against the same sets last time, said once a set did more at no less
  // reserve. Pure and cheap: a handful of sets each side.
  const previousRated = useMemo(
    () => (previous ? { at: previous.finishedAt.getTime(), sets: rateSets(previous.sets) } : null),
    [previous],
  );
  const noteOf = (logged: readonly SetLog[]): LiveEffortNote | null =>
    previousRated
      ? liveEffortNote(previousRated, rateSets(logged), sessionStartedAt.getTime())
      : null;
  const effortNote = noteOf(working);
  const noteContext = { t, unit, style: nf.style, mode: effortMode };

  // The finish card's numbers: today's sets against the plan and "Last
  // training", and the record against the exercise's history — read once the
  // card shows, never per keystroke.
  const loadless = isLoadless(facts?.equipment);
  const startedMs = sessionStartedAt.getTime();
  const history = useMemo(
    () =>
      showDone
        ? ratedSessionsOf(userId, planned.exerciseId, {
            before: { id: workoutLogId, startedAt: new Date(startedMs) },
          })
        : [],
    [showDone, userId, planned.exerciseId, workoutLogId, startedMs],
  );
  const doneStats = showDone
    ? exerciseDone({
        sets: working,
        planned: rows.length,
        skipped: skippedSet,
        previous: previousSets,
        history,
        loadless,
        session: { logId: workoutLogId, startedAt: startedMs },
      })
    : null;
  // What the weight field holds: per side on a plate-loaded exercise (bar, or a
  // machine the lifter marked as plates), one dumbbell, else the total. The
  // draft's `weight` is always the total; `side` is presentation on top of it.
  const inputMode = rowInputMode(facts, loadSetting?.load, unit);
  // How many dumbbells a set moves: the exercise's fact, never asked (a pair
  // unless it holds one in both hands, works one side with one, or is a bell).
  const hands = exerciseHands({
    id: planned.exerciseId,
    unilateral: !!facts?.unilateral,
    equipment: facts?.equipment ?? null,
  });
  const perSide = inputMode.mode === 'perSide' ? inputMode : null;
  // A pin stack the lifter has described (base + increment): every total is a pin.
  const stack =
    inputMode.mode === 'total' &&
    loadSetting?.load?.kind === 'machine' &&
    loadSetting.load.incrementKg > 0
      ? loadSetting.load
      : null;
  // A stack not described yet still picks: the field opens the sheet, which
  // asks for the base and the plate first (a cable, or a machine marked stack).
  const stackLoaded =
    inputMode.mode === 'total' &&
    (facts?.equipment === 'cable' ||
      (facts?.equipment === 'machine' && machineLoadKind(loadSetting?.load) === 'stack'));
  // Dumbbells come off the gym's rack (a kettlebell's sizes are no rack's: typed).
  const rackPicked = inputMode.mode === 'perHand' && facts?.equipment === 'dumbbell';
  // Plates, pins and dumbbells are picked in the load sheet, never typed: the
  // number is always one the gym holds, and the prefill arrives as plates, a pin
  // or a dumbbell.
  const picker = !!perSide || !!stack || stackLoaded || rackPicked;
  const baseInUnit = perSide ? kgToUnit(perSide.baseKg, unit) : 0;
  const sideOf = (draft: RowDraft): string =>
    draft.side ?? (perSide ? sideFieldFromTotal(draft.weight, baseInUnit, perSide.sides) : '');
  /** The detail the row's number describes, in the current input mode. */
  const deriveFor = (draft: RowDraft): LoadDetail | null =>
    deriveLoad({
      mode: inputMode,
      value: parseDecimal(perSide ? sideOf(draft) : draft.weight),
      unit,
      setting: loadSetting?.load,
      hands,
    });
  // A machine the lifter has not yet described: plates or a pin stack decides
  // what the row asks for, so the card asks first.
  const needsMachineKind =
    facts?.equipment === 'machine' && machineLoadKind(loadSetting?.load) === null;
  // The sheet's first mode: a machine not yet described offers its stack first;
  // a kit nobody named opens on the plain number its row holds, not on a bar.
  const preferMode: LoadMode | undefined = needsMachineKind
    ? 'machine'
    : picker
      ? undefined
      : 'none';
  /**
   * Whether the sheet opens on a typed number for this draft — the load added
   * to body weight, a band, a kettlebell, a plain total — its field focused,
   * keyboard up: the row's weight field raises no keyboard in any mode.
   */
  const typedFor = (draft: RowDraft) =>
    typedMode(
      sheetMode(facts?.equipment ?? null, draft.load ?? loadSetting?.load ?? null, preferMode),
      facts?.equipment ?? null,
    );
  // Which planned row a logged set sits on (skipped ordinals shift the rest
  // down), and the live row: the first ordinal neither skipped nor logged. Its
  // ordinal moves (a deleted set, a restored skip) but its draft key does not,
  // so what was typed stays.
  const { model, live: liveIndex } = setRows({
    planned: rows.length,
    skipped: skippedSet,
    working,
    extra: extraRows,
  });
  const liveKey: DraftKey | null = liveIndex != null ? liveDraftKey(planned.slotId) : null;
  const editing = editingId ? (working.find((s) => s.id === editingId) ?? null) : null;
  const editKey: DraftKey | null = editing ? editDraftKey(planned.slotId, editing.id) : null;
  const editIndex = editing ? model.findIndex((r) => r.logged?.id === editing.id) : -1;
  /** The row the docked bar drives: the correction in progress, else the live row. */
  const focusKey = editKey ?? liveKey;
  /**
   * A logged set is open for a correction: until it is saved or cancelled it is
   * the only thing on this exercise that takes input. The live row, the other
   * sets' pencils, a skipped set's restore, the extra set, skip and swap all
   * wait, dimmed — the live row's load picker used to open the ONE sheet on the
   * correction, and a second pencil dropped the first correction's draft.
   */
  const correcting = editing != null;

  // The set suggestion (a hint beside the live row, never a fill) and the week
  // objective, from the exercise's recent history read once per card.
  const { live: liveSuggestion, objective } = useSetSuggestion({
    userId,
    planned,
    badges,
    sessionStartedAt,
    muscles,
    working,
    model,
    liveIndex,
    priorShared,
    equipment: facts?.equipment ?? null,
    inputMode,
    stack,
    savedLoad: loadSetting?.load ?? null,
    unit,
    effortMode,
    previousWeek,
    enabled: suggest,
  });

  const seedLive = (): RowDraft => {
    // Prefill off (automatic on a beginner's Foundations, or the lifter's
    // choice): every set is filled by hand — no number, no picture to confirm.
    if (!prefill) return { weight: '', reps: '', effort: null, load: null };
    // Only the live row seeds (a correction starts from its own set).
    const i = liveIndex ?? 0;
    // Set 1 opens on last session's set 1; every later set on the set just
    // logged here (`nextSetPrefill`) — and the plates, pin or dumbbells come
    // with the number (`seedRow`).
    const fill = nextSetPrefill({
      index: i,
      planReps: rows[i]?.reps,
      prevPlanReps: i > 0 ? rows[i - 1]?.reps : undefined,
      previous: previousSets,
      logged: working,
    });
    return seedRow({
      fill,
      mode: inputMode,
      unit,
      setting: loadSetting?.load,
      hands,
    });
  };
  /**
   * A correction starts from what was logged — never from history — to the
   * cent, like every field: the display's rounding (`weightText`, a quarter in
   * kg) re-saved an exact 13.37 as 13.25 when only the reps were fixed.
   */
  const editSeed = (logged: SetLog): RowDraft => ({
    weight: formatNumber(kgToUnit(logged.weightKg, unit)),
    reps: String(logged.reps),
    effort:
      logged.rir != null || logged.isFailure
        ? { rir: logged.rir, failure: logged.isFailure }
        : null,
    load: logged.load ?? null,
  });
  const seedFor = (key: DraftKey): RowDraft =>
    key === editKey && editing ? editSeed(editing) : seedLive();
  const draftFor = (key: DraftKey): RowDraft => drafts.get(key) ?? seedFor(key);
  // The store, not the render snapshot: two writes in one handler (snap, then
  // log) must each see the other.
  const freshDraft = (key: DraftKey): RowDraft =>
    readSessionDrafts(workoutLogId).get(key) ?? seedFor(key);
  // Every change to the number re-derives how it is built (`deriveLoad`), so a
  // ± tap keeps the plates; the sheet is the one caller that hands its own `load`.
  const patchDraft = (key: DraftKey, patch: Partial<RowDraft>) => {
    const next = { ...freshDraft(key), ...patch };
    // A total or per-hand number (± or Use) stops at the cap (per-side is capped in `setSide`).
    if ('weight' in patch && !('side' in patch) && !perSide) {
      const typed = parseDecimal(next.weight);
      if (typed != null) {
        const capped = clampInput(inputMode.mode, typed, unit);
        if (capped !== typed) next.weight = formatNumber(capped);
      }
    }
    const renumbered = ('weight' in patch || 'side' in patch) && !('load' in patch);
    writeDraft(workoutLogId, key, renumbered ? { ...next, load: deriveFor(next) } : next);
  };
  /** A side the ± set (or its snap): the total follows. */
  const setSide = (key: DraftKey, text: string) => {
    const typed = parseDecimal(text);
    const side = typed == null ? null : clampInput('perSide', typed, unit);
    patchDraft(key, {
      side: side == null || side === typed ? text : formatNumber(side),
      weight:
        side == null ? '' : formatNumber(totalFromSide(side, baseInUnit, perSide?.sides ?? 2)),
    });
  };
  /**
   * The number the row itself produced, onto what exists: a side the ± stepped
   * to the smallest plate. Silent — this IS the rounding the lifter expects,
   * not a correction. Nothing else is snapped: a side DERIVED from a total —
   * the sheet's, a seed's, a correction's — and any number typed in the sheet
   * (a kettlebell's, a plain total, an exact weight) is logged exactly as it
   * reads, the field being named "Exact weight" there.
   */
  const snapDraft = (key: DraftKey) => {
    if (!perSide) return;
    const draft = freshDraft(key);
    if (draft.side === undefined) return;
    const side = parseDecimal(draft.side);
    if (side == null) return;
    const snapped = snapTo(side, sideStep(unit));
    if (snapped !== side) setSide(key, formatNumber(snapped));
  };

  const setExtraRows = (n: number) =>
    writeSlotCounts(workoutLogId, planned.slotId, { extra: Math.max(0, n) });

  const stepDraft = (key: DraftKey, field: 'weight' | 'reps', delta: number) => {
    const draft = freshDraft(key);
    // A stack moves along its pins (past a plate change too): as far as the step
    // reaches without passing it, at least one pin, never between two holes.
    if (field === 'weight' && stack) {
      const pins = stackPins(stack, unit);
      const next = stepAlong(pins, parseDecimal(draft.weight) ?? pins[0] ?? 0, delta);
      const pin = pins.indexOf(next);
      patchDraft(key, {
        weight: formatNumber(next),
        // The pin itself: a round trip through the rounded number missed it in the other unit.
        load: pin < 0 ? machineLoadForTotal(unitToKg(next, unit), stack) : { ...stack, steps: pin },
      });
      return;
    }
    // A dumbbell moves ONE dumbbell along the rack, whatever the step: an odd
    // one the gym has (a 12 on a rack of 5s) is a stop, never jumped over.
    if (field === 'weight' && rackPicked) {
      const weights = rackWeights(dumbbellRack(unit), unit);
      const current = parseDecimal(draft.weight);
      // Nothing yet: + starts on the lightest dumbbell, − stays empty.
      const next =
        current == null ? (delta > 0 ? weights[0] : undefined) : nextRung(weights, current, delta);
      // The detail (its hands) follows the number in `patchDraft`.
      if (next != null) patchDraft(key, { weight: formatNumber(next) });
      return;
    }
    // On a plate-loaded row the ± steps the SIDE: that is the number in hand,
    // and the total plus its plates follow from it.
    if (field === 'weight' && perSide) {
      setSide(key, bumpValue(parseDecimal(sideOf(draft)) ?? 0, delta));
      return;
    }
    const current = parseDecimal(draft[field]) ?? 0;
    // Weight keeps every typed decimal (no silent plate rounding); reps stay ≥ 1.
    const next =
      field === 'weight' ? bumpValue(current, delta) : String(Math.max(1, current + delta));
    patchDraft(key, { [field]: next } as Partial<RowDraft>);
  };
  const bump = (field: 'weight' | 'reps', delta: number) => {
    if (!focusKey) return;
    haptic('tap');
    stepDraft(focusKey, field, delta);
    // Focus stays on the ± button, so the number it changed is spoken — as the
    // field writes it, the style's decimal separator, never the draft's text.
    announce(bumpAnnouncement(field, nf.field(freshDraft(focusKey)[field]), unit, t));
  };

  /**
   * The typed row as numbers, or null after the toast that names what is
   * missing — except a missing RIR, which reads as 'effort': the check asks for
   * it (`readWithEffort`) instead of refusing.
   */
  const readDraft = (key: DraftKey, wantsEffort: boolean) => {
    // A side the ± stepped lands on the plates as the set is logged.
    snapDraft(key);
    const draft = freshDraft(key);
    // Bodyweight and band sets may leave it empty: nothing added logs as 0.
    const w =
      weightOptional(facts?.equipment) && !draft.weight.trim() ? 0 : parseDecimal(draft.weight);
    // Reps are whole: a "8.5" is a typo, not half a rep.
    const r = parseInteger(draft.reps);
    if (w == null) {
      toast.error(t('training.needWeight'));
      return null;
    }
    if (r == null || r <= 0) {
      toast.error(t('training.needReps'));
      return null;
    }
    // A prescription that measures effort is not logged without it (free mode
    // never asks): the docked bar's effort chip picks it ahead, else the
    // check opens the picker. Free mode's "no effort" is no reading either.
    const effort = draft.effort;
    if (wantsEffort && (!effort || isNoEffort(effort))) return 'effort' as const;
    const weightKg = unit === 'lb' ? lbToKg(w) : w;
    return {
      weightKg,
      reps: r,
      load: reconcileLoad({
        draft: draft.load,
        setting: loadSetting?.load,
        weightKg,
        hands,
      }),
      rir: effort?.rir ?? null,
      isFailure: effort?.failure ?? false,
    };
  };

  /** `readDraft`, but a missing RIR opens the effort sheet and the pick completes the set. */
  const readWithEffort = async (key: DraftKey, wantsEffort: boolean) => {
    const read = readDraft(key, wantsEffort);
    if (read !== 'effort') return read;
    const picked = await requestEffort();
    if (!picked) return null;
    patchDraft(key, { effort: picked });
    const again = readDraft(key, wantsEffort);
    return again === 'effort' ? null : again;
  };

  const confirm = async () => {
    if (correcting || !liveKey || liveIndex == null) return;
    const key = liveKey;
    const index = liveIndex;
    // Checked before the order question: an incomplete row never asks to move.
    const read = await readWithEffort(key, wantsEffortAt(index));
    if (!read) return;
    // The exercise loads a problem the lifter reported: ask once before loading it.
    if (lock && !lockOverridden) {
      warnLocked({
        exerciseName: planned.name,
        lock,
        onSwap: facts ? openSwap : undefined,
        onProceed: () => {
          overrideSnapshotLock(workoutLogId, planned.slotId, planned.exerciseId);
          logRow(key, index, read);
        },
      });
      return;
    }
    logRow(key, index, read);
  };

  /** The live row's set, read and complete, written once the order allows it. */
  const logRow = (
    key: DraftKey,
    index: number,
    read: NonNullable<Awaited<ReturnType<typeof readWithEffort>>>,
  ) => {
    const extra = index >= rows.length;
    guardOrder(() => {
      const logged = logSet({
        workoutLogId,
        exerciseId: planned.exerciseId,
        ...read,
        // The rest actually taken since the last set (the summary's time breakdown).
        restBeforeSeconds: takeRestBefore(workoutLogId),
      });
      haptic('confirm');
      clearDraft(workoutLogId, key);
      // The row turns into a logged one and the rest starts: say so, or a
      // screen reader user hears nothing at all. The set that settles the plan
      // says the exercise is complete in the same breath: its finish card
      // lands under it, and a second announcement would cut the first off.
      const completes =
        !extra &&
        isExerciseDone({
          planned: rows.length,
          logged: doneCount + 1,
          skipped: skippedSet.size,
          skippedWhole: !!planned.skipped,
        });
      // The effort check speaks only when its line appears or changes kind: a
      // line that stays from set to set is read once, never per set.
      const note = noteOf([...working, logged]);
      const noteNews = note && note.kind !== effortNote?.kind ? note : null;
      announce(
        [
          setLoggedAnnouncement(
            {
              n: index + 1,
              weight: weightText(read.weightKg, unit, nf.style),
              unit,
              reps: read.reps,
              twoDumbbells: isPair(read.load),
            },
            t,
          ),
          completes
            ? t('exerciseDone.announce', {
                name: planned.name,
                done: doneCount + 1,
                total: rows.length,
              })
            : null,
          noteNews ? liveNoteCopy(noteNews, noteContext) : null,
        ]
          .filter(Boolean)
          .join(' '),
      );
      // The extra row is spent, or another would open by itself.
      if (extra) setExtraRows(extraRows - 1);
      onLogged({
        restSeconds: planned.restSeconds ?? DEFAULT_REST,
        slotId: planned.slotId,
        doneCount: doneCount + 1,
        logged,
        stay: extra || !!planned.added,
      });
    });
  };

  /** Rewrite the set being corrected; no rest and no advance — nothing new happened. */
  const confirmEdit = async () => {
    if (!editing || !editKey) return;
    const read = await readWithEffort(editKey, wantsEffortAt(editIndex));
    if (!read) return;
    updateSet(editing.id, read);
    haptic('confirm');
    clearDraft(workoutLogId, editKey);
    setEditingId(null);
  };
  const cancelEdit = () => {
    if (editKey) clearDraft(workoutLogId, editKey);
    setEditingId(null);
  };
  /** One correction at a time: another pencil waits until this one is saved or cancelled. */
  const startEdit = (id: string) => {
    if (correcting) return;
    setEditingId(id);
  };
  /**
   * The correction's delete, once its dialog's hold completes. Deleting the
   * exercise's last set steps the live row back onto its place with what the
   * correction held — the lifter's numbers, not the prefill
   * (`liveAfterDelete`); an earlier set leaves the live row as it is.
   */
  const deleteEditing = () => {
    if (!editing || !editKey) return;
    const carried = liveAfterDelete({
      workingIds: working.map((s) => s.id),
      deletedId: editing.id,
      edit: freshDraft(editKey),
      plannedRows: rows.length,
      skipped: skippedSet,
      extraRows,
    });
    deleteSet(editing.id);
    settleDeletedSet(
      workoutLogId,
      editKey,
      carried ? { key: liveDraftKey(planned.slotId), draft: carried } : null,
    );
    setEditingId(null);
  };
  /**
   * The correction's trash asks first, naming the set: a plain glyph among the
   * row's inputs was too small a target to hold (owner's call, 2026-12-01), so
   * the hold is the dialog's full-size action.
   */
  const confirmDeleteEditing = (n: number) =>
    dialog.confirm({
      title: t('training.deleteSetTitle', { n }),
      message: t('training.deleteSetBody'),
      confirmLabel: t('training.deleteSet', { n }),
      destructive: true,
      onConfirm: deleteEditing,
    });

  const pickEffort = async () => {
    if (!focusKey) return;
    const picked = await requestEffort();
    // Free mode's "No effort" stays in the draft as itself (`NO_EFFORT`), so the
    // chip reads "none, by choice" rather than "not picked"; it logs as no effort.
    if (picked)
      patchDraft(focusKey, {
        effort: isNoEffort(picked) && effortMode !== 'free' ? null : picked,
      });
  };

  // The swap sheet lists the exercise on the card, then its variants (the
  // plan's movement on other kit), then — set apart — other movements for the
  // same muscles. Picking one asks for the scope before the snapshot changes.
  const optionFor = (e: Exercise): SwapOption => swapOptionFor(e, locale, t);
  const openSwap = () => {
    const onCard = correcting ? null : getExercise(planned.exerciseId);
    if (!onCard) return;
    // Swapping back to the planned exercise is always offered; another one
    // already in the session is not, or the swap would repeat it. Nothing that
    // loads an active problem is offered (owner's call, 2026-12-10).
    const variants = spareLocked(
      swapOptions(planned).filter(
        (id) => id === planned.originalExerciseId || !sessionExerciseIds.has(id),
      ),
      (id) => id,
      locks,
    ).flatMap((id) => {
      const e = getExercise(id);
      return e ? [optionFor(e)] : [];
    });
    const taken = new Set([...sessionExerciseIds, ...variants.map((o) => o.id)]);
    setSwap({
      current: optionFor(onCard),
      variants,
      others: similarExercises(
        onCard,
        spareLocked(exercisesQuery(userId).all(), (e) => e.id, locks),
        taken,
      ).map(optionFor),
    });
    setSwapOpen(true);
  };
  const pendingExercise = pendingVariant ? getExercise(pendingVariant) : null;
  const pickVariant = (id: string) => {
    if (id === planned.exerciseId || !getExercise(id)) return;
    // A free session (`logOnly`) has no plan for a swap to reach beyond today, so the
    // scope sheet ("for how long") has nothing to ask: the swap is today's, at once.
    if (logOnly) {
      swapTo(id, { reason: 'preference', scope: { kind: 'session' } });
      return;
    }
    setPendingVariant(id);
  };
  const confirmSwap = (choice: { reason: SwapReason; scope: SwapScope }) => {
    const id = pendingVariant;
    setPendingVariant(null);
    if (id) swapTo(id, choice);
  };
  const swapTo = (id: string, { reason, scope }: { reason: SwapReason; scope: SwapScope }) => {
    const e = getExercise(id);
    if (!e) return;
    applySwap({
      logId: workoutLogId,
      slotId: planned.slotId,
      exerciseId: e.id,
      exerciseName: exerciseDisplayName(e, locale),
      reason,
      scope,
    });
    clearDraftLoads(workoutLogId, planned.slotId);
  };
  // Skips are confirmed with a hold: they write "missed" into the session.
  const skipSet = () => {
    if (correcting || !liveKey || liveIndex == null) return;
    const key = liveKey;
    const index = liveIndex;
    dialog.confirm({
      title: t('training.skipSetTitle', { n: index + 1 }),
      message: t('training.skipSetBody'),
      confirmLabel: t('training.skipSet'),
      destructive: true,
      onConfirm: () => {
        skipSnapshotSet(workoutLogId, planned.slotId, index, true);
        clearDraft(workoutLogId, key);
        onSkipped({
          ...planned,
          skippedSets: [...(planned.skippedSets ?? []), index].sort((a, b) => a - b),
        });
      },
    });
  };
  const restoreSet = (index: number) => {
    if (!correcting) skipSnapshotSet(workoutLogId, planned.slotId, index, false);
  };
  const skipExercise = () => {
    if (correcting) return;
    dialog.confirm({
      title: t('training.skipExerciseTitle'),
      message: t('training.skipExerciseBody'),
      confirmLabel: t('training.skipExercise'),
      destructive: true,
      onConfirm: () => {
        skipSnapshotExercise(workoutLogId, planned.slotId, true);
        onSkipped({ ...planned, skipped: { at: Date.now() } });
      },
    });
  };
  const restoreExercise = () => skipSnapshotExercise(workoutLogId, planned.slotId, false);

  const focusDraft = focusKey ? draftFor(focusKey) : null;
  const calcDraft = calc.key ? draftFor(calc.key) : null;
  const focusWantsEffort = editing
    ? wantsEffortAt(editIndex)
    : liveIndex != null
      ? wantsEffortAt(liveIndex)
      : false;

  // The docked bar (`SessionControlBar`) drives the focused row from outside
  // the scroll: this card hands the screen its handlers, fresh every render,
  // and publishes what the bar shows of the row as primitives, so the screen
  // re-renders when the set, its effort or its prescription changes, never on
  // a keystroke. A skipped exercise, or one with nothing left open, has no row
  // to drive: the bar hides. Paging unmounts the card and clears it first.
  const focusShown = focusKey != null && !planned.skipped;
  const focusSet = (editing ? editIndex : (liveIndex ?? 0)) + 1;
  const focusEffort = focusDraft?.effort ?? null;
  const effortPicked = focusEffort != null;
  const effortRir = focusEffort?.rir ?? null;
  const effortFailure = focusEffort?.failure ?? false;
  useLayoutEffect(() => {
    onFocusRow(
      focusShown
        ? {
            slotId: planned.slotId,
            setNumber: focusSet,
            editing: correcting,
            effort: effortPicked ? { rir: effortRir, failure: effortFailure } : null,
            wantsEffort: focusWantsEffort,
          }
        : null,
    );
    return () => onFocusRow(null);
  }, [
    onFocusRow,
    focusShown,
    planned.slotId,
    focusSet,
    correcting,
    effortPicked,
    effortRir,
    effortFailure,
    focusWantsEffort,
  ]);
  useImperativeHandle(controlsRef, () => ({ bump, pickEffort: () => void pickEffort() }));

  const machineKind = facts?.equipment === 'machine' ? machineLoadKind(loadSetting?.load) : null;
  // Any machine's kit re-opens the choice of how it is loaded.
  const onChangeKind = machineKind ? () => setKindOpen(true) : undefined;
  /** What the live row and a correction share: the draft under `key`, how its load reads, the sheet. */
  const draftRowProps = (key: DraftKey) => {
    const draft = draftFor(key);
    return {
      draft,
      unit,
      onChange: (patch: Partial<RowDraft>) => patchDraft(key, patch),
      onOpenLoad: () => openCalc(key),
      typed: typedFor(draft),
      summary: loadSummary({
        mode: inputMode,
        equipment: facts?.equipment ?? null,
        setting: loadSetting?.load,
        draft,
        hands,
        unilateral: !!facts?.unilateral,
        unit,
        style: nf.style,
        t,
      }),
      onChangeKind,
      // An empty weight logs as 0 here: a screen reader hears that it may stay empty.
      weightHint: weightOptional(facts?.equipment)
        ? t(
            facts?.equipment === 'band'
              ? 'training.weightOptionalBand'
              : 'training.weightOptionalBody',
          )
        : undefined,
    };
  };
  // Plates write their seed at once; a stack needs base + pins, so it opens the sheet.
  // Re-choosing from the row's tag resets the saved picture the same way the
  // exercise page does: the next number is built on the new kind.
  const chooseMachineKind = (kind: MachineKind) => {
    if (kind === machineKind) return;
    if (focusKey) clearDraftLoads(workoutLogId, planned.slotId);
    if (kind === 'stack') {
      // Saved at once, like plates: the choice sticks even if the sheet is
      // closed before the plate weight is typed, and the row's field reopens it.
      upsertExerciseSetting(userId, planned.exerciseId, { load: STACK_MACHINE_SEED });
      setCalcSeed(STACK_MACHINE_SEED);
      openCalc(focusKey);
      setLoadHint(true);
      return;
    }
    upsertExerciseSetting(userId, planned.exerciseId, {
      load: kind === 'post' ? POST_MACHINE_SEED : PLATE_MACHINE_SEED,
    });
    setLoadHint(true);
  };
  const kindItems: SelectItem<MachineKind>[] = [
    { value: 'plates', label: t('load.platesPerSide') },
    { value: 'post', label: t('load.platesOnePost') },
    { value: 'stack', label: t('load.machineStack') },
  ];

  const visualId = visualIdFor({ id: planned.exerciseId, name: planned.name });

  return (
    // Straight on the screen, inside its gutter: the card that framed the page
    // only took width from the sets (owner's call, 2026-12-03).
    <View className="mb-3">
      {/* The chip strip names the exercise on screen, so the page repeats it for
          a screen reader only: a header it lands on first, drawn as nothing. */}
      <Text
        accessibilityRole="header"
        className="absolute left-0 top-0 h-px w-px overflow-hidden text-transparent"
      >
        {planned.name}
      </Text>
      {lock ? (
        <LockBanner
          lock={lock}
          overridden={lockOverridden}
          onSwap={facts && !correcting ? openSwap : undefined}
        />
      ) : null}
      {/* The movement first, as a still: what to do reads faster than its name. */}
      {visualId ? (
        <View className="mb-3">
          <ExerciseFrames visualId={visualId} accessibilityLabel={planned.name} autoplay={false} />
        </View>
      ) : null}
      {/* The exercise's actions, centred under it. Each glyph owns a real 44 dp
          box with no slop; the doc button keeps its own 8 dp slop, which the
          gap holds clear of its neighbour's box. */}
      <View className="flex-row items-center justify-center gap-3">
        {/* The lifter's note, one tap away: a pencil, with a "+" until there is one. */}
        <Pressable
          onPress={() => setNoteOpen((open) => !open)}
          accessibilityRole="button"
          accessibilityLabel={t(hasNote ? 'exNote.edit' : 'exNote.add')}
          className={HEADER_BTN}
        >
          <EditIcon color={hasNote ? info : muted} size={16} />
          {!hasNote ? (
            <View className="absolute right-1.5 top-1.5 h-3 w-3 items-center justify-center rounded-full bg-ink-700">
              <PlusIcon color={brand} size={9} strokeWidth={3} />
            </View>
          ) : null}
        </Pressable>
        {/* The swap glyph opens the variants and same-muscle options. */}
        {facts ? (
          <Pressable
            onPress={openSwap}
            disabled={correcting}
            accessibilityRole="button"
            accessibilityLabel={t('training.alternatives')}
            className={[HEADER_BTN, correcting ? 'opacity-40' : ''].join(' ')}
          >
            <SwapIcon color={muted} size={17} />
          </Pressable>
        ) : null}
        {!planned.skipped ? (
          <Pressable
            onPress={skipExercise}
            disabled={correcting}
            accessibilityRole="button"
            accessibilityLabel={t('training.skipExercise')}
            className={[HEADER_BTN, correcting ? 'opacity-40' : ''].join(' ')}
          >
            <SkipIcon color={muted} size={17} />
          </Pressable>
        ) : null}
        <ExerciseDocButton exerciseId={planned.exerciseId} size={17} />
      </View>
      {swap ? (
        <SwapSheet
          visible={swapOpen}
          onClose={() => setSwapOpen(false)}
          current={swap.current}
          variants={swap.variants}
          others={swap.others}
          onPick={pickVariant}
        />
      ) : null}
      <OptionSheet
        visible={kindOpen}
        onClose={() => setKindOpen(false)}
        label={t('load.machineKindTitle')}
        items={kindItems}
        value={machineKind ?? undefined}
        onChange={(kind) => {
          setKindOpen(false);
          chooseMachineKind(kind);
        }}
      />
      <SwapScopeSheet
        visible={pendingVariant !== null}
        exerciseName={pendingExercise ? exerciseDisplayName(pendingExercise, locale) : ''}
        onClose={() => setPendingVariant(null)}
        onConfirm={confirmSwap}
      />

      {/* Cues and facts share ONE sideways line — a second strip, or a hint
          wrapping under it, moved the sets down on some cards and not others. */}
      {badges.length || facts?.unilateral ? (
        <View className="mt-2">
          <BadgeRow
            mono
            tone="brand"
            bleed={SCREEN_GUTTER}
            items={[
              ...badges.map((b, i) => {
                // A pause is technique, not a tag: it reads in full and in `info`
                // so it is not forgotten by set three.
                const detail = badgeDetail(b, locale);
                const label = badgeLabel(b, locale);
                return detail
                  ? { value: `${b}-${i}`, label: `${label} · ${detail}`, tone: 'info' as const }
                  : { value: `${b}-${i}`, label };
              }),
              ...(facts?.unilateral
                ? [
                    {
                      value: 'unilateral',
                      label: `${t('training.unilateral')} · ${t('training.unilateralHint')}`,
                      tone: 'info' as const,
                      mono: false,
                    },
                  ]
                : []),
            ]}
          />
        </View>
      ) : null}

      <SessionNotes
        slotNote={planned.notes}
        exerciseId={planned.exerciseId}
        editing={noteOpen}
        onEditingChange={setNoteOpen}
      />

      {previous?.sets.length ? (
        <LastTraining
          previous={previous}
          unit={unit}
          effortMode={effortMode}
          onSetPress={setPreview}
        />
      ) : null}
      {objective ? <WeekObjectiveLine objective={objective} /> : null}

      {/* Asked once per machine, before the first number: plates and a pin stack
          are different rows (per side vs total) and different pictures. */}
      {needsMachineKind ? (
        <View className="mt-3 rounded-field border border-ink-700 bg-ink-850 px-3 py-2.5">
          {/* The one box left on the page: a question asked once, before the sets.
              It paints the inset fill, so the chooser's strip fades into it. */}
          <OnSurface surface="sunken">
            <MachineLoadChooser value={null} onChange={chooseMachineKind} />
          </OnSurface>
        </View>
      ) : loadHint ? (
        <View className="mt-3 flex-row flex-wrap items-center gap-x-1.5">
          <Text className={META_TEXT}>{t('training.loadTypeSaved')}</Text>
          <TextLink
            label={t('training.loadTypeChange')}
            onPress={() =>
              router.push({
                pathname: '/training/exercise/[id]',
                params: { id: planned.exerciseId },
              })
            }
          />
        </View>
      ) : null}

      {planned.skipped ? (
        <View className="mt-3 flex-row items-center justify-between gap-3 rounded-field border border-red-500/30 bg-red-500/10 px-3 py-2.5">
          <Text className="flex-1 text-sm font-sans-semibold text-red-400">
            {t('training.skippedExercise')}
          </Text>
          <TextLink label={t('training.restore')} onPress={restoreExercise} />
        </View>
      ) : null}

      <View className={planned.skipped ? 'hidden' : 'mt-3 gap-1.5'}>
        {model.map(({ i, logged }) => {
          const key = `${i}`;
          const row = rows[i] ?? null;
          const legend = row && !logOnly ? targetLine(row, t) : null;
          if (skippedSet.has(i)) {
            return (
              <SkippedRow
                key={key}
                label={String(i + 1)}
                text={t('training.skippedSet')}
                onRestore={() => restoreSet(i)}
                locked={correcting}
              />
            );
          }
          if (logged && editKey && logged.id === editingId) {
            return (
              <ActiveSetRow
                key={editKey}
                label={t('training.setEditing', { n: i + 1 })}
                legend={legend}
                {...draftRowProps(editKey)}
                onConfirm={() => void confirmEdit()}
                onRemove={cancelEdit}
                removeLabel={t('training.cancelEdit')}
                onDelete={() => confirmDeleteEditing(i + 1)}
                deleteLabel={t('training.deleteSet', { n: i + 1 })}
              />
            );
          }
          if (logged) {
            return (
              <LoggedRow
                key={logged.id}
                label={String(i + 1)}
                logged={logged}
                unit={unit}
                effortMode={effortMode}
                onEdit={() => startEdit(logged.id)}
                onWeightPress={() => setPreview(logged)}
                locked={correcting}
              />
            );
          }
          if (!liveKey || i !== liveIndex) {
            return <PendingRow key={key} label={String(i + 1)} legend={legend} />;
          }
          return (
            <ActiveSetRow
              key={key}
              label={t('training.setN', { n: i + 1 })}
              legend={legend}
              {...draftRowProps(liveKey)}
              suggestion={liveSuggestion}
              locked={correcting}
              onConfirm={() => void confirm()}
              onSkip={row ? skipSet : undefined}
              skipLabel={t('training.skipSetN', { n: i + 1 })}
              onRemove={
                row
                  ? undefined
                  : () => {
                      clearDraft(workoutLogId, liveKey);
                      setExtraRows(extraRows - 1);
                    }
              }
            />
          );
        })}
      </View>

      {effortNote && !planned.skipped ? (
        // Information, never an alarm: the sky glyph and the words, no box.
        <View className="mt-3 flex-row gap-2" testID="effort-note">
          <View className="pt-1">
            <InfoCircleIcon color={info} size={16} />
          </View>
          <Text className={`min-w-0 flex-1 ${BODY_TEXT}`}>
            {liveNoteCopy(effortNote, noteContext)}
          </Text>
        </View>
      ) : null}

      {doneStats ? (
        // The finish: what the sets added up to, then "Add a set" (the extra
        // set's own way in while it shows) and "Next exercise".
        <ExerciseDoneCard
          stats={doneStats}
          exercise={{
            name: planned.name,
            visualId,
            muscles: muscles.get(planned.exerciseId) ?? null,
            sex,
          }}
          unit={unit}
          next={next}
          onNext={onNext}
          onAddSet={() => {
            if (!correcting) setExtraRows(extraRows + 1);
          }}
          celebrate={celebrate}
          onShown={onDoneShown}
          locked={correcting}
        />
      ) : null}
      <View className="mt-2 flex-row items-center justify-center gap-4">
        {/* Extra sets only unlock once the plan is done — sets have an order. */}
        {planDone && !showDone ? (
          <Pressable
            onPress={() => {
              if (!correcting) setExtraRows(extraRows + 1);
            }}
            disabled={correcting}
            accessibilityRole="button"
            className={[
              'min-h-11 flex-row items-center gap-1 px-3',
              correcting ? 'opacity-40' : '',
            ].join(' ')}
          >
            <PlusIcon color={brand} size={14} />
            <Text
              maxFontSizeMultiplier={CONTROL_FONT_SCALE}
              className="text-xs font-sans-semibold text-brand"
            >
              {t('training.extraSet')}
            </Text>
          </Pressable>
        ) : null}
      </View>

      <LoadPreviewSheet
        set={preview}
        onClose={() => setPreview(null)}
        unit={unit}
        equipment={facts?.equipment ?? null}
        effortMode={effortMode}
      />

      {/* The load sheet applies straight into the draft of the row that opened
          it, and a changed setup is remembered on the exercise for the next session. */}
      <WeightCalculatorSheet
        visible={calc.open}
        onClose={() => {
          setCalc((c) => ({ ...c, open: false }));
          setCalcSeed(null);
        }}
        unit={unit}
        initialWeight={calcDraft?.weight ?? ''}
        initialLoad={calcSeed ?? calcDraft?.load ?? loadSetting?.load ?? null}
        equipment={facts?.equipment ?? null}
        hands={hands}
        preferMode={preferMode}
        onApply={({ row, save }) => {
          // `side` is dropped on purpose: the sheet may have changed the base,
          // and the row re-splits the total over the base it renders with.
          if (row && calc.key)
            patchDraft(calc.key, { weight: row.weightText, load: row.load, side: undefined });
          if (save) {
            upsertExerciseSetting(userId, planned.exerciseId, { load: save });
            if (needsMachineKind) setLoadHint(true);
          }
        }}
      />
    </View>
  );
};
