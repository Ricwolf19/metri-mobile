import { describe, expect, it } from 'vitest';

import { fold } from './text';

/** `fold` as it was before the ASCII shortcut: every string through NFD. */
const normalised = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

describe('fold', () => {
  it('strips accents and lowers the case', () => {
    expect(fold('Curl Araña')).toBe('curl arana');
    expect(fold('Plátano, MACHO')).toBe('platano, macho');
    expect(fold('Crème brûlée')).toBe('creme brulee');
  });

  // The ASCII shortcut skips the normalisation: it must answer exactly as the full path does.
  it('folds plain ASCII exactly as the normalisation would', () => {
    for (const s of ['Egg, whole', 'TORTILLA-de maiz (2)', 'a/b, c', '', ' 100% ', 'x\ty']) {
      expect(fold(s)).toBe(normalised(s));
    }
  });

  it('folds anything past ASCII through the normalisation', () => {
    for (const s of ['Jalapeño', 'Ñame', 'Café con leche', 'Pingüino', 'Smørrebrød', '½ taza']) {
      expect(fold(s)).toBe(normalised(s));
    }
  });
});
