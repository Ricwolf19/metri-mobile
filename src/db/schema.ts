import { sql } from 'drizzle-orm';
import { index, integer, real, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

/**
 * Drizzle schema (SQLite — the on-device source of truth).
 *
 * TIMESTAMPS: every date is stored as an INTEGER epoch-ms (`{ mode: 'timestamp_ms' }`)
 * and surfaced to the app as a JS `Date`. Use `tsMs` for the column and `NOW_MS`
 * for a "set to now" SQL default; in repos, write a plain `new Date()`.
 */
const tsMs = (name: string) => integer(name, { mode: 'timestamp_ms' });
/** SQL expression for the current time in epoch-ms (second precision). */
export const NOW_MS = sql`(unixepoch() * 1000)`;

export const appMeta = sqliteTable('app_meta', {
  key: text('key').primaryKey(),
  value: text('value'),
  updatedAt: tsMs('updated_at').notNull().default(NOW_MS),
});

export type AppMeta = typeof appMeta.$inferSelect;

export type UserRole = 'admin' | 'user';
export type Sex = 'male' | 'female';
/** Activity level keys — multipliers live in `@/features/bmr/calc`. */
export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'active' | 'very_active';

/** Whether this row mirrors a Better Auth account or lives only on-device. */
export type AuthKind = 'local' | 'remote';

export const users = sqliteTable('users', {
  id: text('id').primaryKey(),
  // NULL for local-only users; the anchor key when a remote account exists.
  email: text('email').unique(),
  // 'local' rows never sync or revalidate; a later sign-in adopts the row in place (AGENTS.md).
  authKind: text('auth_kind').$type<AuthKind>().notNull().default('remote'),

  // No credential material lives here. Authentication is Better Auth against the
  // metrifitness.com backend; this row is only the local mirror of that account.
  role: text('role').$type<UserRole>().notNull().default('user'),
  // Entitlement plan, mirrored from the remote Better Auth session (the server
  // is authoritative). Cached locally so the badge/gate resolve offline.
  plan: text('plan').notNull().default('free'),

  displayName: text('display_name'),
  avatarUri: text('avatar_uri'),
  avatarColor: text('avatar_color'),
  // Preset SVG avatar key (see components/ui/avatars) — used when no photo is set.
  avatarId: text('avatar_id'),

  // Latest snapshot only — BMR/TDEE read it. The history lives in `body_metrics`.
  sex: text('sex').$type<Sex>(),
  age: integer('age'),
  heightCm: real('height_cm'),
  weightKg: real('weight_kg'),
  activityLevel: text('activity_level').$type<ActivityLevel>(),
  bodyFatPct: real('body_fat_pct'),

  // Saved calculation result (latest), so it can be consulted from the profile.
  bmr: real('bmr'),
  tdee: real('tdee'),
  bmrFormula: text('bmr_formula'),
  bmrComputedAt: tsMs('bmr_computed_at'),

  // Set when the user completes the first-launch onboarding flow.
  onboardedAt: tsMs('onboarded_at'),

  createdAt: tsMs('created_at').notNull().default(NOW_MS),
  updatedAt: tsMs('updated_at').notNull().default(NOW_MS),
});

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
/** Alias kept so call sites read intentionally; the row carries no secrets. */
export type PublicUser = User;

export type ReminderFrequency = 'daily' | 'weekly';

/**
 * Local reminders (weigh-ins, measurements, water…). A weekly one maps to ONE OS
 * notification per selected day, so `notificationIds` keeps the whole set or a
 * toggle/edit leaves orphaned notifications behind. `weekdays` (1=Sun…7=Sat)
 * applies only to `weekly`; `hour` is always 24h (12/24h is display-only).
 */
export const reminders = sqliteTable('reminders', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull(),
  title: text('title').notNull(),
  body: text('body'),
  frequency: text('frequency').$type<ReminderFrequency>().notNull().default('daily'),
  hour: integer('hour').notNull().default(8),
  minute: integer('minute').notNull().default(0),
  weekdays: text('weekdays', { mode: 'json' }).$type<number[]>(),
  enabled: integer('enabled', { mode: 'boolean' }).notNull().default(true),
  notificationIds: text('notification_ids', { mode: 'json' }).$type<string[]>(),
  createdAt: tsMs('created_at').notNull().default(NOW_MS),
  updatedAt: tsMs('updated_at').notNull().default(NOW_MS),
});

export type Reminder = typeof reminders.$inferSelect;
export type NewReminder = typeof reminders.$inferInsert;

/**
 * Progress media is LOCAL-ONLY (never synced, never in a backup's files): the
 * rows hold metadata and the path of a file in the app's private
 * `documents/progress/` folder — SQLite never stores the image or clip itself.
 * Paths are resolved by file NAME at read (`mediaUri`, `features/photos/media-path.ts`),
 * so a container that moved (an iOS reinstall) still finds them.
 */

/** The five poses of a check-in, in capture order. Stored: add, never rename. */
export type ProgressPose = 'front' | 'back' | 'left' | 'right' | 'flex';
export type ProgressMediaKind = 'photo' | 'video';
/**
 * How a photo sits in its 3:4 frame when compared: `scale` 1 is the photo
 * covering the frame, `x`/`y` move its centre as a fraction of the frame's
 * width/height. Lining two photos up once is remembered on each.
 */
export type MediaAlign = { scale: number; x: number; y: number };

/** One sitting: the poses (and clips) taken together on a day. */
export const progressCheckins = sqliteTable(
  'progress_checkins',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    /** Local 'YYYY-MM-DD'. Not unique: a morning and an evening check-in may share a day. */
    date: text('date').notNull(),
    note: text('note'),
    createdAt: tsMs('created_at').notNull().default(NOW_MS),
    updatedAt: tsMs('updated_at').notNull().default(NOW_MS),
  },
  (t) => [index('idx_progress_checkins_user_date').on(t.userId, t.date)],
);

export type ProgressCheckin = typeof progressCheckins.$inferSelect;

