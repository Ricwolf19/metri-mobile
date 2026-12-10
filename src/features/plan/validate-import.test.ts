import { describe, expect, it } from 'vitest';

import { FOOD_TABLES, TRAINING_TABLES, validateImport } from './validate-import';

// Builder: a valid v2 document; each case overrides only what it breaks.
// v3 differs only by an export-only `progressPhotos` key, so both must pass.
const doc = (data: Record<string, unknown> = {}, overrides: Record<string, unknown> = {}) => ({
  app: 'metri',
  exportVersion: 2,
  data,
  ...overrides,
});

describe('validateImport — envelope', () => {
  it.each<[string, unknown, string]>([
    ['non-object', 'nope', 'invalid'],
    ['null', null, 'invalid'],
    ['wrong app', doc({}, { app: 'other' }), 'invalid'],
    ['missing version', doc({}, { exportVersion: undefined }), 'invalid'],
    ['old version', doc({}, { exportVersion: 1 }), 'version'],
    ['future version', doc({}, { exportVersion: 13 }), 'version'],
    ['data not an object', doc({}, { data: 'x' }), 'invalid'],
    ['table not an array', doc({ programs: {} }), 'invalid'],
  ])('rejects %s', (_, input, reason) => {
    expect(validateImport(input)).toMatchObject({ ok: false, reason });
  });

  it('accepts a valid document and treats absent tables as empty', () => {
    expect(validateImport(doc({ programs: [{ id: 'p1', name: 'PPL' }] }))).toEqual({ ok: true });
    expect(validateImport(doc())).toEqual({ ok: true });
  });

  it.each([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])('accepts export version %i', (exportVersion) => {
    expect(validateImport(doc({}, { exportVersion }))).toEqual({ ok: true });
  });

  it('accepts a diary entry filed under Other, and still refuses a meal it does not know', () => {
    const entry = (meal: string) => ({
      id: 'l1',
      date: '2026-03-02',
      meal,
      name: 'Shake',
      kcal: 120,
    });
    expect(validateImport(doc({ foodLogs: [entry('other')] }))).toEqual({ ok: true });
    expect(validateImport(doc({ foodLogs: [entry('brunch')] }))).toMatchObject({
      ok: false,
      issues: [{ table: 'foodLogs', index: 0, field: 'meal' }],
    });
  });

  it('accepts the drinks of a v9 file and names one without its amount', () => {
    const drink = { id: 'w1', date: '2026-03-02', ml: 250 };
    expect(validateImport(doc({ waterLogs: [drink] }, { exportVersion: 9 }))).toEqual({ ok: true });
    expect(
      validateImport(doc({ waterLogs: [{ id: 'w2', date: '2026-03-02' }] }, { exportVersion: 9 })),
    ).toMatchObject({ ok: false, issues: [{ table: 'waterLogs', index: 0, field: 'ml' }] });
  });

  it('requires the exercise of a v6 setting', () => {
    const v6 = doc({ exerciseSettings: [{ id: 'es1', restSeconds: 90 }] }, { exportVersion: 6 });
    expect(validateImport(v6)).toMatchObject({
      ok: false,
      issues: [{ table: 'exerciseSettings', index: 0, field: 'exerciseId' }],
    });
  });

  it('ignores the export-only progressPhotos key a v3 file carries', () => {
    const v3 = doc(
      { progressPhotos: [{ id: 'ph1', takenAt: 0, weightKg: 80, note: null }] },
      { exportVersion: 3 },
    );
    expect(validateImport(v3)).toEqual({ ok: true });
  });

  it('ignores the export-only check-ins and media details a v7 file carries', () => {
    const v7 = doc(
      {
        progressCheckins: [{ id: 'c1', date: '2026-11-10', note: null }],
        progressPhotos: [
          {
            id: 'ph1',
            checkinId: 'c1',
            kind: 'video',
            pose: null,
            durationMs: 9000,
            takenAt: 0,
            weightKg: null,
            note: null,
          },
        ],
      },
      { exportVersion: 7 },
    );
    expect(validateImport(v7)).toEqual({ ok: true });
  });
});

describe('validateImport — body tables', () => {
  it('accepts a tape measurement and a phase', () => {
    const data = {
      bodyMeasurements: [{ id: 'm1', date: '2026-09-20', site: 'waist', valueCm: 82.5 }],
      bodyGoals: [
        {
          id: 'g1',
          phase: 'cut',
          startDate: '2026-09-20',
          startWeightKg: 80,
          rateKgPerWeek: -0.4,
          targetKcal: 2200,
          durationWeeks: 12,
          checkinWeekday: 2,
          proteinG: 176,
          fatG: 62,
          carbsG: 220,
        },
      ],
    };
    expect(validateImport(doc(data, { exportVersion: 4 }))).toEqual({ ok: true });
  });

  it('accepts a site this build does not know — the catalogue lives in code, not the file', () => {
    const data = {
      bodyMeasurements: [{ id: 'm1', date: '2026-09-20', site: 'ankle', valueCm: 22 }],
    };
    expect(validateImport(doc(data))).toEqual({ ok: true });
  });

  it.each<[string, Record<string, unknown>, string]>([
    [
      'a measurement given as text',
      { bodyMeasurements: [{ id: 'm', date: 'd', site: 'waist', valueCm: '82' }] },
      'valueCm',
    ],
    [
      'an unknown phase',
      {
        bodyGoals: [
          {
            id: 'g',
            phase: 'shred',
            startDate: 'd',
            startWeightKg: 80,
            rateKgPerWeek: 0,
            targetKcal: 2000,
            durationWeeks: 12,
            checkinWeekday: 2,
            proteinG: 176,
            fatG: 62,
            carbsG: 220,
          },
        ],
      },
      'phase',
    ],
  ])('flags %s', (_, data, field) => {
    const result = validateImport(doc(data));
    if (result.ok) throw new Error('expected failure');
    expect(result.issues?.map((i) => i.field)).toContain(field);
  });
});

