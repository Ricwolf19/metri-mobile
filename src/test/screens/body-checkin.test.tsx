import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, screen, within } from '@testing-library/react-native';

import BodyCheckin from '@/app/body/checkin';
import { settings } from '@/lib/storage';
import { renderWithProviders } from '@/test/render';

// Screens live in `src/app`, where Expo Router would read a test file as a route: their
// tests sit here. An empty day for a lifter with nothing saved; nothing is written.
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default,
);
jest.mock('expo-router', () => ({
  ...jest.requireActual<object>('expo-router'),
  useLocalSearchParams: () => ({}),
  useFocusEffect: () => {},
  useNavigation: () => ({ addListener: () => () => {}, isFocused: () => true }),
  useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
}));
// Every read of the day finds what `mockRows` holds: nothing saved, unless a test says so.
let mockRows: object[] = [];
jest.mock('@/db/client', () => {
  const chain: object = new Proxy(() => chain, {
    get: (_target, key) => (key === 'then' ? undefined : key === 'all' ? () => mockRows : chain),
    apply: () => chain,
  });
  return { db: chain, sqlite: {} };
});
jest.mock('@/features/auth/auth-context', () => ({
  useAuth: () => ({
    user: { id: 'u1', sex: 'male', heightCm: 180 },
    updateMyProfile: jest.fn(),
    reload: jest.fn(),
  }),
}));
// A full tape would refresh the energy snapshot (and reach the account's profile sync).
jest.mock('@/features/calculators/energy-snapshot.repo', () => ({ storeEnergySnapshot: () => {} }));
jest.mock('@/components/ui/Sheet', () => jest.requireActual('@/test/sheet-stub'));
jest.mock('@/components/ui', () => ({
  ...jest.requireActual<object>('@/components/ui'),
  useUnsavedGuard: () => ({ leave: (go: () => void) => go() }),
}));

const classes = (node: { props: Record<string, unknown> }): string[] =>
  String(node.props.className ?? '').split(' ');

// Owner's list, 2026-12-03 (point 26): the day's date and its "Change" shared a
// `justify-between` row with nothing to give way, so a long date in Spanish at a large font ran
// into the action, and only the line of text took the tap.
describe('the check-in day', () => {
  beforeEach(() => {
    settings.setLocale('es');
    settings.setUnits('kg');
  });

  it('lets the date give way before the action, on a row a thumb can hit', async () => {
    await renderWithProviders(<BodyCheckin />);
    const row = screen.getByRole('button', { name: /Cambiar/ });
    expect(classes(row)).toEqual(expect.arrayContaining(['min-h-11', 'flex-row', 'items-center']));
    const action = within(row).getByText('Cambiar');
    expect(classes(action)).toContain('shrink-0');
    const [date] = within(row)
      .getAllByText(/.+/)
      .filter((node) => node !== action);
    expect(classes(date)).toEqual(expect.arrayContaining(['min-w-0', 'flex-1']));
  });
});

// Owner's request, 2026-12-21: one check-in, the sites grouped by region, a how-to per site.
describe('the check-in tape', () => {
  beforeEach(() => {
    settings.setLocale('en');
    settings.setUnits('kg');
    mockRows = [];
  });

  it('asks for the same eight sites, under their three regions, with no site picker', async () => {
    await renderWithProviders(<BodyCheckin />);
    for (const region of ['Upper body', 'Waist and hips', 'Legs']) {
      expect(screen.getByRole('header', { name: region })).toBeTruthy();
    }
    for (const site of [
      'Neck',
      'Shoulders',
      'Chest',
      'Right arm',
      'Waist',
      'Hips',
      'Right thigh',
      'Calf',
    ]) {
      expect(screen.getByLabelText(`${site} (cm)`)).toBeTruthy();
    }
    expect(screen.getAllByRole('button', { name: /^How to measure: / })).toHaveLength(8);
    expect(screen.queryByLabelText('Left arm (cm)')).toBeNull();
    expect(screen.queryByText(/Choose which sites/)).toBeNull();
    expect(screen.getByText('Before you start')).toBeTruthy();
  });

  it('opens how to measure a site, in words a lifter can read', async () => {
    await renderWithProviders(<BodyCheckin />);
    await fireEvent.press(screen.getByRole('button', { name: 'How to measure: Waist' }));
    expect(screen.getByText('Where the tape goes')).toBeTruthy();
    expect(screen.getByText('How to stand')).toBeTruthy();
    expect(screen.getByText(/Breathe out normally/)).toBeTruthy();
  });

  // A site the check-in no longer asks for is never dropped from a day that holds it.
  it('still shows a retired site on a day that holds a reading for it', async () => {
    mockRows = [{ id: 'm1', site: 'arm_left', valueCm: 35.5, date: '2026-12-01' }];
    await renderWithProviders(<BodyCheckin />);
    expect(screen.getByLabelText('Left arm (cm)').props.value).toBe('35.5');
    expect(screen.getByText(/No longer part of the check-in/)).toBeTruthy();
  });
});
