import { addDays, daysBetween } from '@/features/body/weekly';
import { setsThisWeek } from '@/features/metrics/muscle-week';
import { isUnknownDay, type MarksByDate } from '@/features/nutrition/day-marks';
import { weekReport, weekStartOf, type WeekReport } from '@/features/nutrition/reports';
import { dateFromKey, weekdayOf } from '@/features/training/dates';
import {
  DETRAINED_DAYS,
  headShares,
  muscleBalance,
  type LoadedSet,
  type MuscleIndex,
} from '@/features/training/muscle-load';
import type { MuscleHead } from '@/features/training/muscles';
import { dayStartMs } from '@/lib/date';

import type { InboxMessage } from './types';

/**
 * The inbox's rules: each reads numbers the app already works out (the
 * schedule, the week's sets per muscle, the nutrition reports, the weigh-ins)
 * and writes at most ONE note a week — its id carries the week's Monday — or
 * none. Pure: `inbox.repo.ts` reads the rows, `refresh.ts` runs them. Every
 * threshold is a named constant with the reason it sits where it does.
 */

/**
 * Fewer days than this without a session is rest, whatever the plan: one
 * missed day is not a lapse worth a note.
 */
const NOT_TRAINING_MIN_DAYS = 4;

/**
 * Two weeks, the body map's own line between resting and detrained
 * (`DETRAINED_DAYS`): a muscle the plan trains every week that got no working
 * set in two of them was skipped, not rested.
 */
export const UNDER_TRAINED_DAYS = DETRAINED_DAYS;

/**
 * ±15 %: an energy estimate is itself off by about a tenth, so a week's
 * average past 15 % of the target is the eating, not the formula.
 */
const KCAL_TOLERANCE = 0.15;

/** A day within a tenth of the protein target is on it: a yogurt short is not a miss. */
const PROTEIN_SHORT_SHARE = 0.9;

/**
 * Four logged days of the seven: with fewer, one odd day moves the average and
 * a note would nag on a single day of data. A day not logged is unknown, not
 * zero (the reports' own rule).
 */
const MIN_LOGGED_DAYS = 4;

/**
 * Ten days: a phase is judged on the WEEKLY average of about three weigh-ins
 * (`MIN_WEIGH_INS`), so ten days with none leaves a whole week unjudged.
 */
const WEIGH_IN_GAP_DAYS = 10;

/**
 * A closed month's highlights are news for its first week: later, the page is
 * one tap away on Metrics and the note would be stale.
 */
const HIGHLIGHTS_NOTE_DAYS = 7;

/** A diary entry as the reports read it. */
type FoodEntry = Parameters<typeof weekReport>[0][number];

/** A slot of the week's prescription: its exercise and the sets the week plans it. */
type PlannedSlotSets = { exerciseId: string; sets: number };

/** Everything the rules read, gathered once per refresh (`inboxInputs`). */
export type InboxInputs = {
  /** 'YYYY-MM-DD'. */
  today: string;
  /** The ACTIVE enrollment (a paused one asks nothing). */
  program: {
    /** 'YYYY-MM-DD' it started. */
    startedOn: string;
    /** Expo-numbered planned weekdays; empty with no schedule. */
    weekdays: readonly number[];
    /** The exercises its current phase plans. */
    exerciseIds: readonly string[];
    /**
     * This week's prescription of the current phase (its `currentWeek`): every
     * slot with the sets the week plans it (`setGroups` summed, else the flat
     * scheme), as a session would open it.
     */
    plannedSets: readonly PlannedSlotSets[];
  } | null;
  /** The day the last session was finished; null with none. */
  lastSessionOn: string | null;
  /**
   * The newest day up to today the lifter marked on the calendar themselves —
   * trained, another activity, rest, or skipped with a reason — never an
   * automatic miss (`isAutoMissed`); null with none.
   */
  lastMarkOn: string | null;
  /** Working sets of the last `UNDER_TRAINED_DAYS` days, today's included (it reaches Monday). */
  sets: readonly LoadedSet[];
  index: MuscleIndex;
  /** The running nutrition phase. */
  phase: { startDate: string; targetKcal: number; proteinG: number } | null;
  /** Diary entries of the seven days before today (today is still being eaten). */
  food: readonly FoodEntry[];
  /** The lifter's day marks over those days (`day-marks.ts`): a fast counts, an unknown day
   * does not. Absent reads as none. */
  marks?: MarksByDate;
  /** The day of the last weigh-in; null with none. */
  lastWeighInOn: string | null;
  /**
   * The period that just closed (`closedPeriodOn`) and the sessions finished
   * in it; null outside a month's first week.
   */
  closed?: { key: string; sessions: number } | null;
};

/** The later of two 'YYYY-MM-DD' keys, either missing. */
const later = (a: string | null, b: string): string => (a && a > b ? a : b);

/**
 * The longest stretch the schedule itself plans between two training days, in
 * days, round the week (one day a week: 7). Counted from the plan, so a
 * two-day plan's four rest days are never called a lapse.
 */
