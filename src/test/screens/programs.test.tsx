import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, screen } from '@testing-library/react-native';

import Programs from '@/app/training/programs';
import { settings } from '@/lib/storage';
import { renderWithProviders } from '@/test/render';

// The catalogue left the Train tab (owner's request, 2026-12-21). Only what the page reads
// is stubbed — the program lists and the running enrollment — and no database is opened.
type MockProgram = {
  id: string;
  name: string;
  description: string | null;
  isCustom: boolean;
  userProgramId: null;
};
const mockState: {
  recommended: MockProgram[];
  own: MockProgram[];
  enrollments: { id: string; programId: string }[];
} = { recommended: [], own: [], enrollments: [] };
const mockPush = jest.fn();

jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default,
);
// A screen rendered here is the one in focus: its focus effect runs as a plain effect.
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  return {
    ...jest.requireActual<object>('expo-router'),
    Redirect: () => null,
    useFocusEffect: (effect: () => void | (() => void)) => useEffect(effect, [effect]),
    useNavigation: () => ({ addListener: () => () => {} }),
    useRouter: () => ({ back: () => {}, push: mockPush }),
  };
});
jest.mock('@/lib/telemetry', () => ({ captureError: () => {} }));
jest.mock('@/db/client', () => ({ db: {}, sqlite: {} }));
jest.mock('@/features/auth/auth-context', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
jest.mock('@/db/useLiveQuery', () => ({
  useLiveQuery: (query: unknown) => ({
    data:
      query === 'recommended'
        ? mockState.recommended
        : query === 'own'
          ? mockState.own
          : mockState.enrollments,
  }),
}));
jest.mock('@/features/training/programs.repo', () => ({
  recommendedProgramsQuery: () => 'recommended',
  ownProgramsQuery: () => 'own',
}));
jest.mock('@/features/training/enroll', () => ({ activeEnrollmentQuery: () => 'enrollments' }));

const mine = (n: number): MockProgram[] =>
  Array.from({ length: n }, (_, i) => ({
    id: `p${i + 1}`,
    name: `Split ${i + 1}`,
    description: i === 0 ? 'Upper and lower' : null,
    isCustom: true,
    userProgramId: null,
  }));
const PRESETS: MockProgram[] = ['metri-foundations', 'metri-home-3'].map((id) => ({
  id,
  name: id,
  description: '',
  isCustom: false,
  userProgramId: null,
}));

describe('the programs catalogue', () => {
  beforeEach(() => {
    settings.setLocale('en');
    mockState.recommended = PRESETS;
    mockState.own = [];
    mockState.enrollments = [];
    jest.clearAllMocks();
  });

  it('lists the ready-made, the home and the lifter’s own programs, the running one left out', async () => {
    mockState.own = mine(2);
    mockState.enrollments = [{ id: 'up1', programId: 'p2' }];
    await renderWithProviders(<Programs />);
    expect(screen.getByText('Start here with a ready-made plan')).toBeTruthy();
    expect(screen.getByText('Train at home')).toBeTruthy();
    expect(screen.getByText('Split 1')).toBeTruthy();
    expect(screen.getByText('Upper and lower')).toBeTruthy();
    expect(screen.queryByText('Split 2')).toBeNull();
    // Few programs read at a glance: no search field.
    expect(screen.queryByPlaceholderText('Search programs')).toBeNull();
    await fireEvent.press(screen.getByText('Split 1'));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/training/program/[id]',
      params: { id: 'p1' },
    });
  });

  // The tab shows the running program: its plan is not offered again here, whichever version runs.
  it('leaves out the plan whose focus version is running', async () => {
    mockState.enrollments = [{ id: 'up1', programId: 'metri-foundations-lower' }];
    await renderWithProviders(<Programs />);
    expect(screen.queryByText('Metri Foundations')).toBeNull();
    expect(screen.getByText('Train at home')).toBeTruthy();
  });

  it('finds a plan by the name of one of its versions', async () => {
    mockState.own = mine(7);
    await renderWithProviders(<Programs />);
    await fireEvent.changeText(screen.getByPlaceholderText('Search programs'), 'lower body');
    expect(screen.getByText('Metri Foundations')).toBeTruthy();
  });

  it('heads a long catalogue with a search that narrows every list', async () => {
    mockState.own = mine(7);
    await renderWithProviders(<Programs />);
    await fireEvent.changeText(screen.getByPlaceholderText('Search programs'), 'split 3');
    expect(screen.getByText('Split 3')).toBeTruthy();
    expect(screen.queryByText('Split 4')).toBeNull();
    expect(screen.queryByText('Start here with a ready-made plan')).toBeNull();

    await fireEvent.changeText(screen.getByPlaceholderText('Search programs'), 'zzz');
    expect(screen.getByText('No program matches “zzz”.')).toBeTruthy();
  });
});
