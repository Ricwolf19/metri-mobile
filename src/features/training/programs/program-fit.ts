/**
 * Which ready-made plan fits a lifter, from six answers (owner: help them choose before they start
 * one). Pure. Two things decide it, and they are not the same: the LEVEL, how much training is
 * behind them and still there, and whether they can judge reps in reserve, which is what the
 * non-beginner plans are written in. The beginner plans ask for no judging: every set goes to
 * failure. It suggests and gives its reasons; nothing is ever locked by it.
 *
 * It imports nothing: metrifitness.com runs a copy in the browser (metri-web
 * `scripts/sync-programs.ts`), where the presets' whole weeks would come along.
 */
export const FIT_QUESTIONS = {
  /** Where they train: the gym plans need a barbell and machines. */
  place: ['gym', 'home'],
  days: ['3', '4', '5'],
  /** Steady training behind them, all together. */
  trained: ['never', 'months', 'year', 'years'],
  /** How long since the last steady weeks: strength and skill fade over months, not days. */
  pause: ['none', 'weeks', 'months'],
  /** The squat, the bench press and the deadlift, or their variants. */
  lifts: ['new', 'some', 'solid'],
  /** Whether they can tell how many clean reps a set had left. */
  reserve: ['no', 'roughly', 'yes'],
} as const;

/** The presets as this check reads them; `program-fit.test.ts` holds it to `PROGRAM_SEEDS`. */
const PLANS = {
  'metri-foundations': { days: 3, judgesReserve: false },
  'metri-progression': { days: 4, judgesReserve: true },
  'metri-home-3': { days: 3, judgesReserve: false },
  'metri-home-4': { days: 4, judgesReserve: false },
  'metri-home-5': { days: 5, judgesReserve: true },
} as const;

type PlanId = keyof typeof PLANS;

/** What a version of a plan gives more sets to; `balanced` is the plan as it was written. */
const FOCUSES = ['balanced', 'lower', 'upper'] as const;
export type Focus = (typeof FOCUSES)[number];

/**
 * The plans that come in a version per focus (owner's call, 2026-12-28), each version its own
 * program. The level never picks one: the focus is a preference, asked by name with nothing
 * chosen for the lifter, and never a question here, where it would undo the stored answers.
 */
const VERSIONS: Partial<Record<PlanId, Record<Focus, string>>> = {
  'metri-foundations': {
    balanced: 'metri-foundations',
    lower: 'metri-foundations-lower',
    upper: 'metri-foundations-upper',
  },
};

/** The plan a version belongs to, by its balanced id; any other program is its own. */
export const planOf = (programId: string): string =>
  Object.entries(VERSIONS).find(([, versions]) =>
    Object.values(versions).includes(programId),
  )?.[0] ?? programId;

/** Every version of a program's plan, balanced first; none when it comes in one. */
export const focusVersions = (programId: string): { focus: Focus; programId: string }[] => {
  const plan = planOf(programId);
  const versions = isPlan(plan) ? VERSIONS[plan] : undefined;
  return versions ? FOCUSES.map((focus) => ({ focus, programId: versions[focus] })) : [];
};

/**
 * The focus the lifter chose: what they picked, or the version they opened. The balanced one
 * has the plan's own id, so on its own that id is no choice.
 */
export const focusOf = (programId: string, picked: string | undefined): Focus | undefined => {
  const versions = focusVersions(programId);
  return (
    versions.find((v) => v.focus === picked) ??
    versions.find((v) => v.programId === programId && v.focus !== 'balanced')
  )?.focus;
};

const isPlan = (programId: string): programId is PlanId => Object.hasOwn(PLANS, programId);

export type FitQuestion = keyof typeof FIT_QUESTIONS;
export type FitAnswers = { [Q in FitQuestion]: (typeof FIT_QUESTIONS)[Q][number] };
type FitLevel = 'beginner' | 'intermediate' | 'advanced';

export const FIT_ORDER = Object.keys(FIT_QUESTIONS) as FitQuestion[];