export const longestPlannedGap = (weekdays: readonly number[]): number => {
  const days = [...new Set(weekdays)].sort((a, b) => a - b);
  if (!days.length) return 0;
  let longest = days[0] + 7 - days[days.length - 1];
  for (let i = 1; i < days.length; i++) longest = Math.max(longest, days[i] - days[i - 1]);
  return longest;
};

/**
 * No training for longer than the plan ever rests (and never under
 * `NOT_TRAINING_MIN_DAYS`), said on a training day or the day after one, while
 * a program with a schedule runs. Counted from the newest of the last session,
 * the lifter's own last mark on the calendar (a day trained without a log, a
 * rest, a sick day: their word on the day) and the program's start. Never
 * before a first session: the first steps' "Log your first workout" already
 * asks for it.
 */
export const notTraining = (inputs: InboxInputs): InboxMessage | null => {
  const { program, today, lastSessionOn } = inputs;
  if (!program?.weekdays.length || !lastSessionOn) return null;
  const since = later(later(inputs.lastMarkOn, lastSessionOn), program.startedOn);
  const days = daysBetween(since, today);
  if (days < Math.max(NOT_TRAINING_MIN_DAYS, longestPlannedGap(program.weekdays) + 1)) return null;
  const planned = (key: string) => program.weekdays.includes(weekdayOf(dateFromKey(key)));
  const plannedToday = planned(today);
  if (!plannedToday && !planned(addDays(today, -1))) return null;
  return {
    id: `not-training:${weekStartOf(today)}`,
    date: today,
    rule: 'not-training',
    days,
    plannedToday,
  };
};

/**
 * The sets the week's prescription plans each muscle, counted the Metrics bars'
 * way (`headShares`: a primary mover a set, a secondary half), so a plan done
 * as written fills the bars exactly this far.
 */
const plannedHeadSets = (
  planned: readonly PlannedSlotSets[],
  index: MuscleIndex,
): Map<MuscleHead, number> => {
  const totals = new Map<MuscleHead, number>();
  for (const { exerciseId, sets } of planned) {
    for (const [head, share] of headShares(index.get(exerciseId))) {
      totals.set(head, (totals.get(head) ?? 0) + share * sets);
    }
  }
  return totals;
};

/**
 * A muscle past the weekly target this week AND past what the running phase
 * itself plans it this week (`plannedHeadSets`): the Metrics tab's own bars
 * (`setsThisWeek` through `muscleBalance`, `WEEKLY_SET_TARGET`). A plan that
 * asks for more than the target — Foundations' 24 triceps and hamstring sets
 * from its second week — is the plan, done as written, never a note. The
 * fatigue model is left out on purpose — it is a model, never a reading to
 * alarm on.
 */
export const volumeHigh = (inputs: InboxInputs): InboxMessage | null => {
  const { today } = inputs;
  const planned = plannedHeadSets(inputs.program?.plannedSets ?? [], inputs.index);
  const high = muscleBalance(setsThisWeek(inputs.sets, today), inputs.index)
    .filter((b) => b.status === 'high' && b.sets > (planned.get(b.head) ?? 0))
    .sort((a, b) => b.sets - a.sets);
  if (!high.length) return null;
  return {
    id: `volume-high:${weekStartOf(today)}`,
    date: today,
    rule: 'volume-high',
    muscles: high.map((b) => b.head),
    topSets: high[0].sets,
  };
};

/** The heads the exercises train as a PRIMARY mover (a full set's share, `headShares`). */
const primaryHeads = (exerciseIds: readonly string[], index: MuscleIndex): Set<MuscleHead> => {
  const heads = new Set<MuscleHead>();
  for (const id of exerciseIds) {
    for (const [head, share] of headShares(index.get(id))) if (share >= 1) heads.add(head);
  }
  return heads;
};

/**
 * A muscle the program's current phase trains as a primary mover that got no
 * working set in `UNDER_TRAINED_DAYS`, while the lifter did train (no session
 * at all is `notTraining`'s to say) and the program has run that long.
 */
export const volumeNone = (inputs: InboxInputs): InboxMessage | null => {
  const { program, today } = inputs;
  if (!program || daysBetween(program.startedOn, today) < UNDER_TRAINED_DAYS) return null;
  const from = dayStartMs(addDays(today, -UNDER_TRAINED_DAYS));
  const recent = inputs.sets.filter((s) => s.at >= from);
  if (!recent.length) return null;
  const planned = primaryHeads(program.exerciseIds, inputs.index);
  const missed = muscleBalance(recent, inputs.index, UNDER_TRAINED_DAYS / 7)
    .filter((b) => b.status === 'untrained' && planned.has(b.head))
    .map((b) => b.head);
  if (!missed.length) return null;
  return {
    id: `volume-none:${weekStartOf(today)}`,
    date: today,
    rule: 'volume-none',
    muscles: missed,
    days: UNDER_TRAINED_DAYS,
  };
};

