import type { Locale } from '@/i18n';
import { WEB_URL } from '@/lib/env';

import type { CalcConfig, CalcId, CalcValues } from './types';

/**
 * A calculator's result as a metrifitness.com link (owner's call, 2026-12-03: share
 * it, and open it on the web, compatible with the site). The contract is the
 * web's own (`lib/calculators/share.ts` and `components/calculators/ShareDialog.tsx`
 * there): every field rides as a flat param under ITS OWN NAME — the same
 * names as the app's configs (`parity.test.ts`) — in the config's order, in kg
 * and cm whatever unit either side shows (the web converts at its fields, as
 * the app does), a select by its option's value. Unknown params are never read
 * there and a missing or empty one falls back to the field's default; a URL
 * that carries any field is a state the web's prefill never overwrites.
 * @see docs/calculators.md "Share result and the web link".
 */

/** metrifitness.com's page for each calculator in each language: its `ROUTES` (`lib/i18n/routes.ts`), 1:1. */
export const CALC_WEB_PATHS: Record<CalcId, Record<Locale, string>> = {
  onerm: { en: '/tools/1rm-calculator', es: '/es/herramientas/calculadora-1rm' },
  tdee: { en: '/tools/tdee-calculator', es: '/es/herramientas/calculadora-tdee' },
  macros: { en: '/tools/macro-calculator', es: '/es/herramientas/calculadora-macros' },
  bodyfat: {
    en: '/tools/body-fat-calculator',
    es: '/es/herramientas/calculadora-grasa-corporal',
  },
  bmi: { en: '/tools/bmi-calculator', es: '/es/herramientas/calculadora-imc' },
  ffmi: { en: '/tools/ffmi-calculator', es: '/es/herramientas/calculadora-ffmi' },
  water: { en: '/tools/water-intake-calculator', es: '/es/herramientas/calculadora-agua' },
  plates: { en: '/tools/plate-calculator', es: '/es/herramientas/calculadora-discos' },
  idealweight: {
    en: '/tools/ideal-weight-calculator',
    es: '/es/herramientas/calculadora-peso-ideal',
  },
  deficit: {
    en: '/tools/calorie-deficit-calculator',
    es: '/es/herramientas/calculadora-deficit-calorico',
  },
  protein: { en: '/tools/protein-calculator', es: '/es/herramientas/calculadora-proteina' },
  leanmass: {
    en: '/tools/lean-body-mass-calculator',
    es: '/es/herramientas/calculadora-masa-magra',
  },
  heartrate: {
    en: '/tools/heart-rate-zone-calculator',
    es: '/es/herramientas/calculadora-zonas-frecuencia-cardiaca',
  },
  whtr: {
    en: '/tools/waist-to-height-ratio-calculator',
    es: '/es/herramientas/calculadora-cintura-altura',
  },
  wilks: { en: '/tools/wilks-dots-calculator', es: '/es/herramientas/calculadora-wilks-dots' },
  calsburned: {
    en: '/tools/calories-burned-calculator',
    es: '/es/herramientas/calculadora-calorias-quemadas',
  },
  lbkg: { en: '/tools/lb-to-kg-converter', es: '/es/herramientas/conversor-libras-kilos' },
  units: { en: '/tools/unit-converter', es: '/es/herramientas/conversor-de-unidades' },
};

/**
 * A held value as the URL writes it: a number to four decimals at most (a
 * pound typed in the app is a long kilogram, and 81.6466 kg reads back as the
 * same 180 lb), a select's option as it is.
 */
const paramValue = (v: number | string): string =>
  typeof v === 'number' ? String(Number(v.toFixed(4))) : v;

/**
 * The query string the web's calculator reads back (`buildSearch` there, set A
 * only: the app has no compare mode). Built by hand, not with
 * `URLSearchParams`, whose React Native polyfill is not the browser's.
 */
export const calcSearch = (config: CalcConfig, values: CalcValues): string =>
  config.fields
    .flatMap((f) => {
      const v = values[f.name];
      if (v === undefined || v === '' || (typeof v === 'number' && !Number.isFinite(v))) return [];
      return [`${encodeURIComponent(f.name)}=${encodeURIComponent(paramValue(v))}`];
    })
    .join('&');

/** The web calculator itself, opened on these inputs ("Open on the web"). */
export const calcWebUrl = (config: CalcConfig, values: CalcValues, locale: Locale): string => {
  const search = calcSearch(config, values);
  return `${WEB_URL}${CALC_WEB_PATHS[config.id][locale]}${search ? `?${search}` : ''}`;
};

/**
 * The link to share with someone: the web's share page (`/s/<id>`), which
 * shows the result in the language it was made in, carries its card for a
 * chat's preview and opens the calculator on the same inputs.
 */
export const calcShareUrl = (config: CalcConfig, values: CalcValues, locale: Locale): string => {
  const search = calcSearch(config, values);
  return `${WEB_URL}/s/${config.id}?locale=${locale}${search ? `&${search}` : ''}`;
};

/** The page as a card prints it: no scheme, no query ("metrifitness.com/tools/1rm-calculator"). */
export const calcWebLabel = (id: CalcId, locale: Locale): string =>
  `${WEB_URL.replace(/^https?:\/\//, '')}${CALC_WEB_PATHS[id][locale]}`;
