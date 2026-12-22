import { and, asc, eq, isNotNull, lte, sql } from 'drizzle-orm';

import { db } from '@/db/client';
import {
  exercises,
  foodLogs,
  injuries,
  injuryUpdates,
  progressCheckins,
  progressPhotos,
  setLogs,
  trainingDays,
  waterLogs,
  workoutLogs,
  type DayMarkStatus,
  type LoadDetail,
} from '@/db/schema';
import { goalsQuery } from '@/features/body/body-goals.repo';
import { measurementsQuery } from '@/features/body/body-measurements.repo';
import { bodyMetricsQuery } from '@/features/body/body-metrics.repo';
import { mealOf } from '@/features/nutrition/diary';
import { marksBetweenQuery } from '@/features/nutrition/day-marks.repo';
import { foodNameById } from '@/features/nutrition/food-name';
import { localDateKey } from '@/features/training/dates';
import { exerciseDisplayName } from '@/features/training/labels';
import type { Locale } from '@/i18n';
import type { Units } from '@/lib/storage';

import { buildTimeline, type TimelineEvent } from './events';
import {
  checkinMediaSinceQuery,
  checkinsSinceQuery,
  enrollmentsQuery,
  foodDaysQuery,
  sessionRecordsFor,
  timelineSessionsQuery,
} from './timeline.repo';

/**
 * The Metrics tab's export (owner's request, 2026-12-21): everything metri
 * recorded, one day after another, as ONE JSON document built to be READ — by
 * the lifter, a coach or an AI — never imported back. It is the timeline's own
 * model (`buildTimeline` over the whole history, so its averages, tape changes,
 * records and targets are the screen's) with the detail a reader needs added
 * back: every set of every session, every diary entry, the water, the day
 * marks, the notes. Machine numbers in the stored units (kg, cm, kcal, g, ml),
 * ISO times, and a header saying so. Photos are metadata only; when the lifter
 * asks for them, the zip carries the files and `files` names each item's path.
 */

/** Wire format of the file a reader parses: add keys, never rename; a breaking change bumps it. */
export const TIMELINE_EXPORT_VERSION = 1;

const round = (n: number, decimals = 2): number => {
  const f = 10 ** decimals;
  return Math.round(n * f) / f;
};

const iso = (d: Date | null | undefined): string | null => (d ? d.toISOString() : null);

/** Stored units, said once so a reader never guesses. */
const UNITS = {
  weight: 'kg',
  length: 'cm',
  energy: 'kcal',
  nutrients: 'g',
  water: 'ml',
  duration: 's',
  clipLength: 'ms',
  fileSize: 'bytes',
  pain: '0-10',
  date: "YYYY-MM-DD, the phone's local day",
  time: 'ISO 8601, UTC',
} as const;

/** What a reader needs to know before the numbers, in English like every export's header. */
const README = [
  'Everything recorded in metri, oldest day first. Each day lists its events in the order the app shows them: milestones (a program or nutrition phase starting or ending), training, problems (injuries), photo check-ins, weigh-ins, tape measurements, food and water.',
  'Every number is a machine number in the units under "units", whatever the lifter displays ("displayUnits" is only their preference).',
  'A set\'s weightKg is the number the lifter logged: the bar and plates total, the stack, or ONE dumbbell. "load" says how it was built; a session\'s volumeKg counts both dumbbells when two were used. Warm-up sets are listed but never counted in workingSets or volumeKg.',
  'rir is reps in reserve (0 = nothing left), rpe is 1-10, failure means the set went to failure.',
  "A weigh-in's avg7Kg is the average of the 7 days ending that day (avg7Count readings); weekChangeKg compares it with the 7 days before only when both weeks hold at least three readings.",
  'A food day\'s targetKcal is the running phase\'s calorie target that day. A day marked "unknown" was eaten but not fully logged: leave it out of averages. A day marked "fasted" is a real day of 0 kcal.',
  'Progress photos and clips are described, never included, unless the file came in a zip with them: then each item\'s "file" is its path from the folder that holds this file (null when it is not in the zip).',
];

