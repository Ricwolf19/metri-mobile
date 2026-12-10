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
    ['en', 'Online features (optional)', /only the words you search/i],
    ['es', 'Funciones en línea (opcionales)', /solo las palabras que buscas/i],
  ] as const)(
    '%s: names what each service receives, and the off state',
    (locale, heading, words) => {
      const text = getLegal(locale);
      expect(text).toContain(`### ${heading}`);
      expect(text).toMatch(words);
      expect(text).toContain('Open Food Facts');
      expect(text).toContain('FatSecret');
      expect(text).toContain('metrifitness.com');
      expect(text).toContain('[Powered by fatsecret Platform API](https://platform.fatsecret.com)');
    },
  );

  it('says the same as the consent sheet on what is sent', () => {
    expect(en['online.foodSearch.sendsWords']).toMatch(/^Only the words you search/);
    expect(es['online.foodSearch.sendsWords']).toMatch(/^Solo las palabras que buscas/);
  });
});
