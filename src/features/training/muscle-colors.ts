import { MISSED } from './adherence-colors';
import { DETRAINED_DAYS, type BalanceStatus } from './muscle-load';
type Theme = { brand: string };

/**
 * Fills for the body map. Same discipline as `adherence-colors.ts`: every
 * colour the map can paint lives here, never inline in a component.
 *
 * Hue alone is not the signal. Red/amber/green is unreadable for the ~8% of
 * men with a red-green deficiency, so each state also differs in **fill
 * density**, and every view pairs the figure with a labelled legend.
 */

/** The adherence calendar's red, reused so "bad" is one colour across the app. */
const OVER = MISSED;
const UNDER = '#f59e0b';

/**
 * Faintest tint of each ramp that still reads ≥ 3:1 against the card it sits
 * on (WCAG non-text contrast): brand reaches it at 40 %, the darker red only
 * at 75 % — a 40 % red was 1.7:1, a state nobody could see.
 */
const RECENCY_MIN_TINT = 0.4;
const FATIGUE_MIN_TINT = 0.75;

/** The figure's outline: ≥ 3:1 on every card surface (the old zinc-600 was 2.4:1). */
export const MAP_OUTLINE = '#71717a';

/** `#rrggbb` + 0–1 opacity → `#rrggbbaa`. Both ramps below fade one hue rather
 * than switching colour, so the scale stays readable without hue perception. */
const withAlpha = (hex: string, alpha: number): string =>
  `${hex}${Math.round(Math.max(0, Math.min(1, alpha)) * 255)
    .toString(16)
    .padStart(2, '0')}`;

/**
 * Muscle with no recorded work in the window — bare, not coloured. Deliberately
 * NOT a surface token: on the near-black page a card-coloured silhouette is
 * invisible, so this is the lightest fill that still reads as "inactive".
 */
export const UNTRAINED_FILL = '#3f3f46';

/**
 * Balance view: below the productive band, inside it, or past it.
 * `optimal` uses brand so "good" reads the same as a trained day elsewhere.
 */
export const balanceFill = (theme: Theme, status: BalanceStatus): string => {
  if (status === 'untrained') return UNTRAINED_FILL;
  if (status === 'low') return UNDER;
  if (status === 'high') return OVER;
  return theme.brand;
};

/**
 * Fatigue view: one hue, ramped by opacity, because fatigue is a continuum
 * rather than a set of categories. `index` is 0–1.
 */
export const fatigueFill = (theme: Theme, index: number): string => {
  if (index <= 0) return UNTRAINED_FILL;
  return withAlpha(OVER, FATIGUE_MIN_TINT + index * (1 - FATIGUE_MIN_TINT));
};

// Pure, so the inbox's rules read it without the colours: defined in `muscle-load.ts`.
export { DETRAINED_DAYS };

/**
 * Strength/recency view: recently trained is brand, then fades toward bare as
 * the muscle goes untouched, and flips to amber once it looks abandoned.
 */
export const recencyFill = (theme: Theme, daysSince: number | null): string => {
  if (daysSince == null) return UNTRAINED_FILL;
  if (daysSince >= DETRAINED_DAYS) return UNDER;
  const freshness = 1 - daysSince / DETRAINED_DAYS;
  return withAlpha(theme.brand, Math.max(RECENCY_MIN_TINT, freshness));
};

/** A helper muscle's tint on an exercise's own figure: half the prime movers' density. */
const HELPER_TINT = 0.5;

/**
 * An exercise's own figure (its finish card, when it has no still): what it
 * trains, the prime movers in the brand and the helpers at half, so the two
 * differ in density as well as hue. Drawn as the card's art beside its name,
 * never read as a measurement, so it carries no legend.
 */
export const exerciseMuscleFill = (theme: Theme, primary: boolean): string =>
  primary ? theme.brand : withAlpha(theme.brand, HELPER_TINT);
