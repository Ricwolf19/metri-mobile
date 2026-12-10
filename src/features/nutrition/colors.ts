import type { Meal } from '@/db/schema';
import { tokenHex, tokenRgba } from '@/theme/tokens';

import type { StatusLevel } from './status';

/**
 * Nutrition's series colours, ONE map per kind, from the tokens (`theme/tokens.ts`): a meal
 * keeps its colour from its block on Today to its slice of the week's split, and a macro from
 * its bar on Today to its band in the week's chart. Hue never carries the meaning alone: every
 * swatch sits beside its name.
 */
export const MEAL_TOKEN: Record<Meal, string> = {
  breakfast: '--meal-breakfast',
  lunch: '--meal-lunch',
  dinner: '--meal-dinner',
  snack: '--meal-snack',
  other: '--meal-other',
};

export type Macro = 'protein' | 'carbs' | 'fat';

export const MACRO_TOKEN: Record<Macro, string> = {
  protein: '--macro-protein',
  carbs: '--macro-carbs',
  fat: '--macro-fat',
};

export const WATER_TOKEN = '--water';

/**
 * The STATUS layer's tokens (owner's call, 2026-12-10): a day's calories or a macro against its
 * target (`status.ts`). A separate layer over the series — a ring, a bar's excess, a word — never
 * a series colour, and always beside its words (`StatusTag`).
 */
export const STATUS_TOKEN: Record<StatusLevel, string> = {
  good: '--status-good',
  caution: '--status-caution',
  alert: '--status-alert',
};

export const mealColor = (meal: Meal): string => tokenHex(MEAL_TOKEN[meal]);
export const macroColor = (macro: Macro): string => tokenHex(MACRO_TOKEN[macro]);
export const waterColor = (): string => tokenHex(WATER_TOKEN);
export const statusColor = (level: StatusLevel): string => tokenHex(STATUS_TOKEN[level]);
/** How much of a status colour its wash keeps: faint, under the bar's own fill. */
const WASH_ALPHA = 0.3;
/** A status colour as a faint wash: a bar's shortfall. */
export const statusWash = (level: StatusLevel): string =>
  tokenRgba(STATUS_TOKEN[level], WASH_ALPHA);
