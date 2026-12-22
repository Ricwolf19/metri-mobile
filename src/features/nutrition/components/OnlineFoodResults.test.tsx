import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { SettingKeys, settings, storage } from '@/lib/storage';
import { renderWithProviders } from '@/test/render';

import type { OnlineFood } from '../online/types';
import { OnlineFoodResults } from './OnlineFoodResults';

let mockLibraryline = false;
jest.mock('@/lib/useIsOffline', () => ({ useIsOffline: () => mockLibraryline }));
const mockCapture = jest.fn();
jest.mock('@/lib/telemetry', () => ({ captureError: (e: unknown) => mockCapture(e) }));
const mockLibrary = jest.fn<(q: string) => Promise<OnlineFood[]>>();
const mockUsda = jest.fn<(q: string) => Promise<OnlineFood[]>>();
jest.mock('../online/client', () => ({
  searchLibrary: (q: string) => mockLibrary(q),
  searchUsda: (q: string) => mockUsda(q),
  isQuietFailure: (e: unknown) => e instanceof Error && e.name === 'OnlineUnavailable',
}));

const YOGURT: OnlineFood = {
  source: 'off',
  ref: '7502209113275',
  name: 'Yogur Griego natural',
  brand: 'onei',
  restaurant: false,
  amount: { grams: 150, text: null },
  kcal: 177,
  macros: { proteinG: 15, carbsG: 9, fatG: 9 },
  per100: { kcal: 118, proteinG: 10, carbsG: 6, fatG: 6, fiberG: 0 },
  servingG: 150,
};
const EGG: OnlineFood = {
  source: 'usda',
  ref: 'egg-whole',
  phoneId: 'egg-whole',
  name: 'Huevo entero',
  brand: null,
  restaurant: false,
  amount: { grams: 100, text: null },
  kcal: 143,
  macros: { proteinG: 12.6, carbsG: 0.7, fatG: 9.5 },
  per100: { kcal: 143, proteinG: 12.6, carbsG: 0.7, fatG: 9.5, fiberG: 0 },
  servingG: null,
};
const CHOBANI: OnlineFood = {
  source: 'usda',
  ref: '2038865',
  name: 'Greek yogurt',
  brand: 'Chobani',
  restaurant: false,
  amount: { grams: 150, text: '1 container' },
  kcal: 120,
  macros: { proteinG: 13, carbsG: 16.1, fatG: 0 },
  per100: null,
  servingG: null,
};

const unavailable = () => Object.assign(new Error('unavailable'), { name: 'OnlineUnavailable' });

const props = (query: string) => ({
  query,
  onPick: jest.fn(),
  saving: null,
  onLearnMore: jest.fn(),
});

beforeEach(() => {
  settings.setLocale('en');
  storage.remove(SettingKeys.onlineFoodSearch);
  mockLibraryline = false;
  jest.clearAllMocks();
  mockLibrary.mockResolvedValue([EGG, YOGURT]);
  mockUsda.mockResolvedValue([CHOBANI]);
});

