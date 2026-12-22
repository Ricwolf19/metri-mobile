import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, screen } from '@testing-library/react-native';

import type { FoodSource } from '@/db/schema';
import { settings } from '@/lib/storage';
import { renderWithProviders } from '@/test/render';

import { OnlineSourceCredit } from './OnlineSourceCredit';

/** The food's link, as `food_sources` holds it: stored text, whatever source wrote it. */
let mockSource: FoodSource | null = null;
jest.mock('@/db/useLiveQuery', () => ({
  useLiveQuery: () => ({ data: mockSource ? [{ source: mockSource }] : [] }),
}));
jest.mock('../online-foods.repo', () => ({ foodSourceQuery: () => 'food-source' }));
const mockOpen = jest.fn();
jest.mock('@/lib/open-external', () => ({ openExternal: (url: string) => mockOpen(url) }));

beforeEach(() => {
  settings.setLocale('en');
  mockSource = null;
  jest.clearAllMocks();
});

describe('OnlineSourceCredit', () => {
  it('credits USDA on a food saved from its search, linking out', async () => {
    mockSource = 'usda';
    await renderWithProviders(<OnlineSourceCredit userId="u" foodId="f" />);
    await fireEvent.press(screen.getByText('Food data: USDA FoodData Central'));
    expect(mockOpen).toHaveBeenCalledWith('https://fdc.nal.usda.gov');
  });

  // Owner's decision, 2026-12-21: USDA replaced FatSecret, but a food saved from FatSecret before
  // keeps its row and its credit (stored text: add, never rename).
  it('still credits FatSecret on a food saved from it before', async () => {
    mockSource = 'fatsecret';
    await renderWithProviders(<OnlineSourceCredit userId="u" foodId="f" />);
    expect(screen.getByText('Powered by fatsecret Platform API')).toBeTruthy();
    expect(screen.queryByText('Food data: USDA FoodData Central')).toBeNull();
  });

  it('says nothing for a food the lifter made', async () => {
    await renderWithProviders(<OnlineSourceCredit userId="u" foodId="f" />);
    expect(screen.queryByText(/Food data|fatsecret|Open Food Facts/)).toBeNull();
  });
});
