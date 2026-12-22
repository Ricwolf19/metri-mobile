import { describe, expect, it } from 'vitest';

import { en } from '@/i18n/en';
import { es } from '@/i18n/es';

import { getLegal } from './content';

/**
 * Privacy claims are code (root AGENTS.md): the policy names every service the opt-in online
 * food search reaches and says what it sends, in both languages, as its consent sheet does
 * (`features/online/features.ts`).
 */
describe('the privacy policy and the online features', () => {
  it.each([
    [
      'en',
      'Online features (optional)',
      /only the words you search/i,
      '[Food data: USDA FoodData Central](https://fdc.nal.usda.gov)',
    ],
    [
      'es',
      'Funciones en línea (opcionales)',
      /solo las palabras que buscas/i,
      '[Datos de alimentos: USDA FoodData Central](https://fdc.nal.usda.gov)',
    ],
  ] as const)(
    '%s: names what each service receives, and the off state',
    (locale, heading, words, credit) => {
      const text = getLegal(locale);
      expect(text).toContain(`### ${heading}`);
      expect(text).toMatch(words);
      expect(text).toContain('Open Food Facts');
      expect(text).toContain('metrifitness.com');
      expect(text).toContain('USDA FoodData Central');
      expect(text).toContain(credit);
      expect(text).not.toContain('platform.fatsecret.com');
    },
  );

  // metrifitness.com's "Online features in the app (optional)", paragraphs 2 and 3, word for
  // word (the web repo's lib/legal/content.ts): a sentence from each, and the hourly count.
  it.each([
    [
      'en',
      'Nothing of your search is kept with your account or your identity, and the words are never logged. Without an account, the app never reaches our server to search.',
      'under an irreversible form of the address (a hash) and never beside the words.',
    ],
    [
      'es',
      'Nada de tu búsqueda se guarda con tu cuenta ni con tu identidad, y las palabras nunca se registran. Sin cuenta, la app nunca llega a nuestro servidor para buscar.',
      'bajo una forma irreversible de la dirección (un hash) y nunca junto a las palabras.',
    ],
  ] as const)('%s: carries the web’s paragraphs as the web words them', (locale, kept, hash) => {
    const text = getLegal(locale);
    expect(text).toContain(kept);
    expect(text).toContain(hash);
  });

  it('says the same as the consent sheet on what is sent', () => {
    expect(en['online.foodSearch.sendsWords']).toMatch(/^Only the words you search/);
    expect(es['online.foodSearch.sendsWords']).toMatch(/^Solo las palabras que buscas/);
    expect(en['online.foodSearch.sendsUsda']).toMatch(/No account data/);
    expect(es['online.foodSearch.sendsUsda']).toMatch(/No va ningún dato de tu cuenta/);
    expect(en['online.foodSearch.sendsUsda']).toMatch(/the words are never logged/);
    expect(es['online.foodSearch.sendsUsda']).toMatch(/las palabras nunca se registran/);
  });

  it('credits USDA in the same words as the search results', () => {
    expect(getLegal('en')).toContain(`[${en['foodOnline.usdaCredit']}]`);
    expect(getLegal('es')).toContain(`[${es['foodOnline.usdaCredit']}]`);
  });
});

/**
 * Photos and clips leave the phone only when the lifter sends them (root AGENTS.md "Privacy
 * claims are code"): the Metrics timeline's zip is one of those ways, said in both languages
 * (owner's request, 2026-12-21).
 */
describe('the privacy policy and the progress photos', () => {
  it.each([
    ['en', /never in a data export unless you turn them on/, /Include progress photos/],
    [
      'es',
      /nunca van en una exportación de datos a menos que tú las actives/,
      /Incluir fotos de progreso/,
    ],
  ] as const)(
    '%s: names the timeline zip as a way out, and only when switched on',
    (locale, off, on) => {
      const text = getLegal(locale);
      expect(text).toMatch(off);
      expect(text).toMatch(on);
    },
  );

  it('names the switch as the sheet does', () => {
    expect(en['metricsData.photos']).toBe('Include progress photos');
    expect(es['metricsData.photos']).toBe('Incluir fotos de progreso');
  });
});
