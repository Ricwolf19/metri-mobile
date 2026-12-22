import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { SettingKeys, settings, storage } from '@/lib/storage';
import { renderWithProviders } from '@/test/render';

import type { OnlineFood } from '../online/types';
import { OnlineFoodResults } from './OnlineFoodResults';

let mockOffline = false;
jest.mock('@/lib/useIsOffline', () => ({ useIsOffline: () => mockOffline }));
const mockCapture = jest.fn();
jest.mock('@/lib/telemetry', () => ({ captureError: (e: unknown) => mockCapture(e) }));
const mockOff = jest.fn<(q: string) => Promise<OnlineFood[]>>();
const mockUsda = jest.fn<(q: string) => Promise<OnlineFood[]>>();
jest.mock('../online/client', () => ({
  searchOff: (q: string) => mockOff(q),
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
  mockOffline = false;
  jest.clearAllMocks();
  mockOff.mockResolvedValue([YOGURT]);
  mockUsda.mockResolvedValue([CHOBANI]);
});

// The answers are kept per query for the app's run: each test searches words of its own.
describe('OnlineFoodResults', () => {
  it('invites to the consent sheet until the lifter decides, asking nothing', async () => {
    const p = props('yogur');
    await renderWithProviders(<OnlineFoodResults {...p} />);
    await fireEvent.press(screen.getByRole('button', { name: 'See how it works' }));
    expect(p.onLearnMore).toHaveBeenCalledTimes(1);
    expect(mockOff).not.toHaveBeenCalled();
  });

  it('says nothing and asks nothing once turned off', async () => {
    storage.set(SettingKeys.onlineFoodSearch, false);
    await renderWithProviders(<OnlineFoodResults {...props('yogurt')} />);
    expect(screen.queryByText('See how it works')).toBeNull();
    expect(screen.queryByText('Online')).toBeNull();
    expect(mockOff).not.toHaveBeenCalled();
  });

  // Owner's request, 2026-12-21: on the Online filter every state says what it is.
  it('alone on its filter, says how to turn it on once turned off, asking nothing', async () => {
    storage.set(SettingKeys.onlineFoodSearch, false);
    const p = props('yogurt');
    await renderWithProviders(<OnlineFoodResults {...p} alone />);
    expect(screen.getByText('Online search is off')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Turn it on' }));
    expect(p.onLearnMore).toHaveBeenCalledTimes(1);
    expect(mockOff).not.toHaveBeenCalled();
  });

  it('alone, says why nothing shows: a word too short, or no connection', async () => {
    storage.set(SettingKeys.onlineFoodSearch, true);
    const { rerender } = await renderWithProviders(<OnlineFoodResults {...props('ya')} alone />);
    expect(screen.getByText('Type at least 3 letters to search online.')).toBeTruthy();
    mockOffline = true;
    await rerender(<OnlineFoodResults {...props('yakult')} alone />);
    expect(screen.getByText(/^You’re offline, so nothing can be searched online/)).toBeTruthy();
    expect(mockOff).not.toHaveBeenCalled();
  });

  it('says it is offline instead of searching', async () => {
    storage.set(SettingKeys.onlineFoodSearch, true);
    mockOffline = true;
    await renderWithProviders(<OnlineFoodResults {...props('leche')} />);
    expect(screen.getByText(/You’re offline/)).toBeTruthy();
    expect(mockOff).not.toHaveBeenCalled();
  });

  // Owner's decision, 2026-12-21: USDA through metrifitness.com is for every lifter, with or
  // without an account — the search reads no account at all, and asks no one to make one.
  it('searches Open Food Facts and USDA for any lifter, credited, offering no account', async () => {
    storage.set(SettingKeys.onlineFoodSearch, true);
    const p = props('griego');
    await renderWithProviders(<OnlineFoodResults {...p} />);
    const row = await screen.findByRole('button', { name: /Yogur Griego natural/ });
    expect(mockOff).toHaveBeenCalledWith('griego');
    await waitFor(() => expect(mockUsda).toHaveBeenCalledWith('griego'));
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
    expect(screen.getByText('Foods and brands')).toBeTruthy();
    expect(screen.getByText('Food data: USDA FoodData Central')).toBeTruthy();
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
    mockUsda.mockRejectedValue(unavailable());
    await renderWithProviders(<OnlineFoodResults {...props('avena')} />);
    await waitFor(() =>
      expect(screen.getByText('Can’t search USDA FoodData Central right now.')).toBeTruthy(),
    );
    expect(mockCapture).not.toHaveBeenCalled();
  });

  // Our own proxy answering outside its contract (a plain 500) is a surprise: reported.
  it('reports a failure that is not an expected answer', async () => {
    storage.set(SettingKeys.onlineFoodSearch, true);
    const surprise = Object.assign(new Error('500'), { name: 'UnexpectedStatus' });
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
    mockOff.mockRejectedValue(unavailable());
    await renderWithProviders(<OnlineFoodResults {...props('tortilla')} />);
    await waitFor(() =>
      expect(screen.getByText('Can’t search Open Food Facts right now.')).toBeTruthy(),
    );
    expect(mockCapture).not.toHaveBeenCalled();
  });

  // A query left before it answered and typed again: its cancelled request writes nothing, so
  // waiting on it left "Searching…" up for good.
  it('asks again for a query typed again before its cancelled request settled', async () => {
    storage.set(SettingKeys.onlineFoodSearch, true);
    // The first ask is cancelled by the next word and never settles.
    mockOff.mockReturnValueOnce(new Promise<OnlineFood[]>(() => {}));
    const { rerender } = await renderWithProviders(<OnlineFoodResults {...props('queso')} />);
    await waitFor(() => expect(mockOff).toHaveBeenCalledWith('queso'));
    await rerender(<OnlineFoodResults {...props('quesos')} />);
    await waitFor(() => expect(mockOff).toHaveBeenCalledWith('quesos'));

    await rerender(<OnlineFoodResults {...props('queso')} />);
    expect(await screen.findByRole('button', { name: /Yogur Griego natural/ })).toBeTruthy();
    expect(mockOff.mock.calls.filter(([q]) => q === 'queso')).toHaveLength(2);
  });
});
