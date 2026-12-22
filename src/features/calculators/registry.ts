import type { ComponentType } from 'react';

import {
  ActivityIcon,
  AppleIcon,
  CalculatorIcon,
  DropletIcon,
  DumbbellIcon,
  EggIcon,
  FlameIcon,
  HeartIcon,
  type IconProps,
  PercentIcon,
  RulerIcon,
  ScaleIcon,
  SwapIcon,
  TapeIcon,
  TrendingDownIcon,
  TrophyIcon,
  ZapIcon,
} from '@/components/icons';

import { bmiConfig, bodyfat, ffmiConfig, idealweight, leanmass, whtr } from './configs/body';
import { heartrate, water } from './configs/cardio';
import { calsburned, deficit, macrosConfig, protein, tdeeConfig } from './configs/energy';
import { onerm, plates, wilks } from './configs/strength';
import { lbkgConfig, unitsConfig } from './configs/units';
import { CALC_CONTENT } from './content';
import type { CalcConfig, CalcId } from './types';

export const CALCULATORS: Record<CalcId, CalcConfig> = {
  onerm,
  tdee: tdeeConfig,
  macros: macrosConfig,
  bodyfat,
  bmi: bmiConfig,
  ffmi: ffmiConfig,
  water,
  plates,
  idealweight,
  deficit,
  protein,
  leanmass,
  heartrate,
  whtr,
  wilks,
  calsburned,
  lbkg: lbkgConfig,
  units: unitsConfig,
};

/**
 * Display metadata for the calculator list (icon per calc; title/subtitle come
 * from CALC_CONTENT[id][locale].h1 / .tagline). Ordered popular-first. The icons
 * are metrifitness.com's (`calcIcons.ts`) except where the web repeats one inside a
 * group: body fat reads as a percentage, the waist as a tape, protein as an egg,
 * a deficit as a trend down, the lb ↔ kg converter as a two-way swap and the
 * unit converter as a kitchen scale (the web's droplets are the water calculator's here).
 */
export type CalcMeta = { id: CalcId; icon: ComponentType<IconProps> };

/**
 * Deep-link from a calculator to its in-app guide (doc slug): the first of the
 * guides metrifitness.com lists under it (`CALC_GUIDES` in its `lib/calculators/guides.ts`).
 * The plate and heart-rate calculators have none there either.
 */
export const CALC_DOC: Partial<Record<CalcId, string>> = {
  tdee: 'bmr-tdee-guide',
  macros: 'macros-calculator-guide',
  protein: 'macros',
  deficit: 'personalizing-your-diet',
  calsburned: 'tdee',
  bodyfat: 'body-fat-guide',
  bmi: 'bmi-healthy-weight',
  ffmi: 'ffmi-guide',
  idealweight: 'bmi-healthy-weight',
  leanmass: 'body-fat-guide',
  whtr: 'bmi-healthy-weight',
  onerm: 'one-rep-max-guide',
  wilks: 'one-rep-max-guide',
  water: 'hydration-calculator-guide',
  lbkg: 'lb-kg-conversion',
  units: 'tracking-food',
};

export const CALC_META: CalcMeta[] = [
  { id: 'tdee', icon: FlameIcon },
  { id: 'macros', icon: AppleIcon },
  { id: 'bmi', icon: RulerIcon },
  { id: 'bodyfat', icon: PercentIcon },
  { id: 'onerm', icon: DumbbellIcon },
  { id: 'idealweight', icon: ScaleIcon },
  { id: 'ffmi', icon: ActivityIcon },
  { id: 'leanmass', icon: DumbbellIcon },
  { id: 'whtr', icon: TapeIcon },
  { id: 'water', icon: DropletIcon },
  { id: 'protein', icon: EggIcon },
  { id: 'deficit', icon: TrendingDownIcon },
  { id: 'calsburned', icon: ZapIcon },
  { id: 'heartrate', icon: HeartIcon },
  { id: 'plates', icon: CalculatorIcon },
  { id: 'wilks', icon: TrophyIcon },
  { id: 'lbkg', icon: SwapIcon },
  { id: 'units', icon: ScaleIcon },
];

/** Short display name: drops the "X calculator" boilerplate the H1s carry. */
export const calcShortTitle = (id: CalcId, locale: 'en' | 'es'): string =>
  CALC_CONTENT[id][locale].h1.replace(/^Calculadora de /i, '').replace(/ calculator$/i, '');