// The answers are kept per query for the app's run: each test searches words of its own.
describe('OnlineFoodResults', () => {
  it('invites to the consent sheet until the lifter decides, asking nothing', async () => {
    const p = props('yogur');
    await renderWithProviders(<OnlineFoodResults {...p} />);
    await fireEvent.press(screen.getByRole('button', { name: 'See how it works' }));
    expect(p.onLearnMore).toHaveBeenCalledTimes(1);
    expect(mockLibrary).not.toHaveBeenCalled();
  });

  it('says nothing and asks nothing once turned off', async () => {
    storage.set(SettingKeys.onlineFoodSearch, false);
    await renderWithProviders(<OnlineFoodResults {...props('yogurt')} />);
    expect(screen.queryByText('See how it works')).toBeNull();
    expect(screen.queryByText('Online')).toBeNull();
    expect(mockLibrary).not.toHaveBeenCalled();
  });

  // Owner's request, 2026-12-21: on the Online filter every state says what it is.
  it('alone on its filter, says how to turn it on once turned off, asking nothing', async () => {
    storage.set(SettingKeys.onlineFoodSearch, false);
    const p = props('yogurt');
    await renderWithProviders(<OnlineFoodResults {...p} alone />);
    expect(screen.getByText('Online search is off')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Turn it on' }));
    expect(p.onLearnMore).toHaveBeenCalledTimes(1);
    expect(mockLibrary).not.toHaveBeenCalled();
  });

  it('alone, says why nothing shows: a word too short, or no connection', async () => {
    storage.set(SettingKeys.onlineFoodSearch, true);
    const { rerender } = await renderWithProviders(<OnlineFoodResults {...props('ya')} alone />);
    expect(screen.getByText('Type at least 3 letters to search online.')).toBeTruthy();
    mockLibraryline = true;
    await rerender(<OnlineFoodResults {...props('yakult')} alone />);
    expect(screen.getByText(/^You’re offline, so nothing can be searched online/)).toBeTruthy();
    expect(mockLibrary).not.toHaveBeenCalled();
  });

  it('says it is offline instead of searching', async () => {
    storage.set(SettingKeys.onlineFoodSearch, true);
    mockLibraryline = true;
    await renderWithProviders(<OnlineFoodResults {...props('leche')} />);
    expect(screen.getByText(/You’re offline/)).toBeTruthy();
    expect(mockLibrary).not.toHaveBeenCalled();
  });

  // For every lifter, with or without an account (owner): the search reads no account at all, and
  // asks no one to make one.
  it('searches the food library and USDA for any lifter, credited, offering no account', async () => {
    storage.set(SettingKeys.onlineFoodSearch, true);
    const p = props('griego');
    await renderWithProviders(<OnlineFoodResults {...p} />);
    const row = await screen.findByRole('button', { name: /Yogur Griego natural/ });
    expect(mockLibrary).toHaveBeenCalledWith('griego');
    await waitFor(() => expect(mockUsda).toHaveBeenCalledWith('griego'));
    expect(screen.getByRole('button', { name: /Huevo entero, 100 g, 143 kcal/ })).toBeTruthy();
    expect(screen.getByText('Product data: Open Food Facts contributors (ODbL)')).toBeTruthy();
    expect(screen.queryByText(/account/i)).toBeNull();
    await fireEvent.press(row);
    expect(p.onPick).toHaveBeenCalledWith(YOGURT);
  });

  it('adds USDA’s foods and brands, credited', async () => {
    storage.set(SettingKeys.onlineFoodSearch, true);
    await renderWithProviders(<OnlineFoodResults {...props('chobani')} />);
    expect(
      await screen.findByRole('button', {
        name: /Chobani, Greek yogurt, 1 container, 120 kcal, P 13 · C 16 · F 0/,
      }),
    ).toBeTruthy();
    expect(mockUsda).toHaveBeenCalledWith('chobani');
    expect(screen.getByText('More foods and brands')).toBeTruthy();
    // The library's foods and USDA's own search, each under its results.
    expect(screen.getAllByText('Food data: USDA FoodData Central')).toHaveLength(2);
  });

  // USDA may leave a hit's macro out: unknown, shown as unknown, never as a 0.
  it('shows a macro the hit leaves out as unknown, never 0', async () => {
    storage.set(SettingKeys.onlineFoodSearch, true);
    mockUsda.mockResolvedValue([{ ...CHOBANI, macros: { proteinG: 13, carbsG: null, fatG: 0 } }]);
    await renderWithProviders(<OnlineFoodResults {...props('skyr')} />);
    expect(
      await screen.findByRole('button', { name: /120 kcal, P 13 · C unknown · F 0, Online/ }),
    ).toBeTruthy();
    expect(screen.getByText('P 13 · C — · F 0')).toBeTruthy();
  });

  // A 429 (its Retry-After honoured in the client) or a 503 is an answer, never a report.
  it('says USDA is unavailable when the proxy refuses, and reports nothing', async () => {
    storage.set(SettingKeys.onlineFoodSearch, true);
    mockLibrary.mockResolvedValue([]);
    mockUsda.mockRejectedValue(unavailable());
    await renderWithProviders(<OnlineFoodResults {...props('avena')} />);
    await waitFor(() =>
      expect(screen.getByText('Can’t search USDA FoodData Central right now.')).toBeTruthy(),
    );
    expect(mockCapture).not.toHaveBeenCalled();
  });

  // The library answered: a line about the other source would only be noise over the results.
  it('keeps USDA quiet when it is down and the library has something to pick', async () => {
    storage.set(SettingKeys.onlineFoodSearch, true);
    mockUsda.mockRejectedValue(unavailable());
    await renderWithProviders(<OnlineFoodResults {...props('huevo')} />);
    expect(await screen.findByRole('button', { name: /Huevo entero/ })).toBeTruthy();
    await waitFor(() => expect(mockUsda).toHaveBeenCalledWith('huevo'));
    expect(screen.queryByText(/^Can’t search/)).toBeNull();
  });

  it('leaves out the foods the built-in list already shows above, never the products', async () => {
    storage.set(SettingKeys.onlineFoodSearch, true);
    storage.set(SettingKeys.builtInFoods, true);
    await renderWithProviders(<OnlineFoodResults {...props('huevos')} />);
    expect(await screen.findByRole('button', { name: /Yogur Griego natural/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Huevo entero/ })).toBeNull();
  });

  it('never says nothing was found when the built-in list above shows it', async () => {
    storage.set(SettingKeys.onlineFoodSearch, true);
    storage.set(SettingKeys.builtInFoods, true);
    mockLibrary.mockResolvedValue([EGG]);
    await renderWithProviders(<OnlineFoodResults {...props('huevo cocido')} />);
    expect(await screen.findByRole('button', { name: /Chobani/ })).toBeTruthy();
    expect(screen.queryByText(/^Nothing found/)).toBeNull();
  });

  // Our own proxy answering outside its contract (a plain 500) is a surprise: reported.
  it('reports a failure that is not an expected answer', async () => {
    storage.set(SettingKeys.onlineFoodSearch, true);
    const surprise = Object.assign(new Error('500'), { name: 'UnexpectedStatus' });
    mockLibrary.mockResolvedValue([]);
    mockUsda.mockRejectedValue(surprise);
    await renderWithProviders(<OnlineFoodResults {...props('lentejas')} />);
    await waitFor(() =>
      expect(screen.getByText('Can’t search USDA FoodData Central right now.')).toBeTruthy(),
    );
    expect(mockCapture).toHaveBeenCalledWith(surprise);
  });

  // A refusal or no signal is an answer: a quiet line, never a report.
  it('says a source is unavailable when it fails, and reports nothing expected', async () => {
    storage.set(SettingKeys.onlineFoodSearch, true);
    mockLibrary.mockRejectedValue(unavailable());
    await renderWithProviders(<OnlineFoodResults {...props('tortilla')} />);
    await waitFor(() =>
      expect(screen.getByText('Can’t search metrifitness.com right now.')).toBeTruthy(),
    );
    expect(mockCapture).not.toHaveBeenCalled();
  });

  // A query left before it answered and typed again: its cancelled request writes nothing, so
  // waiting on it left "Searching…" up for good.
  it('asks again for a query typed again before its cancelled request settled', async () => {
    storage.set(SettingKeys.onlineFoodSearch, true);
    // The first ask is cancelled by the next word and never settles.
    mockLibrary.mockReturnValueOnce(new Promise<OnlineFood[]>(() => {}));
    const { rerender } = await renderWithProviders(<OnlineFoodResults {...props('queso')} />);
    await waitFor(() => expect(mockLibrary).toHaveBeenCalledWith('queso'));
    await rerender(<OnlineFoodResults {...props('quesos')} />);
    await waitFor(() => expect(mockLibrary).toHaveBeenCalledWith('quesos'));

    await rerender(<OnlineFoodResults {...props('queso')} />);
    expect(await screen.findByRole('button', { name: /Yogur Griego natural/ })).toBeTruthy();
    expect(mockLibrary.mock.calls.filter(([q]) => q === 'queso')).toHaveLength(2);
  });
});