/** A photo or a clip. The table keeps its first name: `progressPhotos` is an export key. */
export const progressPhotos = sqliteTable(
  'progress_photos',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    uri: text('uri').notNull(),
    thumbUri: text('thumb_uri').notNull(),
    takenAt: tsMs('taken_at').notNull(),
    /** The profile weight at capture on rows from before check-ins; new rows leave it NULL
     * (a check-in reads the body log's weekly average instead). */
    weightKg: real('weight_kg'),
    note: text('note'),
    /** NULL only on rows from before check-ins, until `adoptLegacyPhotos` files them. */
    checkinId: text('checkin_id'),
    kind: text('kind').$type<ProgressMediaKind>().notNull().default('photo'),
    /** NULL = not said (an older photo, a clip). A check-in holds at most one photo per pose. */
    pose: text('pose').$type<ProgressPose>(),
    width: integer('width'),
    height: integer('height'),
    /** Clips only. */
    durationMs: integer('duration_ms'),
    /**
     * What the item takes on this phone, in bytes: its file and its thumbnail together. NULL until
     * measured — rows from before it was kept are measured on the next visit
     * (`backfillMediaSizes`). The storage readouts sum it, and a future cloud uploader would
     * count against a quota with it (`src/features/photos/AGENTS.md`, "Cloud media").
     */
    byteSize: integer('byte_size'),
    align: text('align', { mode: 'json' }).$type<MediaAlign>(),
    createdAt: tsMs('created_at').notNull().default(NOW_MS),
  },
  (t) => [index('idx_progress_photos_checkin').on(t.checkinId)],
);

export type ProgressPhoto = typeof progressPhotos.$inferSelect;

/* ────────────────────────────────────────────────────────────────────────────
 * Training system (v1.2) — programmable routines, progressive overload, logging.
 *
 * Two layers share most tables:
 *   • TEMPLATES — seeded (or user-authored) blueprints. `user_program_id` IS NULL.
 *   • ENROLLED COPIES — on enrolment we **deep-copy** a template's rows into
 *     user-owned rows tagged with the new `user_programs.id` (`user_program_id`).
 *     The workout engine then reads only the user's copy, so editing a program
 *     never mutates the shared template.
 *
 * Weeks are stored **routine-relative (1–4)**; the absolute program week is
 * derived from the routine's `order_index` + position. Suggested weights are
 * derived from `set_logs` history (no MMKV cache). All FKs are intentionally
 * loose text refs (matching the rest of the schema; expo-sqlite runs with
 * foreign_keys OFF) — referential cleanup is handled in repo code.
 * ──────────────────────────────────────────────────────────────────────────── */

export type ExerciseCategory =
  'chest' | 'back' | 'legs' | 'shoulders' | 'arms' | 'core' | 'full_body' | 'cardio';
/** `band`: loop or tube bands — the number is the band's rating, never a load picture. */
export type Equipment =
  'barbell' | 'dumbbell' | 'machine' | 'cable' | 'bodyweight' | 'kettlebell' | 'band' | 'other';

/** Global exercise library. Seeded staples have `userId` NULL; user-made ones set it. */
export const exercises = sqliteTable(
  'exercises',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    category: text('category').$type<ExerciseCategory>().notNull(),
    primaryMuscles: text('primary_muscles', { mode: 'json' }).$type<string[]>(),
    secondaryMuscles: text('secondary_muscles', { mode: 'json' }).$type<string[]>(),
    equipment: text('equipment').$type<Equipment>(),
    /** One side at a time (a split squat, a single-arm row): the logged weight is per side. */
    unilateral: integer('unilateral', { mode: 'boolean' }).notNull().default(false),
    imageUrl: text('image_url'),
    instructions: text('instructions'),
    isCustom: integer('is_custom', { mode: 'boolean' }).notNull().default(false),
    userId: text('user_id'),
    createdAt: tsMs('created_at').notNull().default(NOW_MS),
    updatedAt: tsMs('updated_at'),
  },
  (t) => [index('idx_exercises_category').on(t.category), index('idx_exercises_name').on(t.name)],
);

export type Exercise = typeof exercises.$inferSelect;
export type NewExercise = typeof exercises.$inferInsert;

export const programs = sqliteTable(
  'programs',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    description: text('description'),
    durationWeeks: integer('duration_weeks'),
    // Retired (unused by the app); kept because `programs` is synced and the wire format is add-only.
    difficulty: text('difficulty'),
    goal: text('goal'),
    isCustom: integer('is_custom', { mode: 'boolean' }).notNull().default(false),
    /** Author of a custom program; NULL for seeded templates. */
    userId: text('user_id'),
    /** Set on an enrolled deep-copy; NULL = template. */
    userProgramId: text('user_program_id'),
    createdAt: tsMs('created_at').notNull().default(NOW_MS),
    updatedAt: tsMs('updated_at').notNull().default(NOW_MS),
  },
  (t) => [index('idx_programs_user_program').on(t.userProgramId)],
);

export type Program = typeof programs.$inferSelect;
export type NewProgram = typeof programs.$inferInsert;

/** A multi-week block within a program (e.g. "Rutina 1 — Base", 4 weeks). */
export const routines = sqliteTable(
  'routines',
  {
    id: text('id').primaryKey(),
    programId: text('program_id').notNull(),
    name: text('name').notNull(),
    orderIndex: integer('order_index').notNull().default(0),
    durationWeeks: integer('duration_weeks').notNull().default(4),
    /** The routine-relative week to test maxes in (1..durationWeeks), or none. Synced column: add, never rename. */
    rmTestWeek: integer('rm_test_week'),
    userProgramId: text('user_program_id'),
    createdAt: tsMs('created_at').notNull().default(NOW_MS),
    // Nullable so the migration is a plain ADD COLUMN; sync reads COALESCE(updatedAt, createdAt).
    updatedAt: tsMs('updated_at'),
  },
  (t) => [index('idx_routines_program').on(t.programId)],
);

export type Routine = typeof routines.$inferSelect;
export type NewRoutine = typeof routines.$inferInsert;

/** A training day within a routine (e.g. "Push", "Pull", "Legs"). */
export const workoutDays = sqliteTable(
  'workout_days',
  {
    id: text('id').primaryKey(),
    routineId: text('routine_id').notNull(),
    name: text('name').notNull(),
    focusMuscles: text('focus_muscles', { mode: 'json' }).$type<string[]>(),
    orderIndex: integer('order_index').notNull().default(0),
    // Enrolled copy only (src/features/training/AGENTS.md, Program schedule); weekday is
    // expo-numbered — @see AGENTS.md#conventions (Weekdays).
    // startMinute: minutes after local midnight (0–1439), one integer that sorts naturally.
    weekday: integer('weekday'),
    startMinute: integer('start_minute'),
    userProgramId: text('user_program_id'),
    createdAt: tsMs('created_at').notNull().default(NOW_MS),
    updatedAt: tsMs('updated_at'),
  },
  (t) => [index('idx_workout_days_routine').on(t.routineId)],
);

export type WorkoutDay = typeof workoutDays.$inferSelect;
export type NewWorkoutDay = typeof workoutDays.$inferInsert;

