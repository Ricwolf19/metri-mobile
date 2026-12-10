import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { settings } from '@/lib/storage';
import { renderWithProviders } from '@/test/render';

import { TrainingDataCard } from './TrainingDataCard';

// Jest hoists `jest.mock` above the imports: only `mock`-prefixed names may be
// captured by a factory, and only read lazily (inside the returned functions).
const mockExport = jest.fn<(kind: string, title: string) => void>();
jest.mock('@/lib/file-transfer', () => ({
  pickFileText: jest.fn(),
  useShareExport: () => (_write: unknown, kind: string, title: string) => async () =>
    mockExport(kind, title),
}));
// The database stays out: nothing is written, imported or built here.
jest.mock('./export', () => ({ writeExportFile: jest.fn() }));
jest.mock('./import', () => ({
  readJsonImport: jest.fn(),
  previewJsonImport: jest.fn(),
  importUserData: jest.fn(),
}));
jest.mock('@/features/nutrition/food-name', () => ({ foodNameById: () => null }));
jest.mock('./import-prompt', () => ({ buildTrainingPrompt: () => 'prompt' }));
// The overlay's frame never comes under Jest: the card's work runs on the press.
jest.mock('@/lib/useBlockingTask', () => ({
  useBlockingTask: () => ({
    busy: null,
    start: (_kind: string, work: () => void) => work(),
    onShow: () => {},
  }),
}));
const mockToast = { success: jest.fn(), error: jest.fn(), info: jest.fn() };
jest.mock('@/components/ui', () => ({
  ...jest.requireActual<object>('@/components/ui'),
  useToast: () => mockToast,
}));
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default,
);
jest.mock('react-native-gesture-handler/lib/commonjs/RNGestureHandlerModule', () =>
  jest.requireActual('react-native-gesture-handler/lib/commonjs/mocks/mocks'),
);

describe('TrainingDataCard', () => {
  beforeEach(() => {
    settings.setLocale('en');
    jest.clearAllMocks();
  });

  // Owner's call, 2026-12-03: the Train tab ends on one row, its options a tap away.
  it('is one row until tapped, then the export, the import and the AI prompt in a sheet', async () => {
    await renderWithProviders(<TrainingDataCard userId="u-1" />);
    expect(screen.getByText('Your training data')).toBeTruthy();
    expect(screen.queryByText('Export training (.json)')).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: /^Your training data/ }));
    expect(screen.getByText('Export training (.json)')).toBeTruthy();
    expect(screen.getByText('Import a .json file')).toBeTruthy();
    expect(screen.getByText('Fill it with AI')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Copy the AI prompt' })).toBeTruthy();
  });

  it('exports the training once the sheet is gone', async () => {
    await renderWithProviders(<TrainingDataCard userId="u-1" />);
    await fireEvent.press(screen.getByRole('button', { name: /^Your training data/ }));
    await fireEvent.press(screen.getByText('Export training (.json)'));
    expect(mockExport).not.toHaveBeenCalled();

    await waitFor(() => expect(mockExport).toHaveBeenCalledWith('json', 'Export training (.json)'));
    expect(screen.queryByText('Import a .json file')).toBeNull();
  });
});