type SetOut = {
  set: number;
  warmup: boolean;
  weightKg: number;
  reps: number;
  rir: number | null;
  rpe: number | null;
  failure: boolean;
  restBeforeSeconds: number | null;
  load: LoadDetail | null;
  notes: string | null;
};

type ExerciseOut = { exerciseId: string; name: string; sets: SetOut[] };

type DayOut = {
  date: string;
  /** The day's food and water marks, when the lifter set one. */
  marks?: { food?: DayMarkStatus; water?: DayMarkStatus };
  events: Record<string, unknown>[];
};

export type TimelineExportOptions = {
  locale: Locale;
  /** The lifter's display choices (`settings.units`, `settings.equipmentUnits`): numbers stay kg. */
  displayUnits: { body: Units; equipment: Units };
  /** Today, 'YYYY-MM-DD': nothing after it is history. */
  today: string;
  now?: Date;
  /** Media id → its path inside the zip, when the photos ride along. */
  files?: ReadonlyMap<string, string>;
  /** Whether clips were asked for too (the header says so). */
  clips?: boolean;
};

/** Every set of the lifter's completed sessions, grouped per session and per exercise in the
 * order they were trained. */
const sessionSets = (userId: string, locale: Locale): Map<string, ExerciseOut[]> => {
  const out = new Map<string, ExerciseOut[]>();
  const rows = db
    .select({
      logId: setLogs.workoutLogId,
      exerciseId: setLogs.exerciseId,
      exerciseName: exercises.name,
      setNumber: setLogs.setNumber,
      weightKg: setLogs.weightKg,
      reps: setLogs.reps,
      rir: setLogs.rir,
      rpe: setLogs.rpe,
      isWarmup: setLogs.isWarmup,
      isFailure: setLogs.isFailure,
      restBeforeSeconds: setLogs.restBeforeSeconds,
      load: setLogs.load,
      notes: setLogs.notes,
    })
    .from(setLogs)
    .innerJoin(workoutLogs, eq(workoutLogs.id, setLogs.workoutLogId))
    .leftJoin(exercises, eq(exercises.id, setLogs.exerciseId))
    .where(and(eq(workoutLogs.userId, userId), eq(workoutLogs.status, 'completed')))
    .orderBy(asc(setLogs.workoutLogId), asc(setLogs.createdAt), asc(setLogs.setNumber))
    .all();
  for (const r of rows) {
    const list = out.get(r.logId) ?? [];
    let ex = list.find((e) => e.exerciseId === r.exerciseId);
    if (!ex) {
      ex = {
        exerciseId: r.exerciseId,
        name: exerciseDisplayName(
          { id: r.exerciseId, name: r.exerciseName ?? r.exerciseId },
          locale,
        ),
        sets: [],
      };
      list.push(ex);
    }
    ex.sets.push({
      set: r.setNumber,
      warmup: r.isWarmup,
      weightKg: r.weightKg,
      reps: r.reps,
      rir: r.rir,
      rpe: r.rpe,
      failure: r.isFailure,
      restBeforeSeconds: r.restBeforeSeconds,
      load: r.load ?? null,
      notes: r.notes ?? null,
    });
    out.set(r.logId, list);
  }
  return out;
};

/**
 * The whole history of `userId` as the Metrics export's document. Synchronous and
 * owner-scoped throughout: run it behind `<BlockingOverlay>`.
 */
