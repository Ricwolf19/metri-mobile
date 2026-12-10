import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { SettingKeys, settings, storage } from '@/lib/storage';
import { renderWithProviders } from '@/test/render';

import type { OnlineFood } from '../online/types';
import { OnlineFoodResults } from './OnlineFoodResults';

let mockAccount = false;
jest.mock('@/features/auth/auth-context', () => ({
  useAuth: () => ({ hasServerAccount: mockAccount }),
}));
let mockOffline = false;
jest.mock('@/lib/useIsOffline', () => ({ useIsOffline: () => mockOffline }));
const mockCapture = jest.fn();
jest.mock('@/lib/telemetry', () => ({ captureError: (e: unknown) => mockCapture(e) }));
const mockOff = jest.fn<(q: string) => Promise<OnlineFood[]>>();
const mockFs = jest.fn<(q: string) => Promise<OnlineFood[]>>();
jest.mock('../online/client', () => ({
  searchOff: (q: string) => mockOff(q),
  searchFatSecret: (q: string) => mockFs(q),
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
  per100: { kcal: 118, proteinG: 10, carbsG: 6, fatG: 6, fiberG: 0 },
  servingG: 150,
};
const BIG_MAC: OnlineFood = {
  source: 'fatsecret',
  ref: '6779',
  name: 'Big Mac',
  brand: "McDonald's",
  restaurant: true,
  amount: { grams: null, text: '1 sandwich' },
  kcal: 590,
  per100: null,
  servingG: null,
};

const unavailable = () => Object.assign(new Error('unavailable'), { name: 'OnlineUnavailable' });

const props = (query: string) => ({
  query,
  onPick: jest.fn(),
  saving: null,
  onLearnMore: jest.fn(),
  onCreateAccount: jest.fn(),
});

beforeEach(() => {
  settings.setLocale('en');
  storage.remove(SettingKeys.onlineFoodSearch);
  mockAccount = false;
  mockOffline = false;
  jest.clearAllMocks();
  mockOff.mockResolvedValue([YOGURT]);
  mockFs.mockResolvedValue([BIG_MAC]);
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

  it('says it is offline instead of searching', async () => {
    storage.set(SettingKeys.onlineFoodSearch, true);
    mockOffline = true;
    await renderWithProviders(<OnlineFoodResults {...props('leche')} />);
    expect(screen.getByText(/You’re offline/)).toBeTruthy();
    expect(mockOff).not.toHaveBeenCalled();
  });

  // Local lifters never reach metri's server: Open Food Facts only, and a line on the account.
  it('searches Open Food Facts for a local lifter, never FatSecret', async () => {
    storage.set(SettingKeys.onlineFoodSearch, true);
    const p = props('griego');
    await renderWithProviders(<OnlineFoodResults {...p} />);
    const row = await screen.findByRole('button', { name: /Yogur Griego natural/ });
    expect(mockOff).toHaveBeenCalledWith('griego');
    expect(mockFs).not.toHaveBeenCalled();
    expect(screen.getByText('Product data: Open Food Facts contributors (ODbL)')).toBeTruthy();
    expect(screen.getByText(/Create a free account to search restaurants/)).toBeTruthy();
    await fireEvent.press(row);
    expect(p.onPick).toHaveBeenCalledWith(YOGURT);
  });

  it('adds FatSecret’s restaurants for an account holder, credited', async () => {
    storage.set(SettingKeys.onlineFoodSearch, true);
    mockAccount = true;
    await renderWithProviders(<OnlineFoodResults {...props('big mac')} />);
    expect(
      await screen.findByRole('button', { name: /McDonald's · Restaurant, Big Mac, 1 sandwich/ }),
    ).toBeTruthy();
    expect(mockFs).toHaveBeenCalledWith('big mac');
    expect(screen.getByText('Powered by fatsecret Platform API')).toBeTruthy();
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
