import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, screen } from '@testing-library/react-native';

import MediaViewer from '@/app/progress/[id]';
import type { ProgressCheckin, ProgressPhoto, ProgressPose } from '@/db/schema';
import { groupCheckins, type CheckinEntry } from '@/features/photos/checkins';
import { settings } from '@/lib/storage';
import { renderWithProviders } from '@/test/render';

// The photo viewer, with only what it reads stubbed: the lifter, the progress log and the
// lock. Screens live in `src/app`, where Expo Router would read a test file as a route.
const mockDismissTo = jest.fn();
const mockReplace = jest.fn();
const mockPush = jest.fn();
let mockId = 'gone';
let mockEntries: CheckinEntry[] = [];

jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default,
);
// A screen rendered here is the one in focus: its focus effect runs as a plain effect.
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  return {
    ...jest.requireActual<object>('expo-router'),
    Redirect: ({ href }: { href: string }) => {
      mockReplace(href);
      return null;
    },
    useFocusEffect: (effect: () => void | (() => void)) => useEffect(effect, [effect]),
    useLocalSearchParams: () => ({ id: mockId }),
    useNavigation: () => ({ addListener: () => () => {} }),
    useRouter: () => ({ back: () => {}, push: mockPush, dismissTo: mockDismissTo }),
  };
});
jest.mock('@/lib/telemetry', () => ({ captureError: () => {} }));
jest.mock('@/components/ui', () => ({
  ...jest.requireActual<object>('@/components/ui'),
  useToast: () => ({ success: jest.fn(), error: jest.fn(), info: jest.fn() }),
}));
jest.mock('@/db/client', () => ({ db: {}, sqlite: {} }));
jest.mock('@/features/auth/auth-context', () => ({
  useAuth: () => ({ user: { id: 'u1', sex: null } }),
}));
jest.mock('@/features/photos/useProgressLog', () => ({
  useProgressLog: () => ({ entries: mockEntries }),
}));
jest.mock('@/features/app-lock/LockGate', () => ({
  LockGate: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('@/features/photos/components/ClipPlayer', () => ({ ClipPlayer: () => null }));
// The repo, the media module and the picker bind the camera's and the video player's native
// modules at import.
jest.mock('@/features/photos/photos.repo', () => ({
  addMedia: () => Promise.resolve({}),
  deleteMedia: () => {},
  setMediaPose: () => {},
}));
jest.mock('@/features/photos/capture', () => ({
  pickPhotoFromLibrary: () => Promise.resolve(null),
}));
jest.mock('@/features/photos/media', () => ({ mediaUri: () => '' }));

describe('the photo viewer', () => {
  beforeEach(() => {
    settings.setLocale('en');
    jest.clearAllMocks();
    mockId = 'gone';
    mockEntries = [];
  });

  // A photo gone from elsewhere (its check-in deleted, a stale link) goes back DOWN to the
  // timeline: a `<Redirect>` replaced and stacked a second timeline over the first.
  it('leaves for the timeline already in the stack when its photo is gone', async () => {
    await renderWithProviders(<MediaViewer />);
    expect(mockDismissTo).toHaveBeenCalledWith('/progress');
    expect(mockReplace).not.toHaveBeenCalled();
  });

  // Owner's request, 2026-12-21: a check-in's photos browsed by pose, in place.
  it('shows another pose of the check-in in place', async () => {
    mockId = 'p1';
    mockEntries = log(photo('p1', 'front'), photo('p2', 'back'));
    await renderWithProviders(<MediaViewer />);
    expect(selected('Show Front')).toBe(true);
    await fireEvent.press(screen.getByRole('button', { name: 'Show Back' }));
    expect(selected('Show Back')).toBe(true);
    expect(selected('Show Front')).toBe(false);
    expect(mockPush).not.toHaveBeenCalled();
  });

  // A retake replaces the row under the viewer: it follows the pose to the new photo, where it
  // used to find its photo gone and leave for the timeline.
  it('follows a retaken pose to its new photo instead of leaving', async () => {
    mockId = 'p1';
    mockEntries = log(photo('p1', 'front'), photo('p2', 'back'));
    await renderWithProviders(<MediaViewer />);
    await fireEvent.press(screen.getByRole('button', { name: 'Retake this pose' }));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/progress/capture',
      params: { checkin: 'c1', pose: 'front' },
    });
    mockEntries = log(photo('p9', 'front'), photo('p2', 'back'));
    await screen.rerender(<MediaViewer />);
    expect(mockDismissTo).not.toHaveBeenCalled();
    expect(selected('Show Front')).toBe(true);
  });

  it('names the moment each photo was taken', async () => {
    settings.setClockFormat('24');
    mockId = 'p1';
    mockEntries = log(photo('p1', 'front'));
    await renderWithProviders(<MediaViewer />);
    expect(screen.getByText(/· 08:30$/)).toBeTruthy();
  });
});

const checkin: ProgressCheckin = {
  id: 'c1',
  userId: 'u1',
  date: '2026-11-03',
  note: null,
  createdAt: new Date(2026, 10, 3, 8),
  updatedAt: new Date(2026, 10, 3, 8),
};
const photo = (id: string, pose: ProgressPose): ProgressPhoto => ({
  id,
  userId: 'u1',
  uri: `${id}.jpg`,
  thumbUri: `${id}_thumb.jpg`,
  takenAt: new Date(2026, 10, 3, 8, 30),
  weightKg: null,
  note: null,
  checkinId: 'c1',
  kind: 'photo',
  pose,
  width: 1620,
  height: 2160,
  durationMs: null,
  byteSize: 600_000,
  align: null,
  createdAt: new Date(),
});
const log = (...photos: ProgressPhoto[]) => groupCheckins([checkin], photos);
const selected = (name: string) =>
  screen.getByRole('button', { name }).props.accessibilityState?.selected === true;