export const buildTimelineExport = (userId: string, opts: TimelineExportOptions) => {
  const { locale, today, files } = opts;
  const from = '0000-01-01';

  // The timeline's own reads, over everything.
  const sessions = timelineSessionsQuery(userId, new Date(0)).all();
  const weighIns = bodyMetricsQuery(userId, '').all();
  const tape = measurementsQuery(userId, '').all();
  const checkins = checkinsSinceQuery(userId, '').all();
  const media = checkinMediaSinceQuery(userId, '').all();
  const food = foodDaysQuery(userId, '').all();
  const marks = marksBetweenQuery(userId, '', today).all();
  const goals = goalsQuery(userId).all();
  const programs = enrollmentsQuery(userId).all();
  const problems = db.select().from(injuries).where(eq(injuries.userId, userId)).all();
  const updates = db
    .select({
      id: injuryUpdates.id,
      injuryId: injuryUpdates.injuryId,
      date: injuryUpdates.date,
      trend: injuryUpdates.trend,
      pain: injuryUpdates.pain,
      note: injuryUpdates.note,
      createdAt: injuryUpdates.createdAt,
      region: injuries.region,
      side: injuries.side,
    })
    .from(injuryUpdates)
    .innerJoin(injuries, eq(injuries.id, injuryUpdates.injuryId))
    .where(and(eq(injuryUpdates.userId, userId), eq(injuries.userId, userId)))
    .all();
  const records = sessionRecordsFor(
    userId,
    sessions.map((s) => s.id),
    locale,
  );

  const events = buildTimeline({
    from,
    today,
    sessions,
    records,
    weighIns,
    tape,
    tapeBefore: [],
    checkins,
    media,
    food,
    marks,
    goals,
    programs,
    injuries: problems,
    injuryUpdates: updates,
  });

  // The detail the timeline sums away.
  const logs = new Map(
    db
      .select()
      .from(workoutLogs)
      .where(and(eq(workoutLogs.userId, userId), eq(workoutLogs.status, 'completed')))
      .all()
      .map((l) => [l.id, l]),
  );
  const programName = new Map(programs.map((p) => [p.id, p.name]));
  const sets = sessionSets(userId, locale);
  const weighInOf = new Map(weighIns.map((m) => [m.date, m]));
  const checkinRows = new Map(
    db
      .select()
      .from(progressCheckins)
      .where(eq(progressCheckins.userId, userId))
      .all()
      .map((c) => [c.id, c]),
  );
  const mediaRows = db
    .select({
      id: progressPhotos.id,
      checkinId: progressPhotos.checkinId,
      kind: progressPhotos.kind,
      pose: progressPhotos.pose,
      takenAt: progressPhotos.takenAt,
      durationMs: progressPhotos.durationMs,
      byteSize: progressPhotos.byteSize,
      note: progressPhotos.note,
    })
    .from(progressPhotos)
    .where(eq(progressPhotos.userId, userId))
    .orderBy(asc(progressPhotos.takenAt))
    .all();
  // Each check-in's items, oldest first (the rows' order): one pass, not one filter per check-in.
  const itemsOf = new Map<string, typeof mediaRows>();
  for (const m of mediaRows) {
    if (!m.checkinId) continue;
    const list = itemsOf.get(m.checkinId);
    if (list) list.push(m);
    else itemsOf.set(m.checkinId, [m]);
  }
  const entries = db
    .select()
    .from(foodLogs)
    .where(and(eq(foodLogs.userId, userId), lte(foodLogs.date, today)))
    .orderBy(asc(foodLogs.date), asc(foodLogs.createdAt))
    .all();
  const entriesOf = new Map<string, typeof entries>();
  for (const e of entries) {
    const list = entriesOf.get(e.date);
    if (list) list.push(e);
    else entriesOf.set(e.date, [e]);
  }
  const water = db
    .select({
      date: waterLogs.date,
      ml: sql<number>`coalesce(sum(${waterLogs.ml}), 0)`,
      drinks: sql<number>`count(${waterLogs.id})`,
    })
    .from(waterLogs)
    .where(and(eq(waterLogs.userId, userId), lte(waterLogs.date, today)))
    .groupBy(waterLogs.date)
    .all();
  const days = db
    .select()
    .from(trainingDays)
    .where(and(eq(trainingDays.userId, userId), lte(trainingDays.date, today)))
    .all()
    .filter((d) => d.status !== 'trained');
  const problemOf = new Map(problems.map((p) => [p.id, p]));
  const updateOf = new Map(updates.map((u) => [`injury-update:${u.id}`, u]));
  const phaseOn = (date: string) =>
    goals
      .filter((g) => g.startDate <= date && (!g.endedAt || localDateKey(g.endedAt) >= date))
      .sort((a, b) => b.startDate.localeCompare(a.startDate))[0] ?? null;

  const eventOut = (e: TimelineEvent): Record<string, unknown> => {
    switch (e.kind) {
      case 'session': {
        const log = logs.get(e.logId);
        return {
          type: 'session',
          id: e.logId,
          startedAt: iso(log?.startedAt),
          completedAt: iso(log?.completedAt),
          durationSeconds: e.durationSeconds,
          program: log ? (programName.get(log.userProgramId) ?? null) : null,
          split: e.dayName,
          week: log?.weekNumber ?? null,
          rating: log?.rating ?? null,
          warmupDone: log?.warmupDone ?? null,
          notes: log?.notes ?? null,
          workingSets: e.setCount,
          volumeKg: round(e.volumeKg),
          records: e.records.map((r) => ({
            exerciseId: r.exerciseId,
            exercise: r.name,
            kind: r.record.kind,
            weightKg: r.record.weightKg,
            reps: r.record.reps,
            e1rmKg: r.record.e1rmKg == null ? null : round(r.record.e1rmKg),
          })),
          exercises: sets.get(e.logId) ?? [],
        };
      }
      case 'weighIn': {
        const row = weighInOf.get(e.date);
        return {
          type: 'weighIn',
          weightKg: e.weightKg,
          bodyFatPct: row?.bodyFatPct ?? null,
          note: row?.note ?? null,
          avg7Kg: e.avgKg,
          avg7Count: e.avgCount,
          weekChangeKg: e.weekChangeKg,
        };
      }
      case 'tape':
        return {
          type: 'measurements',
          sites: e.sites.map((s) => ({ site: s.site, valueCm: s.valueCm, changeCm: s.deltaCm })),
        };
      case 'checkin': {
        const items = itemsOf.get(e.checkinId) ?? [];
        return {
          type: 'checkin',
          id: e.checkinId,
          note: checkinRows.get(e.checkinId)?.note ?? null,
          photos: e.photos,
          clips: e.clips,
          items: items.map((m) => ({
            kind: m.kind,
            pose: m.pose,
            takenAt: iso(m.takenAt),
            durationMs: m.durationMs,
            bytes: m.byteSize,
            note: m.note,
            file: files?.get(m.id) ?? null,
          })),
        };
      }
      case 'food': {
        const list = entriesOf.get(e.date) ?? [];
        const sum = (pick: (x: (typeof list)[number]) => number) =>
          round(
            list.reduce((total, x) => total + pick(x), 0),
            1,
          );
        return {
          type: 'food',
          kcal: round(e.kcal, 1),
          proteinG: sum((x) => x.proteinG),
          carbsG: sum((x) => x.carbsG),
          fatG: sum((x) => x.fatG),
          fiberG: sum((x) => x.fiberG),
          targetKcal: e.targetKcal == null ? null : round(e.targetKcal, 1),
          phaseId: phaseOn(e.date)?.id ?? null,
          mark: e.mark,
          meals: e.meals.map((m) => ({ meal: m.meal, kcal: round(m.kcal, 1) })),
          entries: list.map((x) => ({
            meal: mealOf(x.meal),
            name: (x.foodId ? foodNameById(x.foodId, locale) : null) ?? x.name,
            grams: x.grams,
            kcal: x.kcal,
            proteinG: x.proteinG,
            carbsG: x.carbsG,
            fatG: x.fatG,
            fiberG: x.fiberG,
          })),
        };
      }
      case 'phase':
        return {
          type: 'phase',
          edge: e.edge,
          phaseId: e.goalId,
          phase: e.phase,
          rateKgPerWeek: e.rateKgPerWeek,
          durationWeeks: e.durationWeeks,
          endedWeek: e.endedWeek,
        };
      case 'program':
        return {
          type: 'program',
          edge: e.edge,
          enrollmentId: e.userProgramId,
          name: e.name,
        };
      case 'injury': {
        const problem = problemOf.get(e.injuryId);
        const update = updateOf.get(e.key);
        return {
          type: 'injury',
          edge: e.edge,
          injuryId: e.injuryId,
          region: e.region,
          side: e.side,
          pain: e.pain,
          trend: e.trend,
          ...(e.edge === 'start'
            ? { triggers: problem?.triggers ?? null, notes: problem?.notes ?? null }
            : e.edge === 'update'
              ? { note: update?.note ?? null }
              : { resolution: e.resolution }),
        };
      }
    }
  };

  // The timeline is newest first: its days are kept whole, then turned oldest first.
  const byDay = new Map<string, DayOut>();
  const dayOf = (date: string): DayOut => {
    const found = byDay.get(date);
    if (found) return found;
    const fresh: DayOut = { date, events: [] };
    byDay.set(date, fresh);
    return fresh;
  };
  for (const e of events) dayOf(e.date).events.push(eventOut(e));
  // A skipped, rested or other-activity day: the calendar's word, after the day's own events.
  for (const d of days) {
    dayOf(d.date).events.push({
      type: 'trainingDay',
      status: d.status,
      skipReason: d.skipReason ?? null,
      note: d.note ?? null,
    });
  }
  for (const w of water) {
    if (w.drinks <= 0) continue;
    dayOf(w.date).events.push({ type: 'water', ml: round(w.ml, 1), drinks: w.drinks });
  }
  for (const m of marks) {
    const day = dayOf(m.date);
    day.marks = { ...day.marks, [m.kind]: m.status };
  }
  const ordered = [...byDay.values()].sort((a, b) => a.date.localeCompare(b.date));

  const photoCount = mediaRows.filter((m) => m.kind === 'photo').length;
  return {
    format: 'metri-timeline',
    version: TIMELINE_EXPORT_VERSION,
    app: 'metri',
    exportedAt: (opts.now ?? new Date()).toISOString(),
    locale,
    units: UNITS,
    displayUnits: opts.displayUnits,
    readme: README,
    range: ordered.length
      ? { first: ordered[0].date, last: ordered[ordered.length - 1].date }
      : null,
    media: { included: files != null, clips: files != null && opts.clips === true },
    counts: {
      days: ordered.length,
      sessions: sessions.length,
      workingSets: sessions.reduce((n, s) => n + s.setCount, 0),
      weighIns: events.filter((e) => e.kind === 'weighIn').length,
      measurementDays: events.filter((e) => e.kind === 'tape').length,
      checkins: events.filter((e) => e.kind === 'checkin').length,
      photos: photoCount,
      clips: mediaRows.length - photoCount,
      foodDays: events.filter((e) => e.kind === 'food').length,
      injuries: problems.length,
    },
    phases: goals.map((g) => ({
      id: g.id,
      phase: g.phase,
      startDate: g.startDate,
      endedOn: g.endedAt ? localDateKey(g.endedAt) : null,
      startWeightKg: g.startWeightKg,
      rateKgPerWeek: g.rateKgPerWeek,
      durationWeeks: g.durationWeeks,
      trainingLevel: g.trainingLevel ?? null,
      bodyFatPctAtStart: g.bodyFatPctAtStart ?? null,
      tdeeAtStart: g.tdeeAtStart ?? null,
      targets: { kcal: g.targetKcal, proteinG: g.proteinG, fatG: g.fatG, carbsG: g.carbsG },
      adjustments: g.adjustments ?? [],
    })),
    programs: programs.map((p) => ({
      enrollmentId: p.id,
      name: p.name,
      status: p.status,
      startedAt: iso(p.startedAt),
      completedAt: iso(p.completedAt),
    })),
    injuries: problems.map((p) => ({
      id: p.id,
      region: p.region,
      side: p.side ?? null,
      startedOn: p.startedOn,
      pain: p.pain,
      triggers: p.triggers ?? null,
      notes: p.notes ?? null,
      resolvedOn: p.resolvedOn ?? null,
      resolution: p.resolution ?? null,
    })),
    days: ordered,
  };
};

/** The file's name: `metri-timeline-<today>.json` (or `.zip` with the photos). */
export const timelineExportName = (today: string): string => `metri-timeline-${today}`;

/**
 * Live: the photos and clips a zip could carry — those filed in a check-in, as the progress
 * screens show them — counted and summed per kind (`byte_size`; an item not yet measured counts 0).
 */
export const mediaTotalsQuery = (userId: string) =>
  db
    .select({
      kind: progressPhotos.kind,
      n: sql<number>`count(*)`,
      bytes: sql<number>`coalesce(sum(${progressPhotos.byteSize}), 0)`,
    })
    .from(progressPhotos)
    .where(and(eq(progressPhotos.userId, userId), isNotNull(progressPhotos.checkinId)))
    .groupBy(progressPhotos.kind);