describe('validateImport — rows', () => {
  it.each<[string, Record<string, unknown>, string]>([
    ['row without id', { programs: [{ name: 'x' }] }, 'id'],
    ['empty id', { programs: [{ id: '', name: 'x' }] }, 'id'],
    ['wrong primitive', { programs: [{ id: 'p', name: 3 }] }, 'name'],
    ['unknown enum', { exercises: [{ id: 'e', name: 'x', category: 'neck' }] }, 'category'],
    [
      'unknown day status',
      { trainingDays: [{ id: 'd', date: '2026-01-05', status: 'nap' }] },
      'status',
    ],
    [
      'numeric field as string',
      { setLogs: [{ id: 's', workoutLogId: 'w', exerciseId: 'e', weightKg: '80', reps: 8 }] },
      'weightKg',
    ],
  ])('flags %s with table, index and field', (_, data, field) => {
    const result = validateImport(doc(data));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    const [table] = Object.keys(data);
    expect(result.issues).toContainEqual({ table, index: 0, field });
  });

  // Equipment is the exercise's own fact, never a whitelist: a band (or kit a
  // later build adds) imports as written.
  it('accepts a band exercise', () => {
    const band = { id: 'e', name: 'Band row', category: 'back', equipment: 'band' };
    expect(validateImport(doc({ exercises: [band] }))).toEqual({ ok: true });
  });

  it.each(['trained', 'rest', 'skipped', 'active'])('accepts the %s day status', (status) => {
    expect(
      validateImport(doc({ trainingDays: [{ id: 'd', date: '2026-01-05', status }] })),
    ).toEqual({ ok: true });
  });

  it('reports every issue, not just the first', () => {
    const result = validateImport(doc({ programs: [{ id: 'a' }, { name: 'b' }] }));
    if (result.ok) throw new Error('expected failure');
    expect(result.issues?.map((i) => `${i.index}:${i.field}`)).toEqual(['0:name', '1:id']);
  });
});

describe('validateImport — body goal completeness', () => {
  const goal = () => ({
    id: 'g1',
    phase: 'cut',
    startDate: '2026-09-20',
    startWeightKg: 80,
    rateKgPerWeek: -0.4,
    targetKcal: 2200,
    durationWeeks: 12,
    checkinWeekday: 2,
    proteinG: 176,
    fatG: 62,
    carbsG: 220,
  });

  // Each of these is NOT NULL with no default, so a file missing one used to
  // pass validation and then throw a raw SQLite error inside the transaction —
  // defeating the per-row reporting this validator exists to give.
  it.each(['durationWeeks', 'checkinWeekday', 'proteinG', 'fatG', 'carbsG'])(
    'flags a phase missing %s',
    (field) => {
      const row: Record<string, unknown> = goal();
      delete row[field];
      const result = validateImport(doc({ bodyGoals: [row] }, { exportVersion: 4 }));
      if (result.ok) throw new Error('expected failure');
      expect(result.issues?.map((i) => i.field)).toContain(field);
    },
  );
});

describe('validateImport — training rows the table cannot store without', () => {
  // Same class of bug as the phase above, on the rows an AI-written training file
  // carries: the old prompt's sessions had no `weekNumber`, so every one of them
  // passed here and then failed the whole import with a raw SQLite error.
  it.each<[string, Record<string, unknown>, string]>([
    [
      'a week without its sets',
      { weekConfigs: [{ id: 'w', workoutDayExerciseId: 's', weekNumber: 1, reps: 8 }] },
      'sets',
    ],
    [
      'a week without its reps',
      { weekConfigs: [{ id: 'w', workoutDayExerciseId: 's', weekNumber: 1, sets: 3 }] },
      'reps',
    ],
    [
      'a session without its week',
      { workoutLogs: [{ id: 'l', userProgramId: 'u', workoutDayId: 'd' }] },
      'weekNumber',
    ],
    [
      'a set without its number',
      { setLogs: [{ id: 's', workoutLogId: 'l', exerciseId: 'e', weightKg: 80, reps: 5 }] },
      'setNumber',
    ],
  ])('flags %s', (_, data, field) => {
    const result = validateImport(doc(data));
    if (result.ok) throw new Error('expected failure');
    expect(result.issues?.map((i) => i.field)).toEqual([field]);
  });
});