/** An exercise slot within a workout day (ordered position + default rest). */
export const workoutDayExercises = sqliteTable(
  'workout_day_exercises',
  {
    id: text('id').primaryKey(),
    workoutDayId: text('workout_day_id').notNull(),
    exerciseId: text('exercise_id').notNull(),
    orderIndex: integer('order_index').notNull().default(0),
    defaultRestSeconds: integer('default_rest_seconds').default(120),
    notes: text('notes'),
    // Short, char-limited helper tags shown as chips (technique cues, grip,
    // warmup, "don't go to failure", etc.). Separate from free-form `notes`.
    badges: text('badges', { mode: 'json' }).$type<string[]>(),
    // Interchangeable exercises ("deadlift or sumo") the session can swap to.
    alternativeExerciseIds: text('alternative_exercise_ids', { mode: 'json' }).$type<string[]>(),
    // A swap that outlives one session but not the cycle: the next
    // `sessionsLeft` sessions open on `exerciseId`, then the slot's own
    // exercise returns. A cycle-long swap rewrites `exerciseId` instead.
    swap: text('swap', { mode: 'json' }).$type<SlotSwap>(),
    userProgramId: text('user_program_id'),
    updatedAt: tsMs('updated_at').notNull().default(NOW_MS),
  },
  (t) => [index('idx_workout_day_exercises_day').on(t.workoutDayId)],
);

/** Why a lifter swapped an exercise mid-session; wire format, append only. */
export const SWAP_REASONS = ['busy', 'discomfort', 'preference'] as const;
export type SwapReason = (typeof SWAP_REASONS)[number];

export type SlotSwap = { exerciseId: string; sessionsLeft: number; reason: SwapReason };

export type WorkoutDayExercise = typeof workoutDayExercises.$inferSelect;
export type NewWorkoutDayExercise = typeof workoutDayExercises.$inferInsert;

/** How intensity for a week is expressed. `percentage` fills the %1RM gap. */
export type IntensityType = 'rir' | 'rpe' | 'percentage';

/** One block of sets sharing a scheme — a week can prescribe several (e.g. the
 * classic "1×6 RIR 0 top set + 3×6 RIR 3-4 back-off"). `rpe` and `percent1Rm`
 * reach a session's snapshot from a flat RPE / %1RM week (`expandPrescription`);
 * additive JSON — an older build ignores them, and `week_configs.set_groups`
 * never carries them. */
export type SetGroup = {
  sets: number;
  reps: number;
  repsMax?: number;
  rirMin?: number;
  rirMax?: number;
  toFailure?: boolean;
  rpe?: number;
  percent1Rm?: number;
};

/**
 * Per-week prescription for a slot — the heart of progressive overload.
 * `weekNumber` is routine-relative (1–4). `intensityValue` carries the RPE or
 * %1RM target when `intensityType` isn't `rir`; RIR ranges use `rirMin/rirMax`.
 */
export const weekConfigs = sqliteTable(
  'week_configs',
  {
    id: text('id').primaryKey(),
    workoutDayExerciseId: text('workout_day_exercise_id').notNull(),
    weekNumber: integer('week_number').notNull(),
    sets: integer('sets').notNull(),
    reps: integer('reps').notNull(), // target / lower bound of the rep range
    repsMax: integer('reps_max'), // upper bound; null ⇒ single value (e.g. "6-8")
    rirMin: integer('rir_min'),
    rirMax: integer('rir_max'),
    toFailure: integer('to_failure', { mode: 'boolean' }).notNull().default(false),
    restSeconds: integer('rest_seconds'),
    intensityType: text('intensity_type').$type<IntensityType>().notNull().default('rir'),
    intensityValue: real('intensity_value'),
    // Multi-group prescription (top set + back-off). NULL ⇒ the flat scheme above.
    setGroups: text('set_groups', { mode: 'json' }).$type<SetGroup[]>(),
    userProgramId: text('user_program_id'),
    updatedAt: tsMs('updated_at').notNull().default(NOW_MS),
  },
  (t) => [index('idx_week_configs_slot').on(t.workoutDayExerciseId)],
);

export type WeekConfig = typeof weekConfigs.$inferSelect;
export type NewWeekConfig = typeof weekConfigs.$inferInsert;

export type UserProgramStatus = 'active' | 'paused' | 'completed' | 'abandoned';

/**
 * How a session asks for each set's effort: `rir` (reps in reserve, failure
 * to 5+), `simple` (four plain-language bands stored on the same `rir` /
 * `is_failure` columns) or `free` (never required). Wire format: add values,
 * never rename.
 */
export type EffortMode = 'rir' | 'simple' | 'free';

/** A user's enrolment in a program. Owns the deep-copied template rows. */
export const userPrograms = sqliteTable(
  'user_programs',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    /** The template this copy was enrolled from. */
    programId: text('program_id').notNull(),
    status: text('status').$type<UserProgramStatus>().notNull().default('active'),
    startedAt: tsMs('started_at'),
    completedAt: tsMs('completed_at'),
    /** Position is stored routine-relative; the absolute program week is derived. */
    currentRoutineId: text('current_routine_id'),
    currentWeek: integer('current_week').notNull().default(1),
    // The user's chosen training days (1=Sun…7=Sat) — drives "today's session"
    // and the calendar's automatic adherence marks.
    trainingWeekdays: text('training_weekdays', { mode: 'json' }).$type<number[]>(),
    /** The lifter's effort logging for this enrollment; NULL = the program's default
     * (`effortModeFor`). Synced column: add, never rename. */
    effortMode: text('effort_mode').$type<EffortMode>(),
    createdAt: tsMs('created_at').notNull().default(NOW_MS),
    updatedAt: tsMs('updated_at').notNull().default(NOW_MS),
  },
  (t) => [index('idx_user_programs_user').on(t.userId)],
);

export type UserProgram = typeof userPrograms.$inferSelect;
export type NewUserProgram = typeof userPrograms.$inferInsert;

/**
 * `skipped` is a planned split the lifter resolved WITHOUT training it: no
 * sets, excluded from every stat and history list by status, counted only by
 * the week cursor (`isWeekComplete`) so the plan moves on. Deleting the row is
 * the undo, like any session. Wire format: add values, never rename.
 */
export type WorkoutStatus = 'in_progress' | 'completed' | 'abandoned' | 'skipped';

/** The prescription materialized when a session starts — the session renders
 * from this, immune to program edits, and history stays faithful. */
