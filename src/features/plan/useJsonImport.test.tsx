import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { settings } from '@/lib/storage';
import { renderWithProviders } from '@/test/render';

import { DataCard } from './DataCard';
import type { ReviewPlan } from './import-review';
import { TrainingDataCard } from './TrainingDataCard';
import { IMPORT_TABLES, TRAINING_TABLES } from './validate-import';

// Jest hoists `jest.mock` above the imports: only `mock`-prefixed names may be
// captured by a factory, and only read lazily (inside the returned functions).
const mockPick = jest.fn<() => Promise<string | null>>();
jest.mock('@/lib/file-transfer', () => ({
  pickFileText: () => mockPick(),
  useShareExport: () => () => async () => {},
}));
// The database stays out: the read, the review's plan and the write are the test's.
const mockRead = jest.fn<(text: string, tables: unknown) => unknown>();
const mockPreview = jest.fn<(...args: unknown[]) => ReviewPlan>();
const mockWrite = jest.fn<(...args: unknown[]) => unknown>();
jest.mock('./import', () => ({
  readJsonImport: (text: string, tables: unknown) => mockRead(text, tables),
  previewJsonImport: (...args: unknown[]) => mockPreview(...args),
  importUserData: (...args: unknown[]) => mockWrite(...args),
}));
jest.mock('@/features/nutrition/food-name', () => ({ foodNameById: () => null }));
// The database stays out: the export is never pressed here, nor the AI prompt copied.
jest.mock('./export', () => ({ writeExportFile: jest.fn() }));
jest.mock('./import-prompt', () => ({ buildTrainingPrompt: () => 'prompt' }));
// The overlay's frame never comes under Jest: the card's work runs on the press.
jest.mock('@/lib/useBlockingTask', () => ({
  useBlockingTask: () => ({
    busy: null,
    start: (_kind: string, work: () => void) => work(),
    onShow: () => {},
  }),
}));
const mockCapture = jest.fn();
jest.mock('@/lib/telemetry', () => ({ captureError: (e: unknown) => mockCapture(e) }));
const mockAnnounce = jest.fn();
jest.mock('@/lib/announce', () => ({ announce: (message: string) => mockAnnounce(message) }));
// The Train tab's card is a row whose options open in a sheet (owner's call, 2026-12-03), and
// the review is a sheet of its own.
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default,
);
jest.mock('react-native-gesture-handler/lib/commonjs/RNGestureHandlerModule', () =>
  jest.requireActual('react-native-gesture-handler/lib/commonjs/mocks/mocks'),
);
const mockToast = { success: jest.fn(), error: jest.fn(), info: jest.fn() };
jest.mock('@/components/ui', () => ({
  ...jest.requireActual<object>('@/components/ui'),
  useToast: () => mockToast,
}));

const DOC = { data: { programs: [{ id: 'p', name: 'Upper Lower' }] } };

const PLAN: ReviewPlan = {
  sections: [
    {
      module: 'training',
      facts: [
        { kind: 'programs', n: 2, names: ['Upper Lower', 'Push Pull Legs'] },
        { kind: 'sets', n: 240 },
      ],
    },
  ],
  skipped: [{ kind: 'calendar', n: 3 }],
  notes: [],
  refused: [],
  writes: true,
};

const TITLE = 'What this file brings';

/** Press Import: on the Train tab's row, in its sheet, which closes before the picker opens. */
const pressImport = async () => {
  const row = screen.queryByRole('button', { name: /^Your training data/ });
  if (row) await fireEvent.press(row);
  await fireEvent.press(screen.getByText('Import a .json file'));
};

const pickIn = async (card: React.ReactElement, text: string | null) => {
  mockPick.mockResolvedValue(text);
  await renderWithProviders(card);
  await pressImport();
};