describe('validateImport — a kept calculator run', () => {
  const run = (over: Record<string, unknown> = {}) => ({
    id: 'c1',
    calcId: 'tdee',
    inputs: { weight: 80, height: 180 },
    primaryValue: '2450 kcal',
    ...over,
  });

  it('accepts a run with its inputs', () => {
    expect(validateImport(doc({ calculationHistory: [run()] }, { exportVersion: 5 }))).toEqual({
      ok: true,
    });
  });

  // `inputs` is NOT NULL with no default: without it the row passed here and the whole
  // import then failed on a raw SQLite error.
  it.each<[string, unknown]>([
    ['missing', undefined],
    ['null', null],
    ['a list', [80, 180]],
    ['text', 'weight=80'],
  ])('flags inputs that are %s', (_, inputs) => {
    const result = validateImport(doc({ calculationHistory: [run({ inputs })] }));
    if (result.ok) throw new Error('expected failure');
    expect(result.issues?.map((i) => i.field)).toEqual(['inputs']);
  });
});

describe('validateImport — v8 warm-up routines', () => {
  const routine = (over: Record<string, unknown> = {}) => ({
    id: 'w1',
    kind: 'mobility',
    name: 'Hips',
    steps: [{ name: 'Cat-cow', detail: '10 slow' }],
    ...over,
  });

  it('accepts a routine of steps', () => {
    expect(validateImport(doc({ warmupRoutines: [routine()] }, { exportVersion: 8 }))).toEqual({
      ok: true,
    });
  });

  it('flags an unknown kind and steps that are not a list', () => {
    const result = validateImport(
      doc({ warmupRoutines: [routine({ kind: 'stretch', steps: 'cat-cow' })] }),
    );
    if (result.ok) throw new Error('expected failure');
    expect(result.issues?.map((i) => i.field)).toEqual(['kind', 'steps']);
  });
});

describe('validateImport — the timestamps the importer keeps', () => {
  const session = (over: Record<string, unknown> = {}) => ({
    workoutLogs: [{ id: 'l', userProgramId: 'u', workoutDayId: 'd', weekNumber: 1, ...over }],
  });

  it('reads ISO text and epoch milliseconds, and a start left out (the column defaults it)', () => {
    const iso = session({ startedAt: '2026-01-05T18:00:00.000Z', completedAt: null });
    expect(validateImport(doc(iso))).toEqual({ ok: true });
    expect(validateImport(doc(session({ startedAt: 1767636000000 })))).toEqual({ ok: true });
    expect(validateImport(doc(session()))).toEqual({ ok: true });
  });

  // Each became NULL on the way in: a start then failed its NOT NULL with a raw SQLite error,
  // and a finish or a phase's end was lost without a word.
  it.each<[string, Record<string, unknown>, string]>([
    ['a start that is not a date', session({ startedAt: 'yesterday' }), 'startedAt'],
    ['a null start', session({ startedAt: null }), 'startedAt'],
    ['a finish that is not a date', session({ completedAt: 'soon' }), 'completedAt'],
    [
      'an enrollment start that is a flag',
      { userPrograms: [{ id: 'up', programId: 'p', startedAt: true }] },
      'startedAt',
    ],
    [
      'a phase end past any date',
      {
        bodyGoals: [
          {
            id: 'g1',
            phase: 'cut',
            startDate: '2026-09-20',
            startWeightKg: 80,
            rateKgPerWeek: -0.4,
            targetKcal: 2200,
            durationWeeks: 12,
            checkinWeekday: 2,
            proteinG: 176,
            fatG: 62,
            carbsG: 220,
            endedAt: 1e20,
          },
        ],
      },
      'endedAt',
    ],
  ])('flags %s', (_, data, field) => {
    const result = validateImport(doc(data));
    if (result.ok) throw new Error('expected failure');
    expect(result.issues?.map((i) => i.field)).toEqual([field]);
  });
});

describe('validateImport — scoped to a module', () => {
  const data = {
    programs: [{ id: 'p', name: 'PPL' }],
    foodLogs: [{ id: 'f', date: '2026-09-20', meal: 'brunch', name: 'Eggs', kcal: 150 }],
  };

  it("checks only the module's tables: another module's broken row never blocks it", () => {
    expect(validateImport(doc(data), TRAINING_TABLES)).toEqual({ ok: true });
    expect(validateImport(doc(data), FOOD_TABLES)).toMatchObject({ ok: false, reason: 'invalid' });
    expect(validateImport(doc(data))).toMatchObject({ ok: false, reason: 'invalid' });
  });

  it('checks the envelope alone when no table is named', () => {
    expect(validateImport(doc({ programs: 'not a list' }), [])).toEqual({ ok: true });
    expect(validateImport(doc({}, { exportVersion: 99 }), [])).toMatchObject({
      ok: false,
      reason: 'version',
    });
  });

  it('keeps the two modules apart', () => {
    expect(TRAINING_TABLES.filter((table) => FOOD_TABLES.includes(table))).toEqual([]);
  });
});