/** Why this level, the one reason that decided it. */
type LevelReason = 'never' | 'short' | 'pause' | 'lifts' | 'steady' | 'advanced';
/** Why this plan: how its effort is asked for, or that none is written for them. */
type PlanReason = 'failure' | 'reserve' | 'reserveFirst' | 'noAdvanced';
/** What to work on before, or beside, the first weeks. */
export type FitTip = 'lifts' | 'reserve' | 'pause';

export type ProgramFit = {
  level: FitLevel;
  levelReason: LevelReason;
  programId: PlanId;
  planReason: PlanReason;
  /** The plan's days a week, when it takes more than they have. */
  needsDays: number | null;
  tips: FitTip[];
};

const YEARS: Record<FitAnswers['trained'], number> = { never: 0, months: 1, year: 2, years: 3 };

const levelOf = (a: FitAnswers): Pick<ProgramFit, 'level' | 'levelReason'> => {
  if (a.trained === 'never') return { level: 'beginner', levelReason: 'never' };
  if (a.trained === 'months') return { level: 'beginner', levelReason: 'short' };
  if (a.lifts === 'new') return { level: 'beginner', levelReason: 'lifts' };
  const left = YEARS[a.trained] - (a.pause === 'months' ? 1 : 0);
  if (left <= 1) return { level: 'beginner', levelReason: 'pause' };
  return left === 3 && a.lifts === 'solid' && a.reserve === 'yes'
    ? { level: 'advanced', levelReason: 'advanced' }
    : { level: 'intermediate', levelReason: 'steady' };
};

export const programFit = (a: FitAnswers): ProgramFit => {
  const { level, levelReason } = levelOf(a);
  const judges = level !== 'beginner' && a.reserve !== 'no';
  const programId: PlanId =
    a.place === 'gym'
      ? judges
        ? 'metri-progression'
        : 'metri-foundations'
      : judges && a.days === '5'
        ? 'metri-home-5'
        : a.days === '3'
          ? 'metri-home-3'
          : 'metri-home-4';
  const { days, judgesReserve } = PLANS[programId];
  const tips: FitTip[] = [];
  if (a.pause === 'months' && a.trained !== 'never') tips.push('pause');
  if (a.lifts !== 'solid') tips.push('lifts');
  if (a.reserve !== 'yes') tips.push('reserve');
  return {
    level,
    levelReason,
    programId,
    planReason: judgesReserve
      ? level === 'advanced'
        ? 'noAdvanced'
        : 'reserve'
      : level !== 'beginner' && a.reserve === 'no'
        ? 'reserveFirst'
        : 'failure',
    needsDays: days > Number(a.days) ? days : null,
    tips,
  };
};

/** The answers as stored (`settings.getProgramFit`), each checked: an older build's option, or a
 * question it never asked, is simply not answered. */
export const readFitAnswers = (stored: unknown): Partial<FitAnswers> => {
  if (!stored || typeof stored !== 'object') return {};
  const raw = stored as Record<string, unknown>;
  return Object.fromEntries(
    FIT_ORDER.flatMap((q) =>
      (FIT_QUESTIONS[q] as readonly unknown[]).includes(raw[q]) ? [[q, raw[q]]] : [],
    ),
  );
};

export const isAnswered = (a: Partial<FitAnswers>): a is FitAnswers =>
  FIT_ORDER.every((q) => a[q] != null);

/**
 * What to say before a program starts: nothing for the lifter's own, or for one that fits (any
 * version of the fitting plan does); `ask` while the level was never checked; `other` when their
 * answers point at another plan.
 */
export const fitAdvice = (
  programId: string,
  answers: Partial<FitAnswers>,
): { kind: 'ask' } | { kind: 'other'; fit: ProgramFit } | null => {
  const plan = planOf(programId);
  if (!isPlan(plan)) return null;
  if (!isAnswered(answers)) return { kind: 'ask' };
  const fit = programFit(answers);
  return fit.programId === plan ? null : { kind: 'other', fit };
};