export type PlannedSlot = {
  slotId: string;
  exerciseId: string;
  name: string;
  setGroups: SetGroup[];
  restSeconds: number | null;
  badges: string[];
  alternativeExerciseIds: string[];
  /** Free-form slot note ("reordered because…"); absent on pre-upgrade snapshots. */
  notes?: string | null;
  /** The planned exercise, kept once a slot is swapped to a variant so it can swap back. */
  originalExerciseId?: string;
  /** Why it was swapped, when the lifter said. */
  swapReason?: SwapReason;
  /** The whole exercise was skipped this session: its sets count as missed. */
  skipped?: { at: number };
  /** Planned-row ordinals (0-based) the lifter skipped; they count as missed. */
  skippedSets?: number[];
  /** Added mid-session, not part of the plan (a short day, a gym without the kit). */
  added?: { at: number };
  /**
   * The lifter held "Do it anyway" on the injury warning for this exercise
   * (`exerciseId`): the session no longer asks before its sets. Additive JSON.
   */
  lockOverride?: { at: number; exerciseId: string };
};

/**
 * A training session. The single `in_progress` row per user IS the active
 * session — there is no global store; the UI reads it from the DB. `weekNumber`
 * is the routine-relative week trained.
 */
export const workoutLogs = sqliteTable(
  'workout_logs',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    userProgramId: text('user_program_id').notNull(),
    workoutDayId: text('workout_day_id').notNull(),
    status: text('status').$type<WorkoutStatus>().notNull().default('in_progress'),
    weekNumber: integer('week_number').notNull(),
    startedAt: tsMs('started_at').notNull().default(NOW_MS),
    completedAt: tsMs('completed_at'),
    durationSeconds: integer('duration_seconds'),
    notes: text('notes'),
    rating: integer('rating'),
    /** Whether the lifter warmed up before this session (null = not asked). Synced column: add, never rename. */
    warmupDone: integer('warmup_done', { mode: 'boolean' }),
    plannedSnapshot: text('planned_snapshot', { mode: 'json' }).$type<PlannedSlot[]>(),
    createdAt: tsMs('created_at').notNull().default(NOW_MS),
    updatedAt: tsMs('updated_at'),
  },
  (t) => [
    index('idx_workout_logs_user').on(t.userId),
    index('idx_workout_logs_program').on(t.userProgramId),
    index('idx_workout_logs_status').on(t.status),
  ],
);

export type WorkoutLog = typeof workoutLogs.$inferSelect;
export type NewWorkoutLog = typeof workoutLogs.$inferInsert;

/**
 * How a logged load was built. `weight_kg` stays "the number the lifter
 * names" — the bar + plates total, the stack, or ONE dumbbell — and this is
 * what turns it into a system total at render (`features/training/load.ts`).
 * Stored on the set (history) and on `exercise_settings` (the last-used
 * config that seeds the next session). Wire format: add fields, never rename.
 */
export type LoadDetail =
  /** `platesKg` is ONE side, largest first; `barKg` 0 is a plate-loaded machine.
   * `sides` 1 is a single post that takes every plate (the total is base + plates once); absent = 2. */
  | { kind: 'barbell'; barKg: number; platesKg: number[]; sides?: 1 | 2 }
  /** A stack or pin machine: `baseKg + steps × incrementKg`, except that from
   * each `jumps` load on the plates weigh that jump's `incrementKg` (pin `steps`
   * of the ladder, `features/training/ladder.ts`). `jumps` is additive: an older
   * build reads a jumped stack as one increment throughout. */
  | {
      kind: 'machine';
      baseKg: number;
      incrementKg: number;
      steps: number;
      jumps?: { fromKg: number; incrementKg: number }[];
    }
  /** `perHandKg` is ONE dumbbell (= `weight_kg`). `hands` is stamped whenever
   * the set is written (logged or corrected) from the exercise (`exerciseHands`),
   * never asked — so a set's total never depends on a flag read later. */
  | { kind: 'dumbbell'; perHandKg: number; hands: 1 | 2 };

/** A single logged set — the core training datum. Weight stored in kg. */
export const setLogs = sqliteTable(
  'set_logs',
  {
    id: text('id').primaryKey(),
    workoutLogId: text('workout_log_id').notNull(),
    exerciseId: text('exercise_id').notNull(),
    setNumber: integer('set_number').notNull(),
    weightKg: real('weight_kg').notNull(),
    reps: integer('reps').notNull(),
    rpe: integer('rpe'),
    rir: integer('rir'),
    isWarmup: integer('is_warmup', { mode: 'boolean' }).notNull().default(false),
    isFailure: integer('is_failure', { mode: 'boolean' }).notNull().default(false),
    notes: text('notes'),
    restBeforeSeconds: integer('rest_before_seconds'),
    /** How the load was built; null for a plain typed number (and all pre-upgrade rows). */
    load: text('load', { mode: 'json' }).$type<LoadDetail>(),
    createdAt: tsMs('created_at').notNull().default(NOW_MS),
    updatedAt: tsMs('updated_at'),
  },
  (t) => [
    index('idx_set_logs_workout').on(t.workoutLogId),
    index('idx_set_logs_exercise').on(t.exerciseId),
  ],
);

export type SetLog = typeof setLogs.$inferSelect;
export type NewSetLog = typeof setLogs.$inferInsert;

/**
 * Trained as planned · deliberate rest · missed a planned session · some other
 * activity (a run, a match, a session off-plan: neutral for the streak like
 * rest, its own colour on the calendar). Wire format: add values, never rename.
 */
export type TrainingDayStatus = 'trained' | 'rest' | 'skipped' | 'active';
/** Why a planned session was missed — powers the "why not" legend. Append only. */
export const SKIP_REASONS = [
  'sick',
  'busy',
  'travel',
  'injury',
  'fatigue',
  'deload',
  'other',
  /** Trained the split on another day instead. */
  'moved',
] as const;
export type SkipReason = (typeof SKIP_REASONS)[number];

/**
 * One row per user per calendar day recording whether they trained — the
 * substrate for the heatmap and streaks. `date` is the **device-local** day as
 * 'YYYY-MM-DD' (not an instant) so a day never drifts across the UTC boundary
 * and month-range queries are plain string comparisons.
 */
export const trainingDays = sqliteTable(
  'training_days',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    date: text('date').notNull(),
    status: text('status').$type<TrainingDayStatus>().notNull(),
    /** Only meaningful when status = 'skipped'. */
    skipReason: text('skip_reason').$type<SkipReason>(),
    note: text('note'),
    /** The session that satisfied this day, when trained. */
    workoutLogId: text('workout_log_id'),
    /** The split that was scheduled/trained. */
    workoutDayId: text('workout_day_id'),
    createdAt: tsMs('created_at').notNull().default(NOW_MS),
    updatedAt: tsMs('updated_at').notNull().default(NOW_MS),
  },
  (t) => [
    index('idx_training_days_user').on(t.userId),
    uniqueIndex('idx_training_days_user_date').on(t.userId, t.date),
  ],
);

