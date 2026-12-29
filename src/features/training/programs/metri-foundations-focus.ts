import type { Locale } from '@/i18n';

import {
  falsePyramid,
  fixedRow,
  FOUNDATIONS_CONTENT,
  METRI_FOUNDATIONS,
  REST_DEFAULT,
  REST_HEAVY,
  SAME_WEIGHT,
} from './metri-foundations';
import type { PresetCopy, ProgramSeed, SlotSeed } from './types';

/**
 * Foundations with a focus (owner's call, 2026-12-28): the same three days and the
 * same effort, with sets moved toward the lower or the upper body from week 5. No
 * source sheet has these: the days are the owner's tables, held by the test beside
 * this file. A focus is a preference and never a better plan: nothing found tested
 * one in beginners.
 *
 * Phase 1 is Foundations' own. Every later day opens with a compound lift, the
 * focus's one on its days, since strength rises most in the lift done first; abs
 * and calves close it. Phase 3 trains the focus on two of its three days, always
 * in the same order, so it is ONE four-week routine where Foundations needs four.
 */

type RoutineSeed = ProgramSeed['routines'][number];
type DaySeed = RoutineSeed['days'][number];

/** Sets per week by how many the first week has: they fall as Foundations' do. */
const TAPER = {
  3: [3, 3, 3, 2],
  4: [4, 4, 3, 2],
  5: [5, 5, 5, 4],
} as const satisfies Record<number, readonly [number, number, number, number]>;

const slot = (
  exerciseId: string,
  sets: keyof typeof TAPER,
  reps: number,
  restSeconds: number = REST_DEFAULT,
): SlotSeed => ({ exerciseId, restSeconds, weeks: fixedRow([...TAPER[sets]], reps, restSeconds) });

/** A main lift of phase 3: 8-6-4 on one weight. */
const pyramid = (exerciseId: string, restSeconds: number = REST_HEAVY): SlotSeed => ({
  exerciseId,
  restSeconds,
  weeks: falsePyramid(restSeconds),
  badges: SAME_WEIGHT,
});

const [PHASE_1, FOUNDATIONS_PHASE_2] = METRI_FOUNDATIONS.routines;
const FOUNDATIONS_SIDE_A = FOUNDATIONS_PHASE_2.days[0];

/** Foundations' full-body Side A, its lifts first and its small work last. */
const sideA = (first: string, second: string): DaySeed => ({
  ...FOUNDATIONS_SIDE_A,
  exercises: [
    first,
    second,
    'supinated-lat-pulldown',
    'seated-barbell-press',
    'back-extension',
    'standing-calf-raise',
    'cable-crunch',
  ].map((id) => {
    const found = FOUNDATIONS_SIDE_A.exercises.find((s) => s.exerciseId === id);
    if (!found) throw new Error(`Side A has no ${id}`);
    return found;
  }),
});

const LEAD_LOWER = 'Foundations with more sets for the glutes and legs from week 5.';
const LEAD_UPPER = 'Foundations with more sets for the back, shoulders and biceps from week 5.';

