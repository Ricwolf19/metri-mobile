import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, screen } from '@testing-library/react-native';

import StartProgram from '@/app/training/start/[id]';
import { DialogProvider } from '@/components/ui';
import { settings, storage } from '@/lib/storage';
import { renderWithProviders } from '@/test/render';

jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default,
);
let mockId = 'metri-foundations';
let mockFocus: string | undefined;
const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  ...jest.requireActual<object>('expo-router'),
  Redirect: () => null,
  useFocusEffect: () => {},
  useLocalSearchParams: () => ({ id: mockId, focus: mockFocus }),
  useNavigation: () => ({ addListener: () => () => {} }),
  useRouter: () => ({ back: () => {}, push: mockPush, dismissTo: () => {} }),
}));
jest.mock('@/lib/telemetry', () => ({ captureError: () => {} }));
jest.mock('@/lib/announce', () => ({ announce: () => {} }));
jest.mock('@/db/client', () => ({ db: { transaction: (run: () => void) => run() }, sqlite: {} }));
let mockRunning: { id: string; programId: string }[] = [];
jest.mock('@/db/useLiveQuery', () => ({ useLiveQuery: () => ({ data: mockRunning }) }));
jest.mock('@/features/auth/auth-context', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
jest.mock('@/features/training/programs.repo', () => ({
  getProgram: (id: string) => ({ id, name: id }),
  getProgramTree: () => [],
}));
// A program ready to start: what the structure and the days need is `schedule.test.ts`'s.
jest.mock('@/features/training/schedule', () => ({
  ...jest.requireActual<object>('@/features/training/schedule'),
  validateProgramForStart: () => [],
  splitCounts: () => [],
  scheduleFromPicks: () => [],
  isScheduleComplete: () => true,
}));
const mockEnroll = jest.fn();
jest.mock('@/features/training/enroll', () => ({
  StartValidationError: class extends Error {},
  abandonEnrollment: () => {},
  activeEnrollmentQuery: () => 'active',
  enrollInProgram: (...args: unknown[]) => mockEnroll(...args),
}));
// The overlay's frame never comes under Jest: the work runs on the press.
jest.mock('@/lib/useBlockingTask', () => ({
  useBlockingTask: () => ({
    busy: null,
    start: (_: string, work: () => unknown) => work(),
    onShow: () => {},
  }),
}));
jest.mock('@/components/ui', () => ({
  ...jest.requireActual<object>('@/components/ui'),
  useToast: () => ({ success: () => {}, error: () => {}, info: () => {} }),
}));

const TRAINED = {
  place: 'gym',
  days: '4',
  trained: 'year',
  pause: 'none',
  lifts: 'some',
  reserve: 'roughly',
};
const render = () =>
  renderWithProviders(
    <DialogProvider>
      <StartProgram />
    </DialogProvider>,
  );
const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));

// Owner: before a ready-made plan starts, whether it is for the lifter's level. Advice, never a gate.
describe('starting a program', () => {
  beforeEach(() => {
    storage.clearAll();
    settings.setLocale('en');
    jest.clearAllMocks();
    mockId = 'metri-foundations';
    mockFocus = 'balanced';
    mockRunning = [];
  });

  it('offers the level check once, and starts all the same', async () => {
    const first = await render();
    await press('Start program');
    expect(screen.getByRole('header', { name: 'Is this plan for your level?' })).toBeTruthy();
    expect(mockEnroll).not.toHaveBeenCalled();
    await press('Start this one');
    expect(mockEnroll).toHaveBeenCalledTimes(1);
    await first.unmount();

    await render();
    await press('Start program');
    expect(screen.queryByRole('header', { name: 'Is this plan for your level?' })).toBeNull();
    expect(mockEnroll).toHaveBeenCalledTimes(2);
  });

  it('opens the check from the popup, starting nothing', async () => {
    await render();
    await press('Start program');
    await press('Find my plan');
    expect(mockPush).toHaveBeenCalledWith('/training/fit');
    expect(mockEnroll).not.toHaveBeenCalled();
  });

  it('names the plan the answers point at, and says nothing for the one that fits', async () => {
    settings.setProgramFit(TRAINED);
    const other = await render();
    await press('Start program');
    expect(
      screen.getByRole('header', { name: 'Metri Progression may fit you better' }),
    ).toBeTruthy();
    expect(mockEnroll).not.toHaveBeenCalled();
    await other.unmount();

    mockId = 'metri-progression';
    await render();
    await press('Start program');
    expect(mockEnroll).toHaveBeenCalledTimes(1);
  });

  // They already chose it: the answers may point elsewhere and it still starts over.
  it('asks nothing when the running plan starts over', async () => {
    settings.setProgramFit(TRAINED);
    mockRunning = [{ id: 'up1', programId: 'metri-foundations' }];
    await render();
    await press('Start program');
    expect(mockEnroll).toHaveBeenCalledTimes(1);
  });

  // Owner, 2026-12-28: a preference, asked by name, with nothing chosen for the lifter.
  it('waits for a focus, then starts that version', async () => {
    settings.setProgramFit({ ...TRAINED, reserve: 'no' });
    mockFocus = undefined;
    await render();
    for (const name of ['Balanced', 'Lower body', 'Upper body'])
      expect(screen.getByRole('radio', { name })).not.toBeChecked();
    expect(screen.getByRole('button', { name: 'Start program' })).toBeDisabled();

    await fireEvent.press(screen.getByRole('radio', { name: 'Upper body' }));
    expect(screen.getByText('Metri Foundations: Upper body')).toBeTruthy();
    await press('Start program');
    expect(mockEnroll).toHaveBeenCalledWith('u1', 'metri-foundations-upper', [], 'en');
  });

  it('opens on the version picked on the card, which can still be changed', async () => {
    settings.setProgramFit({ ...TRAINED, reserve: 'no' });
    mockId = 'metri-foundations-lower';
    mockFocus = undefined;
    await render();
    expect(screen.getByRole('radio', { name: 'Lower body' })).toBeChecked();
    await fireEvent.press(screen.getByRole('radio', { name: 'Balanced' }));
    await press('Start program');
    expect(mockEnroll).toHaveBeenCalledWith('u1', 'metri-foundations', [], 'en');
  });

  it('asks for no focus on a plan that comes in one version', async () => {
    mockId = 'metri-progression';
    mockFocus = undefined;
    await render();
    expect(screen.queryByRole('radio')).toBeNull();
  });

  it("asks nothing about the lifter's own program", async () => {
    mockId = 'my-own';
    await render();
    await press('Start program');
    expect(mockEnroll).toHaveBeenCalledTimes(1);
  });
});