export type TrainingDay = typeof trainingDays.$inferSelect;
export type NewTrainingDay = typeof trainingDays.$inferInsert;

/**
 * Whole-body readings over time — the history `users` deliberately does not keep
 * (that row holds only the latest snapshot, which BMR/TDEE read). Tape girths
 * are NOT columns here: they live long-format in `body_measurements`, so a new
 * site never needs a migration.
 *
 * `date` is the **device-local** day as 'YYYY-MM-DD', matching `training_days`,
 * and is unique per user: one row per day, re-weighing updates it.
 */
export const bodyMetrics = sqliteTable(
  'body_metrics',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    date: text('date').notNull(),
    weightKg: real('weight_kg'),
    bodyFatPct: real('body_fat_pct'),
    note: text('note'),
    createdAt: tsMs('created_at').notNull().default(NOW_MS),
    updatedAt: tsMs('updated_at').notNull().default(NOW_MS),
  },
  (t) => [
    index('idx_body_metrics_user').on(t.userId),
    uniqueIndex('idx_body_metrics_user_date').on(t.userId, t.date),
  ],
);

export type BodyMetric = typeof bodyMetrics.$inferSelect;
export type NewBodyMetric = typeof bodyMetrics.$inferInsert;

/**
 * Tape measurements, one row per (day, site). Long format on purpose: the set
 * of sites is a catalogue in code (`features/body/sites.ts`), so adding one is
 * a catalogue entry, never a migration. `site` is therefore plain text — a row
 * written by a newer build with a site this build does not know is kept and
 * simply not rendered.
 *
 * Always centimetres; inches are a display concern.
 */
export const bodyMeasurements = sqliteTable(
  'body_measurements',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    date: text('date').notNull(),
    site: text('site').notNull(),
    valueCm: real('value_cm').notNull(),
    createdAt: tsMs('created_at').notNull().default(NOW_MS),
    updatedAt: tsMs('updated_at').notNull().default(NOW_MS),
  },
  (t) => [
    index('idx_body_measurements_user').on(t.userId),
    uniqueIndex('idx_body_measurements_user_date_site').on(t.userId, t.date, t.site),
  ],
);

export type BodyMeasurement = typeof bodyMeasurements.$inferSelect;

export type BodyPhase = 'cut' | 'maintain' | 'recomp' | 'bulk';
export type TrainingLevel = 'beginner' | 'intermediate' | 'advanced';

/** A calorie re-adjustment made mid-phase. It moves carbs only, and it never
 * resets the phase's start point — the weight calendar keeps its origin. */
export type GoalAdjustment = { date: string; kcalDelta: number };

/**
 * A nutrition phase: what the lifter is doing (cut/bulk/…), how fast, from what
 * starting point, and the targets that follow. Phases are HISTORY — a row per
 * phase, never an overwritten setting — because the weekly target-weight
 * calendar is derived from `startDate` + `startWeightKg` + `rateKgPerWeek`.
 *
 * The ACTIVE phase is the newest row with `endedAt IS NULL`. There is
 * deliberately no unique index enforcing one: two offline devices can each
 * start a phase, and a partial unique index cannot be reconciled by sync.
 * `startGoal` ends the previous phase in the same transaction instead.
 *
 * `rateKgPerWeek` is SIGNED (negative = losing); the UI shows its magnitude.
 * The `*AtStart` columns freeze the inputs the targets were computed from, so
 * a later profile edit never silently rewrites a running phase.
 */
export const bodyGoals = sqliteTable(
  'body_goals',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    phase: text('phase').$type<BodyPhase>().notNull(),
    startDate: text('start_date').notNull(),
    startWeightKg: real('start_weight_kg').notNull(),
    rateKgPerWeek: real('rate_kg_per_week').notNull(),
    durationWeeks: integer('duration_weeks').notNull(),
    /** Expo-numbered (1=Sun…7=Sat), like every weekday column. */
    checkinWeekday: integer('checkin_weekday').notNull(),
    trainingLevel: text('training_level').$type<TrainingLevel>(),
    bodyFatPctAtStart: real('body_fat_pct_at_start'),
    tdeeAtStart: real('tdee_at_start'),
    targetKcal: real('target_kcal').notNull(),
    proteinG: real('protein_g').notNull(),
    fatG: real('fat_g').notNull(),
    carbsG: real('carbs_g').notNull(),
    adjustments: text('adjustments', { mode: 'json' }).$type<GoalAdjustment[]>(),
    endedAt: tsMs('ended_at'),
    createdAt: tsMs('created_at').notNull().default(NOW_MS),
    updatedAt: tsMs('updated_at').notNull().default(NOW_MS),
  },
  (t) => [index('idx_body_goals_user').on(t.userId)],
);

export type BodyGoal = typeof bodyGoals.$inferSelect;

/**
 * Foods the user defined themselves. The shipped catalogue is NOT in the
 * database — it is generated modules (`features/nutrition/foods.data.ts` and
 * `fndds.data.ts`, read through `catalog.ts`) — so this table only ever holds
 * user-owned rows. Values are per 100 g.
 */
export const customFoods = sqliteTable(
  'custom_foods',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    name: text('name').notNull(),
    kcal: real('kcal').notNull(),
    proteinG: real('protein_g').notNull().default(0),
    carbsG: real('carbs_g').notNull().default(0),
    fatG: real('fat_g').notNull().default(0),
    fiberG: real('fiber_g').notNull().default(0),
    /** A typical amount in grams, prefilled when logging. */
    servingG: real('serving_g').notNull().default(100),
    createdAt: tsMs('created_at').notNull().default(NOW_MS),
    updatedAt: tsMs('updated_at').notNull().default(NOW_MS),
  },
  (t) => [index('idx_custom_foods_user').on(t.userId)],
);

export type CustomFood = typeof customFoods.$inferSelect;

/**
 * A package's barcode on one of the lifter's own foods, so the scanner finds that food by its
 * code before the bundled Open Food Facts extract. LOCAL ONLY, never in `SYNC_TABLES`: a code on
 * the synced `custom_foods` waits for the web side while sync is paused
 * (`features/sync/AGENTS.md`). One row per (user, code), the newest food made from a package
 * winning; a food may carry several codes (one per size). `code` is CANONICAL
 * (`features/nutrition/barcode.ts`). The food export and the full backup carry it.
 */