export const METRI_FOUNDATIONS_LOWER: ProgramSeed = {
  id: 'metri-foundations-lower',
  name: 'Metri Foundations: Lower body',
  description: LEAD_LOWER,
  durationWeeks: 12,
  routines: [
    PHASE_1,
    {
      slug: 'r2',
      name: 'Phase 2 — Sides A/B/C',
      orderIndex: 2,
      days: [
        sideA('barbell-back-squat', 'barbell-bench-press'),
        {
          slug: 'b',
          name: 'Side B',
          focusMuscles: ['glutes', 'quads', 'hamstrings', 'chest', 'back', 'shoulders', 'core'],
          exercises: [
            slot('hip-thrust', 4, 10, REST_HEAVY),
            slot('leg-extension', 4, 12),
            slot('seated-leg-curl', 3, 10),
            slot('hip-abduction-machine', 3, 12),
            slot('incline-bench-press', 4, 10, REST_HEAVY),
            slot('machine-row', 4, 10),
            slot('lateral-raise', 3, 12),
            slot('cable-crunch', 4, 20),
          ],
        },
        {
          slug: 'c',
          name: 'Side C',
          focusMuscles: ['quads', 'glutes', 'hamstrings', 'back', 'biceps', 'calves'],
          exercises: [
            slot('barbell-back-squat', 4, 10, REST_HEAVY),
            slot('romanian-deadlift', 4, 10, REST_HEAVY),
            slot('leg-extension', 4, 12),
            slot('lying-leg-curl', 3, 10),
            slot('lat-pulldown', 4, 10),
            slot('barbell-curl', 4, 10),
            slot('standing-calf-raise', 3, 12),
          ],
        },
      ],
    },
    {
      slug: 'r3',
      name: 'Phase 3 — Lower/Upper/Lower',
      orderIndex: 3,
      rmTestWeek: 4,
      days: [
        {
          slug: 'l1',
          name: 'Lower 1',
          focusMuscles: ['quads', 'glutes', 'hamstrings', 'calves', 'core'],
          exercises: [
            pyramid('barbell-back-squat'),
            pyramid('hip-thrust'),
            slot('leg-extension', 4, 10),
            slot('lying-leg-curl', 4, 10),
            slot('hip-abduction-machine', 3, 12),
            slot('standing-calf-raise', 3, 12),
            slot('cable-crunch', 4, 20),
          ],
        },
        {
          slug: 'u',
          name: 'Upper',
          focusMuscles: ['chest', 'back', 'shoulders', 'biceps', 'triceps', 'core'],
          exercises: [
            pyramid('barbell-bench-press'),
            slot('incline-bench-press', 3, 8, REST_HEAVY),
            pyramid('close-grip-lat-pulldown', REST_DEFAULT),
            slot('machine-row', 3, 8),
            pyramid('seated-barbell-press'),
            slot('lateral-raise', 3, 12),
            slot('barbell-curl', 3, 8),
            pyramid('close-grip-bench-press'),
            slot('machine-crunch', 3, 20),
          ],
        },
        {
          slug: 'l2',
          name: 'Lower 2',
          focusMuscles: ['quads', 'glutes', 'hamstrings', 'calves', 'core'],
          exercises: [
            pyramid('barbell-back-squat'),
            pyramid('romanian-deadlift'),
            slot('leg-extension', 4, 10),
            slot('seated-leg-curl', 4, 10),
            slot('cable-glute-kickback', 3, 12),
            slot('standing-calf-raise', 3, 12),
            slot('cable-crunch', 4, 20),
          ],
        },
      ],
    },
  ],
};