/**
 * The seven days before today as the Nutrition reports read them (logged days
 * only — a fast at 0, a day marked unknown left out — none before the phase
 * began), with how many of the phase's days were unknown, or null without a
 * phase or with fewer than `MIN_LOGGED_DAYS` logged.
 */
const loggedWeek = (inputs: InboxInputs): (WeekReport & { unknownDays: number }) | null => {
  const { phase, today } = inputs;
  if (!phase) return null;
  const inPhase = (date: string) => date >= phase.startDate;
  const marks = new Map([...(inputs.marks ?? [])].filter(([date]) => inPhase(date)));
  const report = weekReport(
    inputs.food.filter((e) => inPhase(e.date)),
    addDays(today, -7),
    today,
    marks,
  );
  if (report.daysLogged < MIN_LOGGED_DAYS) return null;
  const unknownDays = report.days.filter((d) => inPhase(d.date) && isUnknownDay(d.state)).length;
  return { ...report, unknownDays };
};

/** The logged days' average energy more than `KCAL_TOLERANCE` off the phase's target. */
export const kcalOff = (inputs: InboxInputs): InboxMessage | null => {
  const report = loggedWeek(inputs);
  const target = inputs.phase?.targetKcal ?? 0;
  if (!report?.average || target <= 0) return null;
  const averageKcal = report.average.kcal;
  if (Math.abs(averageKcal / target - 1) <= KCAL_TOLERANCE) return null;
  return {
    id: `kcal-off:${weekStartOf(inputs.today)}`,
    date: inputs.today,
    rule: 'kcal-off',
    averageKcal,
    targetKcal: Math.round(target),
    days: report.daysLogged,
    unknownDays: report.unknownDays,
  };
};

/** Protein under `PROTEIN_SHORT_SHARE` of the target on most (over half) of the logged days. */
export const proteinLow = (inputs: InboxInputs): InboxMessage | null => {
  const report = loggedWeek(inputs);
  const target = inputs.phase?.proteinG ?? 0;
  if (!report || target <= 0) return null;
  const logged = report.days.filter((d) => d.logged);
  const shortDays = logged.filter((d) => d.totals.proteinG < target * PROTEIN_SHORT_SHARE).length;
  if (shortDays * 2 <= logged.length) return null;
  return {
    id: `protein-low:${weekStartOf(inputs.today)}`,
    date: inputs.today,
    rule: 'protein-low',
    shortDays,
    days: logged.length,
    targetG: Math.round(target),
    unknownDays: report.unknownDays,
  };
};

/** No weigh-in for `WEIGH_IN_GAP_DAYS` while a phase runs (counted from its start at most). */
export const weighIn = (inputs: InboxInputs): InboxMessage | null => {
  const { phase, today } = inputs;
  if (!phase) return null;
  const days = daysBetween(later(inputs.lastWeighInOn, phase.startDate), today);
  if (days < WEIGH_IN_GAP_DAYS) return null;
  return { id: `weigh-in:${weekStartOf(today)}`, date: today, rule: 'weigh-in', days };
};

/**
 * The period whose highlights a day's note offers: in a month's first
 * `HIGHLIGHTS_NOTE_DAYS`, the month before — in January, the whole year
 * before, which holds that December. Null on any later day.
 */
export const closedPeriodOn = (today: string): string | null => {
  const [y, m, d] = today.split('-').map(Number);
  if (d > HIGHLIGHTS_NOTE_DAYS) return null;
  return m === 1 ? String(y - 1) : `${y}-${String(m - 1).padStart(2, '0')}`;
};

/** A closed period with a finished session in it: its highlights are ready, once per period
 * (owner's call). */
export const highlightsNote = ({ today, closed }: InboxInputs): InboxMessage | null =>
  closed && closed.sessions > 0 && closed.key === closedPeriodOn(today)
    ? { id: `highlights:${closed.key}`, date: today, rule: 'highlights', period: closed.key }
    : null;

/** The roadmap on metrifitness.com, once: where to start and what to do next. */
const roadmap = ({ today }: InboxInputs): InboxMessage => ({
  id: 'roadmap',
  date: today,
  rule: 'roadmap',
});

/** The knowledge check on metrifitness.com, once the lifter has a session behind them. */
const quiz = ({ today, lastSessionOn }: InboxInputs): InboxMessage | null =>
  lastSessionOn ? { id: 'quiz', date: today, rule: 'quiz' } : null;

const RULE_FNS = [
  notTraining,
  weighIn,
  volumeHigh,
  volumeNone,
  kcalOff,
  proteinLow,
  highlightsNote,
  roadmap,
  quiz,
];

/** Every note the inputs call for today. */
export const inboxMessages = (inputs: InboxInputs): InboxMessage[] =>
  RULE_FNS.map((rule) => rule(inputs)).filter((m): m is InboxMessage => m != null);