export const foodBarcodes = sqliteTable(
  'food_barcodes',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    code: text('code').notNull(),
    customFoodId: text('custom_food_id').notNull(),
    createdAt: tsMs('created_at').notNull().default(NOW_MS),
    updatedAt: tsMs('updated_at').notNull().default(NOW_MS),
  },
  (t) => [
    uniqueIndex('idx_food_barcodes_user_code').on(t.userId, t.code),
    index('idx_food_barcodes_food').on(t.customFoodId),
  ],
);

export type FoodBarcode = typeof foodBarcodes.$inferSelect;

/** An online food search's source (`features/nutrition/online/`): Open Food Facts, or USDA
 * FoodData Central through metrifitness.com (2026-12-21). `fatsecret` is no longer searched (it
 * was until 2026-12-21) but foods saved from it keep their row and its credit. Stored text: add,
 * never rename. */
export type FoodSource = 'off' | 'fatsecret' | 'usda';

/**
 * Where one of the lifter's own foods came from when the opt-in online food search saved it
 * (`features/nutrition/online/`): its source and the source's own id (an Open Food Facts
 * barcode, a USDA `fdcId`; a FatSecret `food_id` on a food saved before 2026-12-21). Picking
 * the same food again finds this row instead of saving a copy, and the food's detail credits its
 * source.
 * LOCAL ONLY, never in `SYNC_TABLES` and in no export: it only says where a food came from, and
 * after an import the next pick links it again by name and values. A food's rows go with it
 * (`deleteCustomFood`); one left pointing at a food that is gone is read as no link.
 */
export const foodSources = sqliteTable(
  'food_sources',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    customFoodId: text('custom_food_id').notNull(),
    source: text('source').$type<FoodSource>().notNull(),
    externalId: text('external_id').notNull(),
    createdAt: tsMs('created_at').notNull().default(NOW_MS),
    updatedAt: tsMs('updated_at').notNull().default(NOW_MS),
  },
  (t) => [
    uniqueIndex('idx_food_sources_user_ref').on(t.userId, t.source, t.externalId),
    index('idx_food_sources_food').on(t.customFoodId),
  ],
);

/** Stored text, wire format: add, never rename. `other` (2026-12-01) is the catch-all for what
 * fits no meal — a pre-workout shake, a bite at midnight. */
export type Meal = 'breakfast' | 'lunch' | 'dinner' | 'snack' | 'other';

/**
 * One eaten item. The nutrient columns are the entry's TOTALS, snapshotted at
 * log time — same reasoning as `workout_logs.plannedSnapshot`: regenerating the
 * catalogue or editing a custom food must never rewrite what was eaten.
 *
 * `foodId` is a catalogue slug, a `custom_foods.id`, or NULL for a quick-add
 * (calories typed directly, no food behind them). `name` is the label as
 * logged; catalogue entries re-resolve theirs at render so the language follows
 * the app, and fall back to this when the food is no longer known.
 *
 * `date` is the device-local day 'YYYY-MM-DD', like every other daily table.
 */
export const foodLogs = sqliteTable(
  'food_logs',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    date: text('date').notNull(),
    meal: text('meal').$type<Meal>().notNull(),
    foodId: text('food_id'),
    name: text('name').notNull(),
    /** NULL for a quick-add, which has no weight. */
    grams: real('grams'),
    /**
     * The grams ONE of the amount's unit weighs (2026-12-10): 1 for an amount counted in grams,
     * the food's serving or a household portion's weight otherwise ("2 slices" is 214 g of a
     * 107 g unit). NULL where nobody said — a quick add, an import, a row logged before it —
     * and then read from the weight (`nutrition/amounts.ts`). Same food, same meal, same unit is
     * ONE entry (`nutrition/food-merge.ts`).
     */
    unitG: real('unit_g'),
    kcal: real('kcal').notNull(),
    proteinG: real('protein_g').notNull().default(0),
    carbsG: real('carbs_g').notNull().default(0),
    fatG: real('fat_g').notNull().default(0),
    fiberG: real('fiber_g').notNull().default(0),
    createdAt: tsMs('created_at').notNull().default(NOW_MS),
    updatedAt: tsMs('updated_at').notNull().default(NOW_MS),
  },
  (t) => [index('idx_food_logs_user_date').on(t.userId, t.date)],
);

export type FoodLog = typeof foodLogs.$inferSelect;

/**
 * One drink of water, in millilitres: a row per add (+250 ml, a bottle), so an add is undone by
 * deleting its row and two devices adding on the same day both count under sync, where a
 * per-day total would let the last write win. Its own table rather than a `food_logs` kind:
 * water has no meal, no name and no energy, and every food reader (the day's totals, the weekly
 * average over LOGGED days, the meals, the import's duplicate key) would otherwise have to skip
 * it — a water-only day read as a logged day of 0 kcal. `date` is the device-local day.
 */
export const waterLogs = sqliteTable(
  'water_logs',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    date: text('date').notNull(),
    ml: real('ml').notNull(),
    createdAt: tsMs('created_at').notNull().default(NOW_MS),
    updatedAt: tsMs('updated_at').notNull().default(NOW_MS),
  },
  (t) => [index('idx_water_logs_user_date').on(t.userId, t.date)],
);

export type WaterLog = typeof waterLogs.$inferSelect;

/** Stored text, wire format: add, never rename. What a mark is about: the day's food or its water. */
export type DayMarkKind = 'food' | 'water';

/** Stored text, wire format: add, never rename. `fasted` is the food's alone (a real 0 kcal day). */
export type DayMarkStatus = 'unknown' | 'fasted';

/**
 * A day the lifter MARKED (owner's call, 2026-12-10): its food or its water `unknown` — eaten or
 * drunk but not (fully) recorded, so the day leaves every metric while its entries stay — or its
 * food `fasted`, a real day of 0 kcal that counts as logged. A day needs no row to read as
 * unknown: a past day with nothing logged already does (`features/nutrition/day-marks.ts`). One
 * row per (user, date, kind). LOCAL ONLY, never in `SYNC_TABLES` (sync is paused, and a synced
 * table ships web-first), so clearing one records no tombstone; the food export and the full
 * backup carry it (`EXPORT_VERSION` 12).
 */
export const dayMarks = sqliteTable(
  'day_marks',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    date: text('date').notNull(),
    kind: text('kind').$type<DayMarkKind>().notNull(),
    status: text('status').$type<DayMarkStatus>().notNull(),
    createdAt: tsMs('created_at').notNull().default(NOW_MS),
    updatedAt: tsMs('updated_at').notNull().default(NOW_MS),
  },
  (t) => [uniqueIndex('idx_day_marks_user_date_kind').on(t.userId, t.date, t.kind)],
);

export type DayMark = typeof dayMarks.$inferSelect;