export const METRI_FOUNDATIONS_UPPER: ProgramSeed = {
  id: 'metri-foundations-upper',
  name: 'Metri Foundations: Upper body',
  description: LEAD_UPPER,
  durationWeeks: 12,
  routines: [
    PHASE_1,
    {
      slug: 'r2',
      name: 'Phase 2 — Sides A/B/C',
      orderIndex: 2,
      days: [
        sideA('barbell-bench-press', 'barbell-back-squat'),
        {
          slug: 'b',
          name: 'Side B',
          focusMuscles: ['chest', 'back', 'shoulders', 'triceps', 'core'],
          exercises: [
            slot('barbell-bench-press', 4, 10, REST_HEAVY),
            slot('incline-bench-press', 4, 10, REST_HEAVY),
            slot('machine-fly', 4, 10),
            slot('seated-dumbbell-press', 4, 10, REST_HEAVY),
            slot('machine-row', 4, 10),
            slot('lateral-raise', 3, 12),
            slot('close-grip-bench-press', 3, 10, REST_HEAVY),
            slot('cable-crunch', 4, 20),
          ],
        },
        {
          slug: 'c',
          name: 'Side C',
          focusMuscles: ['back', 'shoulders', 'biceps', 'quads', 'hamstrings', 'calves'],
          exercises: [
            slot('lat-pulldown', 5, 10),
            slot('leg-press', 4, 10, REST_HEAVY),
            slot('romanian-deadlift', 4, 10, REST_HEAVY),
            slot('seated-cable-row', 4, 10),
            slot('machine-rear-delt-fly', 3, 12),
            slot('barbell-curl', 4, 10),
            slot('standing-calf-raise', 3, 12),
          ],
        },
      ],
    },
    {
      slug: 'r3',
      name: 'Phase 3 — Upper/Lower/Upper',
      orderIndex: 3,
      rmTestWeek: 4,
      days: [
        {
          slug: 'u1',
          name: 'Upper 1',
          focusMuscles: ['chest', 'back', 'shoulders', 'biceps', 'triceps'],
          exercises: [
            pyramid('barbell-bench-press'),
            slot('incline-bench-press', 3, 8, REST_HEAVY),
            pyramid('close-grip-lat-pulldown', REST_DEFAULT),
            slot('seated-cable-row', 4, 8),
            pyramid('seated-barbell-press'),
            slot('lateral-raise', 3, 12),
            slot('barbell-curl', 4, 8),
            pyramid('close-grip-bench-press'),
          ],
        },
        {
          slug: 'l',
          name: 'Lower',
          focusMuscles: ['quads', 'glutes', 'hamstrings', 'calves', 'core'],
          exercises: [
            pyramid('barbell-back-squat'),
            pyramid('romanian-deadlift'),
            slot('leg-extension', 4, 10),
            slot('lying-leg-curl', 4, 10),
            slot('standing-calf-raise', 3, 12),
            slot('cable-crunch', 4, 20),
          ],
        },
        {
          slug: 'u2',
          name: 'Upper 2',
          focusMuscles: ['chest', 'back', 'shoulders', 'biceps', 'triceps'],
          exercises: [
            pyramid('barbell-bench-press'),
            slot('machine-fly', 4, 8),
            slot('wide-grip-lat-pulldown', 4, 8),
            slot('machine-row', 4, 8),
            pyramid('seated-dumbbell-press'),
            slot('machine-rear-delt-fly', 3, 12),
            slot('barbell-curl', 3, 8),
            pyramid('close-grip-bench-press'),
          ],
        },
      ],
    },
  ],
};

const { en: EN, es: ES } = FOUNDATIONS_CONTENT;

/** Phase 1 and the sides of phase 2 read as Foundations' do; only phase 3 has its own names. */
const phasesAndDays = (
  base: PresetCopy,
  phase3: string,
  days: Record<string, string>,
): Pick<PresetCopy, 'routines' | 'days'> => ({
  routines: { r1: base.routines.r1, r2: base.routines.r2, r3: phase3 },
  days: {
    ...Object.fromEntries(Object.entries(base.days).filter(([key]) => /^r[12]\./.test(key))),
    ...Object.fromEntries(Object.entries(days).map(([slug, name]) => [`r3.${slug}`, name])),
  },
});

