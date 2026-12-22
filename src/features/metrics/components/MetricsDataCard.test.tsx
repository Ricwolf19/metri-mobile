import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { settings } from '@/lib/storage';
import { renderWithProviders } from '@/test/render';

import { MetricsDataCard } from './MetricsDataCard';

// Jest hoists `jest.mock` above the imports: only `mock`-prefixed names may be
// captured by a factory, and only read lazily (inside the returned functions).
const mockJson = jest.fn();
const mockZip = jest.fn<(clips: boolean) => void>();
const mockTotals = {
  photos: { n: 12, bytes: 8_400_000 },
  clips: { n: 3, bytes: 240_000_000 },
};
let mockLocked = false;
// The database, the files and the lock stay out: the export's own tests are on sql.js.
jest.mock('../useTimelineExport', () => ({
  useMediaTotals: () => mockTotals,
  useTimelineExport: () => ({
    exportJson: () => mockJson(),
    exportZip: (clips: boolean) => mockZip(clips),
    busy: false,
    onShow: () => {},
    label: '',
  }),
}));
jest.mock('@/features/auth/auth-context', () => ({ useAuth: () => ({ user: null }) }));
jest.mock('@/features/timeline/usePhotosLocked', () => ({ usePhotosLocked: () => mockLocked }));
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default,
);
jest.mock('react-native-gesture-handler/lib/commonjs/RNGestureHandlerModule', () =>
  jest.requireActual('react-native-gesture-handler/lib/commonjs/mocks/mocks'),
);

const open = async () => {
  await renderWithProviders(<MetricsDataCard userId="u-1" />);
  await fireEvent.press(screen.getByRole('button', { name: /^Your full timeline/ }));
};

describe('MetricsDataCard', () => {
  beforeEach(() => {
    settings.setLocale('en');
    mockLocked = false;
    jest.clearAllMocks();
  });

  // Owner's request, 2026-12-21: Metrics ends on its data row, as Train and Nutrition do.
  it('is one row until tapped, then the timeline export with the photos off', async () => {
    await renderWithProviders(<MetricsDataCard userId="u-1" />);
    expect(screen.getByText('Export everything, with or without photos')).toBeTruthy();
    expect(screen.queryByText('Export timeline (.json)')).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: /^Your full timeline/ }));
    expect(screen.getByText('Export timeline (.json)')).toBeTruthy();
    expect(screen.getByRole('switch', { name: 'Include progress photos' })).not.toBeChecked();
    expect(screen.queryByText('Include clips')).toBeNull();
  });

  it('exports the JSON once the sheet is gone', async () => {
    await open();
    await fireEvent.press(screen.getByText('Export timeline (.json)'));
    await waitFor(() => expect(mockJson).toHaveBeenCalledTimes(1));
    expect(mockZip).not.toHaveBeenCalled();
  });

  it('says what the photos take, offers the clips under them and exports a zip', async () => {
    await open();
    expect(screen.getByText(/^Photos: 12 · 8\.4 MB/)).toBeTruthy();
    await fireEvent(
      screen.getByRole('switch', { name: 'Include progress photos' }),
      'valueChange',
      true,
    );
    expect(screen.getByText('Clips: 3 · 240 MB')).toBeTruthy();
    expect(screen.getByText(/Share it only with someone you trust/)).toBeTruthy();
    await fireEvent(screen.getByRole('switch', { name: 'Include clips' }), 'valueChange', true);
    await fireEvent.press(screen.getByText('Export with photos (.zip)'));
    await waitFor(() => expect(mockZip).toHaveBeenCalledWith(true));
    expect(mockJson).not.toHaveBeenCalled();
  });

  it('names no count or size while the photos are locked', async () => {
    mockLocked = true;
    await open();
    expect(screen.getByText("Your photos are locked. You'll unlock them first.")).toBeTruthy();
    expect(screen.queryByText(/Photos: 12/)).toBeNull();
  });
});