/*
 * The diary's shortcuts (2026-12-02): favourites, saved meals and recipes. LOCAL ONLY for now —
 * none is in `SYNC_TABLES` (sync is paused, and a new synced table ships web-first), so a
 * delete records no tombstone; the export files carry them (`EXPORT_VERSION` 11).
 */

/**
 * A food the lifter starred: a catalogue slug or one of their own foods' ids (a recipe's food
 * too). It leads the add sheet's History. One row per (user, food); a star on a food that is
 * gone reads as nothing.
 */
export const foodFavorites = sqliteTable(
  'food_favorites',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    foodId: text('food_id').notNull(),
    createdAt: tsMs('created_at').notNull().default(NOW_MS),
    updatedAt: tsMs('updated_at').notNull().default(NOW_MS),
  },
  (t) => [uniqueIndex('idx_food_favorites_user_food').on(t.userId, t.foodId)],
);

export type FoodFavorite = typeof foodFavorites.$inferSelect;

/** A meal the lifter saved from the diary ("My usual breakfast"), logged again in one tap. */
export const savedMeals = sqliteTable(
  'saved_meals',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    name: text('name').notNull(),
    createdAt: tsMs('created_at').notNull().default(NOW_MS),
    updatedAt: tsMs('updated_at').notNull().default(NOW_MS),
  },
  (t) => [index('idx_saved_meals_user').on(t.userId)],
);

export type SavedMeal = typeof savedMeals.$inferSelect;

/**
 * One food of a saved meal, SNAPSHOTTED like a `food_logs` row (its totals at its amount): a
 * quick add has no weight and no food, and a deleted own food must not empty the meal.
 */
export const savedMealItems = sqliteTable(
  'saved_meal_items',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    savedMealId: text('saved_meal_id').notNull(),
    foodId: text('food_id'),
    name: text('name').notNull(),
    /** NULL for a quick add. */
    grams: real('grams'),
    /** The grams one of its amount's unit weighs, as `food_logs.unit_g` (2026-12-10). */
    unitG: real('unit_g'),
    kcal: real('kcal').notNull(),
    proteinG: real('protein_g').notNull().default(0),
    carbsG: real('carbs_g').notNull().default(0),
    fatG: real('fat_g').notNull().default(0),
    fiberG: real('fiber_g').notNull().default(0),
    orderIndex: integer('order_index').notNull().default(0),
    createdAt: tsMs('created_at').notNull().default(NOW_MS),
    updatedAt: tsMs('updated_at').notNull().default(NOW_MS),
  },
  (t) => [index('idx_saved_meal_items_meal').on(t.savedMealId)],
);

export type SavedMealItem = typeof savedMealItems.$inferSelect;

/**
 * A dish the lifter cooks: its ingredients (`recipe_items`) and how many servings it makes. It is
 * LOGGED through one of their own foods (`foodId`, written with every save from the ingredients,
 * `nutrition/recipe.ts`), so search, History, favourites and the food detail's servings all work
 * on it unchanged. `cookedG` is the dish's weight once cooked, when weighed: it sets the food's
 * per 100 g (the raw ingredients' sum otherwise).
 */
export const recipes = sqliteTable(
  'recipes',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    name: text('name').notNull(),
    servings: integer('servings').notNull().default(1),
    cookedG: real('cooked_g'),
    foodId: text('food_id'),
    createdAt: tsMs('created_at').notNull().default(NOW_MS),
    updatedAt: tsMs('updated_at').notNull().default(NOW_MS),
  },
  (t) => [index('idx_recipes_user').on(t.userId)],
);

export type Recipe = typeof recipes.$inferSelect;

/** One ingredient of a recipe: a weighed food, snapshotted like a saved meal's item. */
export const recipeItems = sqliteTable(
  'recipe_items',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    recipeId: text('recipe_id').notNull(),
    foodId: text('food_id'),
    name: text('name').notNull(),
    grams: real('grams').notNull(),
    /** The grams one of its amount's unit weighs, as `food_logs.unit_g` (2026-12-10). */
    unitG: real('unit_g'),
    kcal: real('kcal').notNull(),
    proteinG: real('protein_g').notNull().default(0),
    carbsG: real('carbs_g').notNull().default(0),
    fatG: real('fat_g').notNull().default(0),
    fiberG: real('fiber_g').notNull().default(0),
    orderIndex: integer('order_index').notNull().default(0),
    createdAt: tsMs('created_at').notNull().default(NOW_MS),
    updatedAt: tsMs('updated_at').notNull().default(NOW_MS),
  },
  (t) => [index('idx_recipe_items_recipe').on(t.recipeId)],
);

export type RecipeItem = typeof recipeItems.$inferSelect;

/**
 * Per-user defaults for an exercise, applied whenever it is added to a split
 * (rest, badges, alternatives) — "configure once, reuse in every plan". One
 * row per (user, exercise); a per-program override remains the open path.
 */
export const exerciseSettings = sqliteTable(
  'exercise_settings',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    exerciseId: text('exercise_id').notNull(),
    restSeconds: integer('rest_seconds'),
    badges: text('badges', { mode: 'json' }).$type<string[]>(),
    alternativeExerciseIds: text('alternative_exercise_ids', { mode: 'json' }).$type<string[]>(),
    /** The last load config applied in a session (bar, stack increment, dumbbell): seeds the sheet next time. */
    load: text('load', { mode: 'json' }).$type<LoadDetail>(),
    createdAt: tsMs('created_at').notNull().default(NOW_MS),
    updatedAt: tsMs('updated_at').notNull().default(NOW_MS),
  },
  (t) => [
    index('idx_exercise_settings_user').on(t.userId),
    uniqueIndex('idx_exercise_settings_user_exercise').on(t.userId, t.exerciseId),
  ],
);

export type ExerciseSetting = typeof exerciseSettings.$inferSelect;

/**
 * History of calculator runs the user chose to keep (TDEE, body fat…). Local
 * only — deliberately NOT in `SYNC_TABLES`: it is consultative metadata, and a
 * synced table must ship web-first (metrifitness.com rejects unknown tables).
 */
export const calculationHistory = sqliteTable(
  'calculation_history',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    /** Calculator config id (`tdee`, `bodyfat`, …). */
    calcId: text('calc_id').notNull(),
    /** The committed inputs, as shown on the calculator's fields. */
    inputs: text('inputs', { mode: 'json' }).$type<Record<string, number | string>>().notNull(),
    /** The primary result as rendered ("2450 kcal", "18.5 %"). */
    primaryValue: text('primary_value').notNull(),
    createdAt: tsMs('created_at').notNull().default(NOW_MS),
  },
  (t) => [index('idx_calculation_history_user').on(t.userId, t.calcId)],
);