export const FOUNDATIONS_LOWER_CONTENT: Record<Locale, PresetCopy> = {
  en: {
    name: 'Metri Foundations: Lower body',
    description: LEAD_LOWER,
    facts: EN.facts,
    more: {
      who: 'Beginners who want more work for the lower body: there are no reps in reserve to judge.',
      needs: EN.more.needs,
      runs: [
        'Phase 1 (weeks 1–4): the same full body as Foundations.',
        'Phase 2 (weeks 5–8): sides A, B and C, with the hip thrust and more leg work.',
        'Phase 3 (weeks 9–12): lower, upper and lower every week, mixing fixed sets with 8-6-4 false pyramids.',
        'It moves sets toward the glutes and legs instead of adding a day. The upper body gets fewer and still trains every week.',
        'Every working set goes to technical failure.',
        'Rest 2 to 3 minutes between sets, 3 on the heavy compounds.',
      ],
    },
    ...phasesAndDays(EN, 'Phase 3 — Lower/Upper/Lower', {
      l1: 'Lower 1',
      u: 'Upper',
      l2: 'Lower 2',
    }),
  },
  es: {
    name: 'Metri Cimientos: Tren inferior',
    description: 'Cimientos con más series para glúteos y piernas desde la semana 5.',
    facts: ES.facts,
    more: {
      who: 'Principiantes que quieren más trabajo de tren inferior: no hay repeticiones en reserva que calcular.',
      needs: ES.more.needs,
      runs: [
        'Fase 1 (semanas 1–4): el mismo full body de Cimientos.',
        'Fase 2 (semanas 5–8): caras A, B y C, con el hip thrust y más trabajo de pierna.',
        'Fase 3 (semanas 9–12): inferior, superior e inferior cada semana, combinando series fijas y falsos piramidales 8-6-4.',
        'Mueve series hacia glúteos y piernas en lugar de agregar un día. El tren superior hace menos y se sigue entrenando cada semana.',
        'Todas las series efectivas van al fallo técnico.',
        'Descansa de 2 a 3 minutos entre series, 3 en los compuestos pesados.',
      ],
    },
    ...phasesAndDays(ES, 'Fase 3 — Inferior/Superior/Inferior', {
      l1: 'Inferior 1',
      u: 'Superior',
      l2: 'Inferior 2',
    }),
  },
};

export const FOUNDATIONS_UPPER_CONTENT: Record<Locale, PresetCopy> = {
  en: {
    name: 'Metri Foundations: Upper body',
    description: LEAD_UPPER,
    facts: EN.facts,
    more: {
      who: 'Beginners who want more work for the upper body: there are no reps in reserve to judge.',
      needs: EN.more.needs,
      runs: [
        'Phase 1 (weeks 1–4): the same full body as Foundations.',
        'Phase 2 (weeks 5–8): sides A, B and C, with rows and more back work.',
        'Phase 3 (weeks 9–12): upper, lower and upper every week, mixing fixed sets with 8-6-4 false pyramids.',
        'It moves sets toward the back, shoulders and biceps instead of adding a day. The chest already had plenty. The legs get fewer and still train every week.',
        'Every working set goes to technical failure.',
        'Rest 2 to 3 minutes between sets, 3 on the heavy compounds.',
      ],
    },
    ...phasesAndDays(EN, 'Phase 3 — Upper/Lower/Upper', {
      u1: 'Upper 1',
      l: 'Lower',
      u2: 'Upper 2',
    }),
  },
  es: {
    name: 'Metri Cimientos: Tren superior',
    description: 'Cimientos con más series para espalda, hombros y bíceps desde la semana 5.',
    facts: ES.facts,
    more: {
      who: 'Principiantes que quieren más trabajo de tren superior: no hay repeticiones en reserva que calcular.',
      needs: ES.more.needs,
      runs: [
        'Fase 1 (semanas 1–4): el mismo full body de Cimientos.',
        'Fase 2 (semanas 5–8): caras A, B y C, con remos y más trabajo de espalda.',
        'Fase 3 (semanas 9–12): superior, inferior y superior cada semana, combinando series fijas y falsos piramidales 8-6-4.',
        'Mueve series hacia espalda, hombros y bíceps en lugar de agregar un día. El pecho ya tenía bastantes. Las piernas hacen menos y se siguen entrenando cada semana.',
        'Todas las series efectivas van al fallo técnico.',
        'Descansa de 2 a 3 minutos entre series, 3 en los compuestos pesados.',
      ],
    },
    ...phasesAndDays(ES, 'Fase 3 — Superior/Inferior/Superior', {
      u1: 'Superior 1',
      l: 'Inferior',
      u2: 'Superior 2',
    }),
  },
};
