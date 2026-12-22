import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, screen } from '@testing-library/react-native';

import Capture from '@/app/progress/capture';
import type { ProgressCheckin, ProgressPhoto, ProgressPose } from '@/db/schema';
import { OVERLAY_DEFAULT } from '@/features/photos/capture-flow';
import { groupCheckins } from '@/features/photos/checkins';
import { settings } from '@/lib/storage';
import { renderWithProviders } from '@/test/render';

// The progress camera with its native parts stood in for: a camera view that draws a box, the
// lifter's log from the test, and files that are always there. Screens live in `src/app`, where
// Expo Router would read a test file as a route: their tests sit here.
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default,
);
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  return {
    ...jest.requireActual<object>('expo-router'),
    useFocusEffect: (effect: () => void | (() => void)) => useEffect(effect, [effect]),
    useLocalSearchParams: () => mockParams,
    useNavigation: () => ({ addListener: () => () => {} }),
    useRouter: () => ({ back: () => {}, push: () => {}, replace: () => {} }),
  };
});
jest.mock('expo-camera', () => {
  const { createElement } = jest.requireActual<typeof import('react')>('react');
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    CameraView: () => createElement(View, { testID: 'camera' }),
    useCameraPermissions: () => [{ granted: true, canAskAgain: true }, jest.fn()],
  };
});
// The app's providers above the screen: what the camera asks of them is not this test's subject.
jest.mock('@/components/ui', () => ({
  ...jest.requireActual<object>('@/components/ui'),
  useToast: () => ({ success: jest.fn(), error: jest.fn(), info: jest.fn() }),
}));
jest.mock('expo-keep-awake', () => ({ useKeepAwake: () => {} }));
jest.mock('@/lib/sounds', () => ({ playSound: () => {} }));
jest.mock('@/lib/telemetry', () => ({ captureError: () => {} }));
jest.mock('@/db/client', () => ({ db: {}, sqlite: {} }));
jest.mock('@/features/app-lock/lock', () => ({
  keepUnlockedWhile: (task: () => Promise<unknown>) => task(),
}));
jest.mock('@/features/app-lock/LockGate', () => ({
  LockGate: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('@/features/auth/auth-context', () => ({
  useAuth: () => ({ user: { id: 'u1', sex: null } }),
}));
jest.mock('@/features/photos/components/CaptureClipPreview', () => ({
  CaptureClipPreview: () => null,
}));
// The repo, the media module and the pickers bind native modules at import.
jest.mock('@/features/photos/photos.repo', () => ({
  addMedia: () => Promise.resolve({}),
  getCheckin: (id: string) => ({ id }),
}));
jest.mock('@/features/photos/media', () => ({
  mediaUri: (stored: string) => stored,
  mediaFileExists: () => true,
}));
let mockPicked: { uri: string } | null = null;
jest.mock('@/features/photos/capture', () => ({
  pickPhotoFromLibrary: () =>
    Promise.resolve(
      mockPicked && {
        ...mockPicked,
        assetId: null,
        kind: 'photo',
        durationMs: null,
        fileName: null,
        exif: null,
      },
    ),
  pickClipFromLibrary: () => Promise.resolve(null),
}));

const checkin = (id: string, date: string): ProgressCheckin => ({
  id,
  userId: 'u1',
  date,
  note: null,
  createdAt: new Date(`${date}T08:00:00`),
  updatedAt: new Date(`${date}T08:00:00`),
});
const photo = (id: string, checkinId: string, pose: ProgressPose): ProgressPhoto => ({
  id,
  userId: 'u1',
  uri: `${id}.jpg`,
  thumbUri: `${id}_thumb.jpg`,
  takenAt: new Date(2026, 10, 3, 8),
  weightKg: null,
  note: null,
  checkinId,
  kind: 'photo',
  pose,
  width: 1620,
  height: 2160,
  durationMs: null,
  byteSize: 600_000,
  align: null,
  createdAt: new Date(),
});

// A later check-in holds the back, an earlier one the front.
const mockEntries = groupCheckins(
  [checkin('c2', '2026-11-10'), checkin('c1', '2026-11-03')],
  [photo('p2', 'c2', 'back'), photo('p1', 'c1', 'front')],
);
jest.mock('@/features/photos/useProgressLog', () => ({
  useProgressLog: () => ({ entries: mockEntries }),
}));

// The overlay is decoration, hidden from screen readers: found among the hidden too.
const HIDDEN = { includeHiddenElements: true };
/** The frame is sized from its area's layout, which Jest never runs: given here. */
const layOut = () =>
  fireEvent(screen.getByTestId('capture-area'), 'layout', {
    nativeEvent: { layout: { width: 300, height: 400 } },
  });

describe('the progress camera', () => {
  beforeEach(() => {
    settings.setLocale('en');
    settings.setCaptureOverlay(OVERLAY_DEFAULT);
    mockPicked = null;
  });

  // Owner's request, 2026-12-21: a built-in example of how to stand, not last time's photo.
  it('opens on the pose guide with how to stand, even for a first photo', async () => {
    mockParams = { checkin: 'c1', pose: 'back' };
    await renderWithProviders(<Capture />);
    await layOut();
    expect(screen.getByTestId('pose-guide', HIDDEN)).toBeTruthy();
    expect(screen.getByText(/Back to the camera, feet hip-width apart/)).toBeTruthy();
    expect(screen.getByLabelText('Hide the pose guide')).toBeTruthy();
    expect(screen.getByLabelText('How strongly the pose guide shows')).toBeTruthy();
  });

  // Owner's report, 2026-12-10: the ghost's strength showed over a pose with no earlier photo
  // (a LATER check-in's stood in for "last time").
  it('draws no last photo, and no strength, over a pose with no earlier one', async () => {
    mockParams = { checkin: 'c1', pose: 'back' };
    await renderWithProviders(<Capture />);
    await layOut();
    await fireEvent.press(screen.getByText('Last photo'));
    expect(screen.queryByTestId('pose-guide', HIDDEN)).toBeNull();
    expect(screen.queryByLabelText('Hide last time’s photo')).toBeNull();
    expect(screen.queryByLabelText('How strongly last time’s photo shows')).toBeNull();
    expect(screen.getByText('No earlier back photo to line up with.')).toBeTruthy();
  });

  it('lays last time’s photo over the view when an earlier check-in has the pose', async () => {
    mockParams = { checkin: 'c2', pose: 'front' };
    await renderWithProviders(<Capture />);
    await layOut();
    await fireEvent.press(screen.getByText('Last photo'));
    expect(screen.getByLabelText('Hide last time’s photo')).toBeTruthy();
    expect(screen.queryByTestId('pose-guide', HIDDEN)).toBeNull();
  });

  it('remembers the overlay on the device', async () => {
    mockParams = { checkin: 'c2', pose: 'front' };
    await renderWithProviders(<Capture />);
    await fireEvent.press(screen.getByText('Last photo'));
    await fireEvent.press(screen.getByLabelText('Hide last time’s photo'));
    expect(settings.getCaptureOverlay()).toEqual({
      shown: false,
      source: 'last',
      strength: OVERLAY_DEFAULT.strength,
    });
  });

  // Owner's request, 2026-12-21: replacing a pose's photo deletes the one there, so it is held.
  it('holds to replace a pose the check-in already has, and plainly uses a new one', async () => {
    mockPicked = { uri: 'picked.jpg' };
    mockParams = { checkin: 'c1', pose: 'front' };
    await renderWithProviders(<Capture />);
    await fireEvent.press(screen.getByLabelText('Pick from the gallery'));
    expect(screen.getByText('Replace photo')).toBeTruthy();
    expect(screen.queryByText('Use photo')).toBeNull();
  });

  it('uses a photo for a pose still missing without a hold', async () => {
    mockPicked = { uri: 'picked.jpg' };
    mockParams = { checkin: 'c1', pose: 'back' };
    await renderWithProviders(<Capture />);
    await fireEvent.press(screen.getByLabelText('Pick from the gallery'));
    expect(screen.getByText('Use photo')).toBeTruthy();
    expect(screen.queryByText('Replace photo')).toBeNull();
  });

  // Owner's report, 2026-12-10: in clip mode the pose could not be switched; the strip was gone.
  it('switches the pose in clip mode, a clip starting on none', async () => {
    mockParams = { checkin: 'c2', mode: 'video' };
    await renderWithProviders(<Capture />);
    expect(screen.getByRole('button', { name: 'No pose' }).props.accessibilityState).toMatchObject({
      selected: true,
    });
    await fireEvent.press(screen.getByRole('button', { name: 'Left side' }));
    expect(
      screen.getByRole('button', { name: 'Left side' }).props.accessibilityState,
    ).toMatchObject({ selected: true });
    expect(screen.getByRole('button', { name: 'No pose' }).props.accessibilityState).toMatchObject({
      selected: false,
    });
  });
});