export type CalculationHistory = typeof calculationHistory.$inferSelect;

/**
 * The lifter's own note on an exercise ("left shoulder nags below parallel") —
 * global to the exercise, not tied to a routine, so it surfaces wherever the
 * exercise appears. One row per (user, exercise). Local only, same reasoning
 * as `calculation_history`.
 */
export const exerciseNotes = sqliteTable(
  'exercise_notes',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    exerciseId: text('exercise_id').notNull(),
    note: text('note').notNull(),
    createdAt: tsMs('created_at').notNull().default(NOW_MS),
    updatedAt: tsMs('updated_at').notNull().default(NOW_MS),
  },
  (t) => [uniqueIndex('idx_exercise_notes_user_exercise').on(t.userId, t.exerciseId)],
);

export type ExerciseNote = typeof exerciseNotes.$inferSelect;

/** One line of a warm-up: what to do, and roughly how much of it. */
export type WarmupStep = { name: string; detail?: string };

/**
 * Warm-up and mobility routines — the work around the session rather than the
 * session itself, so it is deliberately NOT a program tree: a flat ordered
 * list of steps in JSON, one row per routine.
 *
 * Seeded rows have a null `userId` (same contract as the exercise catalog) and
 * their copy is bilingual in `warmup-content.ts`; a user's own rows carry their
 * text verbatim.
 */
export const warmupRoutines = sqliteTable(
  'warmup_routines',
  {
    id: text('id').primaryKey(),
    /** Null = shipped by metri. */
    userId: text('user_id'),
    kind: text('kind').$type<'warmup' | 'mobility'>().notNull(),
    name: text('name').notNull(),
    description: text('description'),
    steps: text('steps', { mode: 'json' }).$type<WarmupStep[]>().notNull(),
    orderIndex: integer('order_index').notNull().default(0),
    isCustom: integer('is_custom', { mode: 'boolean' }).notNull().default(false),
    createdAt: tsMs('created_at').notNull().default(NOW_MS),
    updatedAt: tsMs('updated_at').notNull().default(NOW_MS),
  },
  (t) => [index('idx_warmup_routines_user').on(t.userId)],
);

export type WarmupRoutine = typeof warmupRoutines.$inferSelect;

/**
 * Where a problem sits (owner's call, 2026-12-10: injuries and pain). Stored
 * text: add a region, never rename one — a file, and every row, keeps the slug.
 */
export const INJURY_REGIONS = [
  'lumbar',
  'upper_back',
  'shoulder',
  'elbow',
  'wrist',
  'hip',
  'knee',
  'ankle',
] as const;
export type InjuryRegion = (typeof INJURY_REGIONS)[number];

/** Which side, on a region that has two; null where it has one (the spine). */
export const INJURY_SIDES = ['left', 'right', 'both'] as const;
export type InjurySide = (typeof INJURY_SIDES)[number];

/** How a problem has moved since the last word on it. */
export const INJURY_TRENDS = ['better', 'same', 'worse'] as const;
export type InjuryTrend = (typeof INJURY_TRENDS)[number];

/**
 * One exercise swapped across the running program because of a problem
 * (`adaptProgram`): the slots it rewrote, each with the rest it had (the swap
 * drops a week's rest override), so it can be undone or changed later. Ids
 * only — an import remaps them with the rest of the file.
 */
export type InjuryAdaptation = {
  fromExerciseId: string;
  toExerciseId: string;
  slots: {
    slotId: string;
    restSeconds: number | null;
    /** The week configs that held a rest override, and that rest. */
    weekRests: { id: string; restSeconds: number }[];
  }[];
  at: number;
};

/**
 * A problem the lifter reported: pain or an injury in one region. Active while
 * `resolvedOn` is NULL — every exercise loading its region is then marked as
 * locked (a soft lock, never a block; `src/features/training/AGENTS.md`). Local
 * only, like `exercise_notes`: sync never carries it (a synced table ships
 * web-first), the training export does. Dates are local day keys.
 */
export const injuries = sqliteTable(
  'injuries',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    region: text('region').$type<InjuryRegion>().notNull(),
    side: text('side').$type<InjurySide>(),
    /** 'YYYY-MM-DD': when it started. */
    startedOn: text('started_on').notNull(),
    /** 0–10 when it was recorded; each update carries its own. */
    pain: integer('pain').notNull(),
    /** What sets it off, in the lifter's words. */
    triggers: text('triggers'),
    notes: text('notes'),
    /** 'YYYY-MM-DD' it was resolved; NULL = still active. */
    resolvedOn: text('resolved_on'),
    /** How it was handled ("seen by a physio, did X"). */
    resolution: text('resolution'),
    adaptations: text('adaptations', { mode: 'json' }).$type<InjuryAdaptation[]>(),
    createdAt: tsMs('created_at').notNull().default(NOW_MS),
    updatedAt: tsMs('updated_at').notNull().default(NOW_MS),
  },
  (t) => [index('idx_injuries_user').on(t.userId)],
);

export type Injury = typeof injuries.$inferSelect;

/** A word on a problem over time: better, same or worse, the pain then, a note. Local only. */
export const injuryUpdates = sqliteTable(
  'injury_updates',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    injuryId: text('injury_id').notNull(),
    /** 'YYYY-MM-DD'. */
    date: text('date').notNull(),
    trend: text('trend').$type<InjuryTrend>().notNull(),
    pain: integer('pain'),
    note: text('note'),
    createdAt: tsMs('created_at').notNull().default(NOW_MS),
    updatedAt: tsMs('updated_at').notNull().default(NOW_MS),
  },
  (t) => [index('idx_injury_updates_injury').on(t.injuryId)],
);

export type InjuryUpdate = typeof injuryUpdates.$inferSelect;

/**
 * Tombstone log. Local deletes stay hard (reads never change), but each delete
 * on a syncable table appends a row here so the delta-sync engine can propagate
 * the removal to the server (and vice-versa) instead of resurrecting the row on
 * the next pull. Cleared once a tombstone has been pushed.
 */
export const syncDeletions = sqliteTable(
  'sync_deletions',
  {
    id: text('id').primaryKey(),
    tableName: text('table_name').notNull(),
    rowId: text('row_id').notNull(),
    deletedAt: tsMs('deleted_at').notNull().default(NOW_MS),
    /** Set once the tombstone has been acknowledged by a successful push. */
    pushedAt: tsMs('pushed_at'),
  },
  (t) => [index('idx_sync_deletions_pushed').on(t.pushedAt)],
);

export type SyncDeletion = typeof syncDeletions.$inferSelect;
