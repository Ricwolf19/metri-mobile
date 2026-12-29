import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, screen } from '@testing-library/react-native';

import ProgramDetail from '@/app/training/program/[id]';
import { DialogProvider } from '@/components/ui';
import { settings } from '@/lib/storage';
import { renderWithProviders } from '@/test/render';

jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default,
);
const mockState: {
  params: { id: string; focus?: string };
  running: { id: string; programId: string }[];
} = { params: { id: 'metri-foundations' }, running: [] };
const mockPush = jest.fn();
const mockSetParams = jest.fn();
// A screen rendered here is the one in focus: its focus effect runs as a plain effect.
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  return {
    ...jest.requireActual<object>('expo-router'),
    Redirect: () => null,
    useFocusEffect: (effect: () => void | (() => void)) => useEffect(effect, [effect]),
    useLocalSearchParams: () => mockState.params,
    useNavigation: () => ({ addListener: () => () => {} }),
    useRouter: () => ({ back: () => {}, push: mockPush, setParams: mockSetParams }),
  };
});
jest.mock('@/lib/telemetry', () => ({ captureError: () => {} }));
jest.mock('@/lib/announce', () => ({ announce: () => {} }));
jest.mock('@/db/client', () => ({ db: {}, sqlite: {} }));
jest.mock('@/db/useLiveQuery', () => ({
  useLiveQuery: (query: unknown) => ({ data: query === 'active' ? mockState.running : [] }),
}));
jest.mock('@/features/auth/auth-context', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
jest.mock('@/features/training/enroll', () => ({
  activeEnrollmentQuery: () => 'active',
  setEffortMode: () => {},
}));
jest.mock('@/features/training/resume.repo', () => ({
  resumableEnrollmentsQuery: () => 'ended',
  resumePlace: () => '',
}));
jest.mock('@/features/training/useResumeProgram', () => ({
  useResumeProgram: () => ({ resuming: false, onShow: () => {}, resume: () => {} }),
}));
jest.mock('@/features/training/useSuggestionSetting', () => ({
  useSuggestionSetting: () => ({ offered: false, enabled: false, setEnabled: () => {} }),
}));
jest.mock('@/features/training/authoring.repo', () => ({ deleteProgramTree: () => true }));
jest.mock('@/features/training/injuries/adapt.repo', () => ({ exerciseIdsOn: () => [] }));
jest.mock('@/features/training/injuries/useInjuryLocks', () => ({
  useInjuryLocks: () => ({ active: [], lockOf: () => null }),
}));
jest.mock('@/features/training/components/ProgramQuickView', () => ({
  ProgramQuickView: () => null,
}));
jest.mock('@/features/plan/program-share', () => ({ canShareProgram: () => false }));
jest.mock('@/features/print/program-sheet', () => ({ programSheetHtml: () => '' }));
jest.mock('@/features/print/program-sheet-data', () => ({ programSheetInput: () => null }));
jest.mock('@/features/print/usePdfActions', () => ({
  usePdfActions: () => ({ open: () => {}, overlay: null }),
}));
jest.mock('@/features/training/programs.repo', () => ({
  getProgram: (id: string) => ({ id, name: id, description: '', isCustom: false, userId: null }),
  getProgramTree: () => ({ routines: [] }),
}));

const render = () =>
  renderWithProviders(
    <DialogProvider>
      <ProgramDetail />
    </DialogProvider>,
  );

// Owner, 2026-12-28: a plan's versions are one page, turned by the focus.
describe('the page of a plan with a version per focus', () => {
  beforeEach(() => {
    settings.setLocale('en');
    jest.clearAllMocks();
    mockState.params = { id: 'metri-foundations' };
    mockState.running = [];
  });

  it('marks no focus until one is picked, and turns to the version picked', async () => {
    await render();
    for (const name of ['Balanced', 'Lower body', 'Upper body'])
      expect(screen.getByRole('radio', { name })).not.toBeChecked();
    await fireEvent.press(screen.getByRole('radio', { name: 'Lower body' }));
    expect(mockSetParams).toHaveBeenCalledWith({ id: 'metri-foundations-lower', focus: 'lower' });
  });

  it('starts the version on the page with the pick, so the start does not ask again', async () => {
    mockState.params = { id: 'metri-foundations', focus: 'balanced' };
    await render();
    await fireEvent.press(screen.getByRole('button', { name: 'Start program' }));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/training/start/[id]',
      params: { id: 'metri-foundations', focus: 'balanced' },
    });
  });

  it('marks the version that runs', async () => {
    mockState.running = [{ id: 'up1', programId: 'metri-foundations' }];
    await render();
    expect(screen.getByRole('radio', { name: 'Balanced' })).toBeChecked();
  });
});
