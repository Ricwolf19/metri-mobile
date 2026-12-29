import type { EffortMode } from '@/db/schema';
import type { Locale } from '@/i18n';

import { FOUNDATIONS_CONTENT, METRI_FOUNDATIONS } from './metri-foundations';
import {
  FOUNDATIONS_LOWER_CONTENT,
  FOUNDATIONS_UPPER_CONTENT,
  METRI_FOUNDATIONS_LOWER,
  METRI_FOUNDATIONS_UPPER,
} from './metri-foundations-focus';
import {
  HOME_CONTENT_3,
  HOME_CONTENT_4,
  HOME_CONTENT_5,
  METRI_HOME_3,
  METRI_HOME_4,
  METRI_HOME_5,
} from './metri-home';
import { METRI_PROGRESSION, PROGRESSION_CONTENT } from './metri-progression';
import type { PresetCopy, PresetMore, ProgramSeed } from './types';

export type { PresetMore, ProgramSeed } from './types';

/**
 * Built-in program templates. Ids of retired seeds (pb-2-0, ul-4, fb-3)
 * must never be reused.
 */
export const PROGRAM_SEEDS: ProgramSeed[] = [
  METRI_FOUNDATIONS,
  METRI_FOUNDATIONS_LOWER,
  METRI_FOUNDATIONS_UPPER,
  METRI_PROGRESSION,
  METRI_HOME_3,
  METRI_HOME_4,
  METRI_HOME_5,
];

/**
 * The presets a beginner starts on: every working set to failure, effort in plain
 * words (`PRESET_EFFORT_MODE` 'simple') and sets that open empty until the lifter
 * asks for prefill (`prefillEnabled`). Foundations with its focus versions, and
 * the 3- and 4-day home plans, their beginner versions (owner's call, 2026-12-01).
 */
const BEGINNER_PRESET_IDS: ReadonlySet<string> = new Set([
  METRI_FOUNDATIONS.id,
  METRI_FOUNDATIONS_LOWER.id,
  METRI_FOUNDATIONS_UPPER.id,
  METRI_HOME_3.id,
  METRI_HOME_4.id,
]);

export const isBeginnerPreset = (programId: string | null | undefined): boolean =>
  !!programId && BEGINNER_PRESET_IDS.has(programId);

/**
 * How a preset logs effort until the lifter picks otherwise (`effortModeFor`).
 * Foundations and the beginner home plans (3 and 4 days) send every working set
 * to failure, so they ask in plain words; Progression and the 5-day home plan
 * ramp their main lifts by RIR.
 * Code, not seed: an enrollment stores only the lifter's own pick.
 */
export const PRESET_EFFORT_MODE: Readonly<Partial<Record<string, EffortMode>>> = {
  [METRI_FOUNDATIONS.id]: 'simple',
  [METRI_FOUNDATIONS_LOWER.id]: 'simple',
  [METRI_FOUNDATIONS_UPPER.id]: 'simple',
  [METRI_PROGRESSION.id]: 'rir',
  [METRI_HOME_3.id]: 'simple',
  [METRI_HOME_4.id]: 'simple',
  [METRI_HOME_5.id]: 'rir',
};

/** The presets built for dumbbells, a bench, a pull-up bar and bands: the Train tab
 * lists them on their own, and their program screen links the home guide and a gym. */
const HOME_PRESET_IDS: ReadonlySet<string> = new Set([
  METRI_HOME_3.id,
  METRI_HOME_4.id,
  METRI_HOME_5.id,
]);

export const isHomePreset = (programId: string): boolean => HOME_PRESET_IDS.has(programId);

const PRESET_IDS: ReadonlySet<string> = new Set(PROGRAM_SEEDS.map((p) => p.id));

/** A built-in template (any of `PROGRAM_SEEDS`), on every install, as opposed to a program the
 * lifter made or imported: the program screen shows a preset under this id whether it runs or
 * not (an enrollment copies the tree, never the program row). */
export const isPresetProgram = (programId: string): boolean => PRESET_IDS.has(programId);

/**
 * The routine orders that make ONE phase with the routine at `orderIndex` of
 * preset `programId`, when the preset builds that phase out of several
 * routines (`RoutineSeed.phase`); null when the routine is a phase of its own,
 * or the program is no preset. Order is how a copy finds its phase: an
 * enrolled copy keeps its template's `program_id` and `order_index`, while its
 * ids are random (or `${enrollment}:${template}` where the seed rebuilt a
 * phase). Foundations' phase 3 sits on orders 3 and up in every layout it has
 * shipped — one routine (r3) until seed v12, two 2-week ones (r3a, r3b) until
 * v17, a routine per week (r3w1…r3w4) since — so a copy of any of them reads
 * as the one phase it is.
 */
export const presetPhaseOrders = (programId: string, orderIndex: number): number[] | null => {
  const seed = PROGRAM_SEEDS.find((p) => p.id === programId);
  const phase = seed?.routines.find((r) => r.orderIndex === orderIndex)?.phase;
  if (!seed || phase == null) return null;
  return seed.routines.filter((r) => r.phase === phase).map((r) => r.orderIndex);
};

/** Bilingual display copy for the preset templates, keyed by template id.
 * Templates keep an EN base in SQLite; the UI resolves through this, and
 * enrolling writes the resolved strings into the user's copy. */
const PRESET_CONTENT: Record<string, Record<Locale, PresetCopy>> = {
  [METRI_FOUNDATIONS.id]: FOUNDATIONS_CONTENT,
  [METRI_FOUNDATIONS_LOWER.id]: FOUNDATIONS_LOWER_CONTENT,
  [METRI_FOUNDATIONS_UPPER.id]: FOUNDATIONS_UPPER_CONTENT,
  [METRI_PROGRESSION.id]: PROGRESSION_CONTENT,
  [METRI_HOME_3.id]: HOME_CONTENT_3,
  [METRI_HOME_4.id]: HOME_CONTENT_4,
  [METRI_HOME_5.id]: HOME_CONTENT_5,
};

/** Localized name/description for a preset template program (null for others). */
export const presetProgramCopy = (
  programId: string,
  locale: Locale,
): { name: string; description: string } | null => {
  const c = PRESET_CONTENT[programId]?.[locale];
  return c ? { name: c.name, description: c.description } : null;
};

/** What a preset says beyond its lead: the key facts and the parts shown on demand. */
export const presetProgramAbout = (
  programId: string,
  locale: Locale,
): { facts: string[]; more: PresetMore } | null => {
  const c = PRESET_CONTENT[programId]?.[locale];
  return c ? { facts: c.facts, more: c.more } : null;
};

/** Localized routine name for a preset template routine (deterministic ids:
 * routine id = `${programId}-${slug}`). Falls back to the stored name. */
export const presetRoutineName = (
  programId: string,
  routineId: string,
  fallback: string,
  locale: Locale,
): string => {
  const slug = routineId.startsWith(`${programId}-`) ? routineId.slice(programId.length + 1) : null;
  return (slug && PRESET_CONTENT[programId]?.[locale]?.routines[slug]) || fallback;
};

/** Localized day name (day id = `${routineId}-${daySlug}`). */
export const presetDayName = (
  programId: string,
  routineId: string,
  dayId: string,
  fallback: string,
  locale: Locale,
): string => {
  if (!routineId.startsWith(`${programId}-`) || !dayId.startsWith(`${routineId}-`)) {
    return fallback;
  }
  const routineSlug = routineId.slice(programId.length + 1);
  const daySlug = dayId.slice(routineId.length + 1);
  return PRESET_CONTENT[programId]?.[locale]?.days[`${routineSlug}.${daySlug}`] || fallback;
};
