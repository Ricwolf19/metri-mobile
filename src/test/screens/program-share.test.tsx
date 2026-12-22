import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, screen } from '@testing-library/react-native';

import ProgramDetail from '@/app/training/program/[id]';
import ShareProgram from '@/app/training/program/share/[id]';
import { settings } from '@/lib/storage';
import { renderWithProviders } from '@/test/render';

// Screens live in `src/app`, where Expo Router would read a test file as a route: their
// tests sit here. Only what the pages read is stubbed — the program row, the lifter, the
// enrollment — and no database is opened.
type MockProgram = { id: string; name: string; description: string; isCustom: boolean };
type MockEnrollment = { id: string; programId: string; effortMode: null };
const mockState: {
  program: MockProgram | null;
  enrollments: MockEnrollment[];
  /** Ended runs that can be continued (`resumableEnrollmentsQuery`). */
  resumables: { enrollment: MockEnrollment; programName: string }[];
} = { program: null, enrollments: [], resumables: [] };
const mockPush = jest.fn();
const mockResume = jest.fn();
const mockDismissTo = jest.fn();

jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default,
);
// A screen rendered here is the one in focus: its focus effect runs as a plain effect.
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  return {
    ...jest.requireActual<object>('expo-router'),
    useFocusEffect: (effect: () => void | (() => void)) => useEffect(effect, [effect]),
    useLocalSearchParams: () => ({ id: mockState.program?.id ?? 'gone' }),
    useNavigation: () => ({ addListener: () => () => {} }),
    useRouter: () => ({ back: () => {}, push: mockPush, dismissTo: mockDismissTo }),
  };
});
jest.mock('expo-keep-awake', () => ({ useKeepAwake: () => {} }));
// Sentry's import starts a timer that outlives the run.
jest.mock('@/lib/telemetry', () => ({ captureError: () => {} }));
jest.mock('@/db/client', () => ({ db: {}, sqlite: {} }));
jest.mock('@/lib/crypto', () => ({ randomId: () => 'id' }));
jest.mock('@/db/useLiveQuery', () => ({
  useLiveQuery: (query: unknown) => ({
    data: query === 'resumables' ? mockState.resumables : mockState.enrollments,
  }),
}));
jest.mock('@/features/training/resume.repo', () => ({
  resumableEnrollmentsQuery: () => 'resumables',
  resumePlace: () => 'Phase 2 · Week 5 of 12',
}));
jest.mock('@/features/training/useResumeProgram', () => ({
  useResumeProgram: () => ({ resuming: false, onShow: () => {}, resume: mockResume }),
}));
jest.mock('@/features/auth/auth-context', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
jest.mock('@/features/training/programs.repo', () => ({
  getProgram: () => mockState.program,
  getProgramTree: () => ({ routines: [] }),
}));
jest.mock('@/features/training/enroll', () => ({
  activeEnrollmentQuery: () => null,
  setEffortMode: () => {},
}));
jest.mock('@/features/training/authoring.repo', () => ({ deleteProgramTree: () => true }));
jest.mock('@/features/training/components/ProgramQuickView', () => ({
  ProgramQuickView: () => null,
}));
jest.mock('@/features/training/injuries/useInjuryLocks', () => ({
  useInjuryLocks: () => ({ active: [], lockOf: () => null }),
}));
jest.mock('@/features/print/usePdfActions', () => ({
  usePdfActions: () => ({ open: () => {}, overlay: null }),
}));
jest.mock('@/components/ui', () => ({
  ...jest.requireActual<object>('@/components/ui'),
  useDialog: () => ({ show: () => {} }),
}));

const PRESET: MockProgram = {
  id: 'metri-foundations',
  name: 'Foundations',
  description: '',
  isCustom: false,
};
const CUSTOM: MockProgram = { id: 'p-mine', name: 'My split', description: '', isCustom: true };

describe('sharing a program by QR', () => {
  beforeEach(() => {
    settings.setLocale('en');
    mockState.program = null;
    mockState.enrollments = [];
    mockState.resumables = [];
    jest.clearAllMocks();
  });

  // Owner's call, 2026-12-01: every install has the presets, so there is nothing to send.
  it('offers no Share on a preset', async () => {
    mockState.program = PRESET;
    await renderWithProviders(<ProgramDetail />);
    expect(screen.getByRole('button', { name: 'Print / PDF' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Share by QR' })).toBeNull();
  });

  // The screen shows the lifter's enrolled copy under the preset's own id: still a preset.
  it('offers no Share on a preset the lifter is enrolled in', async () => {
    mockState.program = PRESET;
    mockState.enrollments = [{ id: 'up1', programId: PRESET.id, effortMode: null }];
    await renderWithProviders(<ProgramDetail />);
    expect(screen.getByRole('button', { name: 'Print / PDF' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Share by QR' })).toBeNull();
  });

  it('offers Share on the lifter’s own program', async () => {
    mockState.program = CUSTOM;
    await renderWithProviders(<ProgramDetail />);
    await fireEvent.press(screen.getByRole('button', { name: 'Share by QR' }));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/training/program/share/[id]',
      params: { id: CUSTOM.id },
    });
  });

  // Owner's request, 2026-12-21: an ended run is picked up where it was left.
  it('offers to continue an ended run where it stood, and to start it over', async () => {
    mockState.program = CUSTOM;
    const ended = { id: 'up-old', programId: CUSTOM.id, effortMode: null };
    mockState.resumables = [{ enrollment: ended, programName: CUSTOM.name }];
    await renderWithProviders(<ProgramDetail />);
    expect(screen.getByText(/You ended this program at Phase 2 · Week 5 of 12/)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Continue where you left off' }));
    expect(mockResume).toHaveBeenCalledWith(ended, expect.any(Function));
    await fireEvent.press(screen.getByRole('button', { name: 'Start it over' }));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/training/start/[id]',
      params: { id: CUSTOM.id },
    });
  });

  it('offers no Continue for a program that runs now', async () => {
    mockState.program = CUSTOM;
    const running = { id: 'up-now', programId: CUSTOM.id, effortMode: null };
    mockState.enrollments = [running];
    mockState.resumables = [{ enrollment: { ...running, id: 'up-old' }, programName: CUSTOM.name }];
    await renderWithProviders(<ProgramDetail />);
    expect(screen.queryByRole('button', { name: 'Continue where you left off' })).toBeNull();
  });

  // A deep link to a preset's share screen leaves for the program instead of drawing codes.
  it('leaves a preset’s share screen for the program', async () => {
    mockState.program = PRESET;
    await renderWithProviders(<ShareProgram />);
    expect(mockDismissTo).toHaveBeenCalledWith({
      pathname: '/training/program/[id]',
      params: { id: PRESET.id },
    });
    expect(screen.queryByRole('image')).toBeNull();
  });
});
