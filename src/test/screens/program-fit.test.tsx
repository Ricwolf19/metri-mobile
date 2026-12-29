import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, screen } from '@testing-library/react-native';

import FindPlan from '@/app/training/fit';
import { settings, storage } from '@/lib/storage';
import { renderWithProviders } from '@/test/render';

const mockPush = jest.fn();
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default,
);
jest.mock('expo-router', () => ({
  ...jest.requireActual<object>('expo-router'),
  Redirect: () => null,
  useFocusEffect: () => {},
  useNavigation: () => ({ addListener: () => () => {} }),
  useRouter: () => ({ back: () => {}, push: mockPush }),
}));
jest.mock('@/lib/telemetry', () => ({ captureError: () => {} }));
jest.mock('@/db/client', () => ({ db: {}, sqlite: {} }));
jest.mock('@/features/auth/auth-context', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
jest.mock('@/db/useLiveQuery', () => ({
  useLiveQuery: () => ({
    data: ['metri-foundations', 'metri-progression'].map((id) => ({
      id,
      name: id,
      description: '',
      isCustom: false,
      userProgramId: null,
    })),
  }),
}));
jest.mock('@/features/training/programs.repo', () => ({ recommendedProgramsQuery: () => 'all' }));
const mockAnnounce = jest.fn();
jest.mock('@/lib/announce', () => ({ announce: (m: string) => mockAnnounce(m) }));

const pick = (name: string) => fireEvent.press(screen.getByRole('radio', { name }));

describe('Find your plan', () => {
  beforeEach(() => {
    storage.clearAll();
    settings.setLocale('en');
    jest.clearAllMocks();
  });

  it('gives a level, its reason and a plan once every question is answered, and keeps them', async () => {
    const first = await renderWithProviders(<FindPlan />);
    for (const name of ['A gym', '4', '6 months to 2 years', 'I train now', 'I know the basics'])
      await pick(name);
    expect(screen.queryByText('Your level')).toBeNull();
    await pick('Roughly');
    // The level's own reason: the plan's card says "Intermediate" too.
    expect(screen.getByText(/^You have months of steady work/)).toBeTruthy();
    expect(screen.getByText('Metri Progression')).toBeTruthy();
    expect(mockAnnounce).toHaveBeenCalledWith(
      'Your level: Intermediate. Your plan is below the questions.',
    );
    // What to work on, each with its guide.
    await fireEvent.press(screen.getAllByRole('link', { name: 'Read the guide' })[0]);
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/docs/[id]',
      params: { id: 'lifting-technique' },
    });
    await first.unmount();

    // Back later: the result is there, and an answer changed moves it.
    await renderWithProviders(<FindPlan />);
    expect(screen.getByText(/^You have months of steady work/)).toBeTruthy();
    await pick('Not yet');
    expect(screen.getByText('Metri Foundations')).toBeTruthy();
    // The plan that comes by focus asks for one, with nothing chosen and where to start.
    for (const name of ['Balanced', 'Lower body', 'Upper body'])
      expect(screen.getByRole('radio', { name })).not.toBeChecked();
    expect(screen.getByText(/If you have never trained, start with Balanced\.$/)).toBeTruthy();
  });
});
