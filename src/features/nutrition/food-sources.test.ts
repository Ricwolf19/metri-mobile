import { describe, expect, it } from 'vitest';

import { catalogOnly, resultSource } from './food-sources';
import type { Food } from './foods';

const food = (id: string, source: Food['source']) => ({ id, source }) as Food;

// Owner's request, 2026-12-21: the search's sources, explicit and quick to filter.
describe("the food search's sources", () => {
  it("reads the lifter's own foods as theirs, the shipped ones as the catalogue", () => {
    expect(resultSource(food('f-1', 'custom'))).toBe('mine');
    expect(resultSource(food('rice', 'catalog'))).toBe('catalog');
    // A bundled packaged product a barcode finds ships with the app too.
    expect(resultSource(food('off:750', 'packaged'))).toBe('catalog');
  });

  it("keeps the catalogue's foods in the list's order, filtered once per list", () => {
    const list = [food('a', 'catalog'), food('mine', 'custom'), food('b', 'packaged')];
    const kept = catalogOnly(list);
    expect(kept.map((f) => f.id)).toEqual(['a', 'b']);
    expect(catalogOnly(list)).toBe(kept);
  });
});
