import { fold } from '@/lib/text';

import { EXERCISE_NAMES } from './exercise-content';
import { EXERCISE_SEEDS } from './exercises.seed';

/**
 * Catalog exercises with bundled illustration frames
 * (`assets/exercises/<id>-{1..3}.png` — provenance in ATTRIBUTION.md there).
 * `pullover` and `french-press` ship without frames: the source library has no
 * matching movement, and a wrong-movement visual teaches worse than none. The
 * two-dumbbell `skullcrusher` has its own: the library's `skull-crusher` draws
 * a bar (the barbell variant's), its `dumbbell-skull-crusher` two dumbbells.
 * The same rule covers every catalog VARIANT without its own art: a standing
 * leg curl borrowed the lying curl's frames by name and taught the wrong
 * movement in the gym, so a catalog id either has its own frames or none —
 * the home exercises the library does not draw (the deficit and close-grip
 * push-ups, the floor press, the band-assisted pull-up, the sliding curl, the
 * kettlebell goblet squat) show none, and so do the v22 variants but the
 * glute bridge, the warm-up's own frames (none of the others is drawn).
 */
const VISUAL_IDS = [
  'barbell-back-squat',
  'barbell-bench-press',
  'incline-bench-press',
  'close-grip-bench-press',
  'deadlift',
  'sumo-deadlift',
  'romanian-deadlift',
  'overhead-press',
  'seated-dumbbell-press',
  'lat-pulldown',
  'leg-press',
  'leg-extension',
  'lying-leg-curl',
  'barbell-curl',
  'hammer-curl',
  'barbell-skullcrusher',
  'back-extension',
  'crunch',
  'cable-crunch',
  'standing-calf-raise',
  'machine-chest-press',
  'dumbbell-fly',
  'cable-fly',
  'lateral-raise',
  'cable-lateral-raise',
  'rear-delt-fly',
  'machine-shoulder-press',
  'machine-row',
  'dumbbell-row',
  'seated-cable-row',
  't-bar-row',
  'hack-squat',
  'bulgarian-split-squat',
  'preacher-curl',
  'barbell-spider-curl',
  'incline-dumbbell-curl',
  'tricep-pushdown',
  'overhead-tricep-extension',
  'cable-overhead-extension',
  'dumbbell-kickback',
  'pull-up',
  'goblet-squat',
  'dumbbell-romanian-deadlift',
  'skullcrusher',
  // Home training (seed v19).
  'push-up',
  'decline-push-up',
  'chin-up',
  'negative-pull-up',
  'band-lat-pulldown',
  'band-row',
  'band-face-pull',
  'band-pull-apart',
  'split-squat',
  'front-foot-elevated-split-squat',
  'step-up',
  'single-leg-romanian-deadlift',
  'nordic-hamstring-curl',
  'sissy-squat',
  'kettlebell-swing',
  'hanging-knee-raise',
  // Variants (seed v22): only the bridge, whose frames the warm-up already ships.
  'glute-bridge',
] as const;

export type VisualId = (typeof VISUAL_IDS)[number];

const VISUALS: ReadonlySet<string> = new Set(VISUAL_IDS);
/** The licence of the exercise art (`assets/exercises/ATTRIBUTION.md`); the credit line links here. */
export const CC_BY_SA_URL = 'https://creativecommons.org/licenses/by-sa/4.0/';

/** Catalog ids never fall back to name matching — only custom exercises do. */
const CATALOG_IDS: ReadonlySet<string> = new Set(EXERCISE_SEEDS.map((e) => e.id));

/** "Curl Araña!" → "curl arana" — `fold`, then letters and digits only. */
export const normalize = (s: string): string =>
  fold(s)
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

// Normalized EN+ES catalog names → visual id, so customs can match by name.
const NAME_INDEX: ReadonlyMap<string, VisualId> = (() => {
  const map = new Map<string, VisualId>();
  for (const id of VISUAL_IDS) {
    for (const name of Object.values(EXERCISE_NAMES[id] ?? {})) map.set(normalize(name), id);
  }
  return map;
})();

// Below this, containment matches drift into false positives ("curl", "press").
const MIN_MATCH_LEN = 6;

/**
 * Frames key for an exercise: catalog ids map directly (or to nothing — a
 * variant without its own art shows none); custom exercises reuse a catalog
 * visual when their name matches a catalog name (equality first, then
 * containment either way). No match → null, callers render the generic
 * fallback.
 */
export const visualIdFor = (exercise: { id: string; name: string }): VisualId | null => {
  if (VISUALS.has(exercise.id)) return exercise.id as VisualId;
  if (CATALOG_IDS.has(exercise.id)) return null;
  const q = normalize(exercise.name);
  if (!q) return null;
  const exact = NAME_INDEX.get(q);
  if (exact) return exact;
  for (const [name, id] of NAME_INDEX) {
    if (name.length >= MIN_MATCH_LEN && q.includes(name)) return id;
    if (q.length >= MIN_MATCH_LEN && name.includes(q)) return id;
  }
  return null;
};