describe('useJsonImport: the review before a JSON card writes', () => {
  beforeEach(() => {
    settings.setLocale('en');
    jest.clearAllMocks();
    mockRead.mockReturnValue({ ok: true, doc: DOC });
    mockPreview.mockReturnValue(PLAN);
  });

  // Owner's call, 2026-12-10: no import writes before the lifter has seen what it brings.
  it('shows what the file brings, scoped to the training, and writes nothing yet', async () => {
    await pickIn(<TrainingDataCard userId="u-1" />, '{}');

    await waitFor(() => expect(screen.getByText(TITLE)).toBeTruthy());
    expect(mockRead).toHaveBeenCalledWith('{}', TRAINING_TABLES);
    expect(mockPreview).toHaveBeenCalledWith('u-1', DOC, TRAINING_TABLES, expect.any(Function));
    for (const text of [
      'Nothing is written until you tap Import.',
      'Your programs',
      'Upper Lower',
      'Push Pull Legs',
      '240',
      'Days already marked on your calendar',
    ]) {
      expect(screen.getByText(text)).toBeTruthy();
    }
    expect(mockWrite).not.toHaveBeenCalled();
  });

  it('writes once on Import, a second tap during the fall dropped, and speaks it', async () => {
    await pickIn(<DataCard userId="u-1" />, '{}');
    await waitFor(() => expect(screen.getByText(TITLE)).toBeTruthy());
    expect(mockRead).toHaveBeenCalledWith('{}', IMPORT_TABLES);

    const importButton = screen.getByLabelText('Import');
    await fireEvent.press(importButton);
    await fireEvent.press(importButton);

    await waitFor(() => expect(mockWrite).toHaveBeenCalledTimes(1));
    expect(mockWrite).toHaveBeenCalledWith('u-1', DOC, IMPORT_TABLES);
    expect(mockAnnounce).toHaveBeenCalledWith('Import finished.');
    // The review already showed the counts: no toast repeats them.
    expect(mockToast.success).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByText(TITLE)).toBeNull());
  });

  it('writes nothing on Cancel', async () => {
    await pickIn(<TrainingDataCard userId="u-1" />, '{}');
    await waitFor(() => expect(screen.getByText(TITLE)).toBeTruthy());

    await fireEvent.press(screen.getByLabelText('Cancel'));

    await waitFor(() => expect(screen.queryByText(TITLE)).toBeNull());
    expect(mockWrite).not.toHaveBeenCalled();
    expect(mockAnnounce).not.toHaveBeenCalled();
  });

  it('says why a file with nothing new has nothing to import, and offers no Import', async () => {
    mockPreview.mockReturnValue({ ...PLAN, sections: [], writes: false });
    await pickIn(<TrainingDataCard userId="u-1" />, '{}');

    await waitFor(() =>
      expect(
        screen.getByText('Nothing new to import: everything in this file is already here.'),
      ).toBeTruthy(),
    );
    expect(screen.queryByLabelText('Import')).toBeNull();
    expect(mockWrite).not.toHaveBeenCalled();
  });

  it('names a file with nothing in scope before any review', async () => {
    mockRead.mockReturnValue({ ok: false, reason: 'empty' });
    await pickIn(<TrainingDataCard userId="u-1" />, '{}');
    await waitFor(() =>
      expect(mockToast.info).toHaveBeenCalledWith('That file has no training data.'),
    );

    await pickIn(<DataCard userId="u-1" />, '{}');
    await waitFor(() =>
      expect(mockToast.info).toHaveBeenLastCalledWith('That file holds nothing to import.'),
    );
    expect(mockPreview).not.toHaveBeenCalled();
    expect(screen.queryByText(TITLE)).toBeNull();
  });

  it('names an export too new to read, and a file that is none', async () => {
    mockRead.mockReturnValueOnce({ ok: false, reason: 'version' });
    await pickIn(<DataCard userId="u-1" />, '{}');
    await waitFor(() =>
      expect(mockToast.error).toHaveBeenCalledWith('That export version is not supported.'),
    );

    mockRead.mockReturnValueOnce({ ok: false, reason: 'invalid' });
    await pressImport();
    await waitFor(() =>
      expect(mockToast.error).toHaveBeenLastCalledWith(
        "That file doesn't match the Metri export format.",
      ),
    );
    expect(mockPreview).not.toHaveBeenCalled();
    expect(mockCapture).not.toHaveBeenCalled();
  });

  it('reports a write that failed, and a file the device could not read', async () => {
    const broken = new Error('disk full');
    mockWrite.mockImplementationOnce(() => {
      throw broken;
    });
    await pickIn(<TrainingDataCard userId="u-1" />, '{}');
    await waitFor(() => expect(screen.getByText(TITLE)).toBeTruthy());
    await fireEvent.press(screen.getByLabelText('Import'));
    await waitFor(() =>
      expect(mockToast.error).toHaveBeenCalledWith('The import failed. Nothing was changed.'),
    );
    expect(mockCapture).toHaveBeenCalledWith(broken);
    expect(mockAnnounce).not.toHaveBeenCalled();

    const unreadable = new Error('cannot read');
    mockPick.mockRejectedValueOnce(unreadable);
    await waitFor(() => expect(screen.queryByText(TITLE)).toBeNull());
    await pressImport();
    await waitFor(() => expect(mockCapture).toHaveBeenCalledWith(unreadable));
    expect(mockToast.error).toHaveBeenLastCalledWith(
      "That file doesn't match the Metri export format.",
    );
  });

  it('does nothing when the picker is closed, or with no lifter yet', async () => {
    await pickIn(<TrainingDataCard userId="u-1" />, null);
    await waitFor(() => expect(mockPick).toHaveBeenCalledTimes(1));

    await pickIn(<DataCard userId="" />, '{}');
    expect(mockPick).toHaveBeenCalledTimes(1);
    expect(mockRead).not.toHaveBeenCalled();
    expect(screen.queryByText(TITLE)).toBeNull();
    expect(mockToast.error).not.toHaveBeenCalled();
  });
});
