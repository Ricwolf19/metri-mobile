import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, screen } from '@testing-library/react-native';

import Programs from '@/app/training/programs';
import { settings } from '@/lib/storage';
import { renderWithProviders } from '@/test/render';

// The catalogue left the Train tab (owner's request, 2026-12-21). Only what the page reads
// is stubbed — the program lists and the running program — and no database is opened.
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
  running: string | null;
  /** The name the enrollment hook read when it mounted, when the program was renamed since. */
  readAs: string | null;
} = { recommended: [], own: [], running: null, readAs: null };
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
    data: query === 'recommended' ? mockState.recommended : mockState.own,
  }),
}));
jest.mock('@/features/training/programs.repo', () => ({
  recommendedProgramsQuery: () => 'recommended',
  ownProgramsQuery: () => 'own',
}));
jest.mock('@/features/training/useEnrollment', () => ({
  useEnrollment: () => {
    const { recommended, own, running } = mockState;
    // A focus version is in neither list, as in the app: the hook reads it by its id.
    const listed =
      [...recommended, ...own].find((p) => p.id === running) ??
      (running ? { id: running, name: running, isCustom: false } : undefined);
    const program = listed && { ...listed, name: mockState.readAs ?? listed.name };
    return {
      enrollment: program ? { id: 'up1', programId: program.id } : null,
      structure: program ? { program, programWeek: 3, totalWeeks: 12 } : null,
      loaded: true,
    };
  },
}));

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

/** The page's headings and the cards that head no section, top to bottom. */
const LANDMARKS =
  /^(Current program|Your programs|Find your plan|Start here with a ready-made plan|Train at home)$/;
const order = () => screen.getAllByText(LANDMARKS).map((node) => node.props.children as string);

describe('the programs catalogue', () => {
  beforeEach(() => {
    settings.setLocale('en');
    mockState.recommended = PRESETS;
    mockState.own = [];
    mockState.running = null;
    mockState.readAs = null;
    jest.clearAllMocks();
  });

  it('keeps the ready-made plans first while the lifter has no program of their own', async () => {
    await renderWithProviders(<Programs />);
    expect(order()).toEqual([
      'Find your plan',
      'Start here with a ready-made plan',
      'Train at home',
      'Your programs',
    ]);
    expect(screen.getByText('Create your own')).toBeTruthy();
  });

  it('puts the lifter’s own programs before the ready-made ones, none running', async () => {
    mockState.own = mine(2);
    await renderWithProviders(<Programs />);
    expect(order()).toEqual([
      'Your programs',
      'Find your plan',
      'Start here with a ready-made plan',
      'Train at home',
    ]);
    expect(screen.getByText('Upper and lower')).toBeTruthy();
    // Few programs read at a glance: no search field.
    expect(screen.queryByPlaceholderText('Search programs')).toBeNull();
    await fireEvent.press(screen.getByText('Split 1'));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/training/program/[id]',
      params: { id: 'p1' },
    });
  });

  // A version is in no list, since its plan's one card offers it: the page still leads with it.
  it('heads the page with a running focus version, its plan offered nowhere else', async () => {
    mockState.running = 'metri-foundations-lower';
    await renderWithProviders(<Programs />);
    expect(order()).toEqual([
      'Current program',
      'Find your plan',
      'Train at home',
      'Your programs',
    ]);
    expect(screen.queryByText('Metri Foundations')).toBeNull();
    await fireEvent.press(screen.getByText('Metri Foundations: Lower body'));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/training/program/[id]',
      params: { id: 'metri-foundations-lower' },
    });
  });

  it('finds a running version by its own name, never by another version’s', async () => {
    mockState.own = mine(7);
    mockState.running = 'metri-foundations-lower';
    await renderWithProviders(<Programs />);
    const search = screen.getByPlaceholderText('Search programs');
    await fireEvent.changeText(search, 'lower body');
    expect(order()).toEqual(['Current program']);
    await fireEvent.changeText(search, 'upper body');
    expect(screen.queryByText('Current program')).toBeNull();
  });

  it('finds a plan by the name of one of its versions', async () => {
    mockState.own = mine(7);
    await renderWithProviders(<Programs />);
    await fireEvent.changeText(screen.getByPlaceholderText('Search programs'), 'lower body');
    expect(screen.getByText('Metri Foundations')).toBeTruthy();
  });

  it('heads the page with a running program of the lifter’s own, listed once', async () => {
    mockState.own = mine(2);
    mockState.running = 'p2';
    await renderWithProviders(<Programs />);
    expect(order().slice(0, 3)).toEqual(['Current program', 'Your programs', 'Find your plan']);
    expect(screen.getAllByText('Split 2')).toHaveLength(1);
    // Its card says it runs in words, and opens it rather than starting it over.
    expect(screen.getByText('Current · Week 3 of 12')).toBeTruthy();
    expect(screen.queryByLabelText('Start Split 2')).toBeNull();
    await fireEvent.press(screen.getByText('Split 2'));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/training/program/[id]',
      params: { id: 'p2' },
    });
  });

  it('heads the page with a running preset, left out of its own section', async () => {
    mockState.running = 'metri-foundations';
    await renderWithProviders(<Programs />);
    // The only ready-made plan here is the one running, so its section has nothing to show.
    expect(order()).toEqual([
      'Current program',
      'Find your plan',
      'Train at home',
      'Your programs',
    ]);
    expect(screen.getAllByText('Metri Foundations')).toHaveLength(1);
  });

  // The page stays mounted under the editor, and the enrollment hook reads the program once.
  it('names the running program as it is now, after a rename', async () => {
    mockState.own = mine(2);
    mockState.running = 'p2';
    mockState.readAs = 'Old name';
    await renderWithProviders(<Programs />);
    expect(screen.getByText('Split 2')).toBeTruthy();
    expect(screen.queryByText('Old name')).toBeNull();
  });

  // The section would hold only the ways to add one, above the plans a new lifter needs.
  it('keeps the ready-made plans first when the only program of their own is running', async () => {
    mockState.own = mine(1);
    mockState.running = 'p1';
    await renderWithProviders(<Programs />);
    expect(order()).toEqual([
      'Current program',
      'Find your plan',
      'Start here with a ready-made plan',
      'Train at home',
      'Your programs',
    ]);
  });

  it('finds the running program by its name, and hides it when it does not match', async () => {
    mockState.own = mine(7);
    mockState.running = 'p2';
    await renderWithProviders(<Programs />);
    const search = screen.getByPlaceholderText('Search programs');
    await fireEvent.changeText(search, 'split 2');
    expect(order()).toEqual(['Current program']);
    expect(screen.queryByText(/^No program matches/)).toBeNull();
    await fireEvent.changeText(search, 'split 3');
    expect(order()).toEqual(['Your programs']);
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
