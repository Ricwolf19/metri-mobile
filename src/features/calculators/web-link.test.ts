import { describe, expect, it, vi } from 'vitest';

// `@/lib/env` reads `expo-constants`, which needs the React Native globals.
vi.mock('expo-constants', () => ({ default: { expoConfig: { extra: {} } } }));

const { WEB_URL } = await import('@/lib/env');
const bodyConfigs = await import('./configs/body');
const cardioConfigs = await import('./configs/cardio');
const energyConfigs = await import('./configs/energy');
const strengthConfigs = await import('./configs/strength');
const unitConfigs = await import('./configs/units');
const { initialCalcValues } = await import('./prefill');
const { valuesIn } = await import('./measures');
const { CALC_IDS } = await import('./types');
const { CALC_WEB_PATHS, calcSearch, calcShareUrl, calcWebLabel, calcWebUrl } =
  await import('./web-link');

type Config = import('./types').CalcConfig;

const CONFIGS = new Map<string, Config>(
  [bodyConfigs, cardioConfigs, energyConfigs, strengthConfigs, unitConfigs]
    .flatMap((m) => Object.values(m) as Config[])
    .map((c) => [c.id, c]),
);
const config = (id: string): Config => {
  const c = CONFIGS.get(id);
  if (!c) throw new Error(`no config ${id}`);
  return c;
};

/**
 * The web's param names, copied from metrifitness.com's `lib/calculators/configs`
 * (its `readValues` reads a field by its `name`): a rename on either side
 * breaks every shared link, so it fails here first.
 */
const WEB_PARAMS: Record<string, string[]> = {
  onerm: ['weight', 'reps', 'formula'],
  tdee: ['sex', 'age', 'height', 'weight', 'bodyFat', 'activity', 'formula'],
  macros: ['calories', 'weight', 'goal', 'bodyFat'],
  bodyfat: ['sex', 'height', 'neck', 'waist', 'hip'],
  bmi: ['height', 'weight'],
  ffmi: ['sex', 'weight', 'height', 'bodyFat'],
  water: ['weight', 'activity'],
  plates: ['target', 'bar', 'rack'],
  idealweight: ['sex', 'height'],
  deficit: ['current', 'goal', 'rate'],
  protein: ['weight', 'goal'],
  leanmass: ['sex', 'weight', 'height', 'bodyFat'],
  heartrate: ['age', 'resting'],
  whtr: ['waist', 'height'],
  wilks: ['sex', 'bodyweight', 'total'],
  calsburned: ['activity', 'weight', 'minutes'],
  lbkg: ['value', 'direction'],
  units: ['value', 'from', 'to'],
};

const KG = { body: 'kg', equipment: 'kg' } as const;

/** What the screen hands the link: the defaults as the maths reads them (`valuesIn`), the
 * plate rack's unpicked unit resolved to the gym's. */
const opening = (c: Config) => valuesIn(c, initialCalcValues(c, null, KG), KG);

const paramNames = (search: string) => search.split('&').map((p) => p.split('=')[0]);

describe("a calculator's link to metrifitness.com", () => {
  it('carries every field under the web’s own name, in its order', () => {
    expect(Object.keys(WEB_PARAMS).sort()).toEqual([...CALC_IDS].sort());
    for (const id of CALC_IDS) {
      const c = config(id);
      expect(c.fields.map((f) => f.name)).toEqual(WEB_PARAMS[id]);
      expect(paramNames(calcSearch(c, opening(c)))).toEqual(WEB_PARAMS[id]);
    }
  });

  it("opens the web's calculator page in the app's language, on the same inputs", () => {
    const onerm = config('onerm');
    const values = { weight: 100, reps: 5, formula: 'brzycki' };
    expect(calcWebUrl(onerm, values, 'en')).toBe(
      `${WEB_URL}/tools/1rm-calculator?weight=100&reps=5&formula=brzycki`,
    );
    expect(calcWebUrl(onerm, values, 'es')).toBe(
      `${WEB_URL}/es/herramientas/calculadora-1rm?weight=100&reps=5&formula=brzycki`,
    );
  });

  it("shares the web's result page: /s/<id>, the locale first, then the fields", () => {
    const tdee = config('tdee');
    const values = opening(tdee);
    expect(calcShareUrl(tdee, values, 'es')).toBe(
      `${WEB_URL}/s/tdee?locale=es&sex=male&age=30&height=180&weight=80&bodyFat=18&activity=moderate&formula=mifflin`,
    );
  });

  it('writes kg and cm whatever the lifter reads, to four decimals at most', () => {
    // 180 lb typed in the app is held as kg; the web turns it back to 180 lb.
    const bmi = config('bmi');
    const url = calcWebUrl(bmi, { height: 182.88, weight: 81.64662309 }, 'en');
    expect(url).toBe(`${WEB_URL}/tools/bmi-calculator?height=182.88&weight=81.6466`);
  });

  it('leaves out a value it does not hold (the web reads its default there)', () => {
    const onerm = config('onerm');
    expect(calcSearch(onerm, { weight: 100, reps: Number.NaN, formula: '' })).toBe('weight=100');
  });

  it('has a page for every calculator in both languages, and prints it without a scheme', () => {
    for (const id of CALC_IDS) {
      expect(CALC_WEB_PATHS[id].en).toMatch(/^\/tools\//);
      expect(CALC_WEB_PATHS[id].es).toMatch(/^\/es\/herramientas\//);
    }
    expect(calcWebLabel('lbkg', 'es')).toBe(
      'metrifitness.com/es/herramientas/conversor-libras-kilos',
    );
  });
});
