import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { settings } from '@/lib/storage';
import { renderWithProviders } from '@/test/render';

import { entryKey, planFoodImport, type FoodFile, type FoodImportPlan } from '../food-import';
import { FoodDataCard } from './FoodDataCard';

// Jest hoists `jest.mock` above the imports: only `mock`-prefixed names may be
// captured by a factory, and only read lazily (inside the returned functions).
const mockPick = jest.fn<() => Promise<string | null>>();
jest.mock('@/lib/file-transfer', () => ({
  pickFileText: () => mockPick(),
  useShareExport: () => () => async () => {},
  writeCacheFile: jest.fn(),
}));
jest.mock('@/features/plan/export', () => ({
  exportFileName: () => 'f.csv',
  writeExportFile: jest.fn(),
}));
// The database stays out: the preview is the real plan against what the test says is logged.
const mockPreview = jest.fn<(userId: string, file: FoodFile) => FoodImportPlan>();
const mockImport = jest.fn();
jest.mock('../food-data.repo', () => ({
  previewFoodImport: (userId: string, file: FoodFile) => mockPreview(userId, file),
  importFoodFile: () => mockImport(),
  diaryRows: () => [],
  waterRows: () => [],
}));
jest.mock('../food-name', () => ({ foodNameById: () => null }));
// The overlay's frame never comes under Jest: the card's work runs on the press.
jest.mock('@/lib/useBlockingTask', () => ({
  useBlockingTask: () => ({
    busy: null,
    start: (_kind: string, work: () => void) => work(),
    onShow: () => {},
  }),
}));
jest.mock('@/lib/telemetry', () => ({ captureError: jest.fn() }));
const mockAnnounce = jest.fn();
jest.mock('@/lib/announce', () => ({ announce: (message: string) => mockAnnounce(message) }));
// The card is a row whose options open in a sheet (owner's call, 2026-12-03), and the review
// is a sheet of its own.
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

const CSV = [
  'date,meal,food,grams,kcal',
  '2026-03-02,breakfast,Oats,60,227',
  '2026-03-03,lunch,Rice,150,195',
  '2026-03-03,brunch,Rice,150,195',
].join('\n');

const BAR = { id: 'f-1', name: 'Protein bar', kcal: 380, proteinG: 30, carbsG: 40, fatG: 10 };

/** A metri food export: the lifter's own foods, and the diary entries given. */
const exportOf = (foodLogs: object[]) =>
  JSON.stringify({ app: 'metri', exportVersion: 8, data: { customFoods: [BAR], foodLogs } });

const NOTHING_NEW: FoodImportPlan = {
  entries: [],
  skipped: 0,
  foods: [],
  water: [],
  waterSkipped: 0,
  recipes: [],
  meals: [],
  favorites: [],
};

const TITLE = 'What this file brings';

/** The row opens the sheet; Import closes it, and the picker opens once it is gone. */
const pick = async (text: string | null) => {
  mockPick.mockResolvedValue(text);
  await renderWithProviders(<FoodDataCard userId="u-1" />);
  await fireEvent.press(screen.getByRole('button', { name: /^Your food data/ }));
  await fireEvent.press(screen.getByText('Import food history (.csv or .json)'));
};

/** Pick, then wait for the review. */
const review = async (text: string) => {
  await pick(text);
  await waitFor(() => expect(screen.getByText(TITLE)).toBeTruthy());
};

describe('FoodDataCard', () => {
  beforeEach(() => {
    settings.setLocale('en');
    jest.clearAllMocks();
    mockPreview.mockImplementation((_userId, file) => planFoodImport(file, [], [], () => 'id'));
  });

  // Owner's call, 2026-12-03: one row at the end of the tab, every option a tap away.
  it('is one row until tapped, then every import, export and AI prompt in a sheet', async () => {
    await renderWithProviders(<FoodDataCard userId="u-1" />);
    expect(screen.getByText('Export, import, fill it with AI')).toBeTruthy();
    expect(screen.queryByText('Import food history (.csv or .json)')).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: /^Your food data/ }));
    for (const option of [
      'Import food history (.csv or .json)',
      'Get the CSV template',
      'Export CSV',
      'Export JSON',
      'Fill it with AI',
      'Your foods and recipes, with AI',
    ]) {
      expect(screen.getByText(option)).toBeTruthy();
    }
    expect(screen.getAllByRole('button', { name: 'Copy the AI prompt' })).toHaveLength(2);
  });

  // Owner's call, 2026-12-10: no import writes before the lifter has seen what it brings.
  it('shows what the file holds and writes nothing before Import', async () => {
    await review(CSV);

    expect(screen.getByText('Diary entries')).toBeTruthy();
    expect(screen.getByText('Days: 2')).toBeTruthy();
    expect(screen.getByText(/^From .+ to .+$/)).toBeTruthy();
    expect(screen.getByText("Rows that can't be read: 4")).toBeTruthy();
    expect(mockImport).not.toHaveBeenCalled();
  });

  it('writes once on Import, and nothing on Cancel', async () => {
    await review(CSV);
    await fireEvent.press(screen.getByLabelText('Cancel'));
    await waitFor(() => expect(screen.queryByText(TITLE)).toBeNull());
    expect(mockImport).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByRole('button', { name: /^Your food data/ }));
    await fireEvent.press(screen.getByText('Import food history (.csv or .json)'));
    await waitFor(() => expect(screen.getByText(TITLE)).toBeTruthy());
    const importButton = screen.getByLabelText('Import');
    await fireEvent.press(importButton);
    await fireEvent.press(importButton);

    await waitFor(() => expect(mockImport).toHaveBeenCalledTimes(1));
    expect(mockAnnounce).toHaveBeenCalledWith('Import finished.');
    // The review already showed what lands: no toast repeats it.
    expect(mockToast.success).not.toHaveBeenCalled();
  });

  it('says so when everything is already logged, with nothing to import', async () => {
    mockPreview.mockImplementation((_userId, file) => ({
      ...NOTHING_NEW,
      skipped: file.entries.length,
    }));

    await review(CSV);

    expect(
      screen.getByText('Nothing new to import: everything in this file is already here.'),
    ).toBeTruthy();
    expect(screen.getByText('Diary entries already logged')).toBeTruthy();
    expect(screen.queryByLabelText('Import')).toBeNull();
  });

  // A new food of the lifter's own is something to import: the dialog said "Nothing new to
  // import" over "Your own foods added: 1", and wrote nothing.
  it("imports a file whose only news is the lifter's own foods", async () => {
    const entry = { date: '2026-03-02', meal: 'snack', name: 'Protein bar', grams: 60, kcal: 228 };
    mockPreview.mockImplementation((_userId, file) =>
      planFoodImport(file, file.entries.map(entryKey), [], () => 'id'),
    );

    await review(exportOf([entry]));

    expect(screen.getByText('Your foods')).toBeTruthy();
    expect(screen.getByText('Protein bar')).toBeTruthy();
    expect(screen.getByText('Diary entries already logged')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Import'));
    await waitFor(() => expect(mockImport).toHaveBeenCalledTimes(1));
  });

  // A file of foods and no diary was refused as "no food entries".
  it('reads a file that holds only foods', async () => {
    await review(exportOf([]));

    expect(screen.getByText('Your foods')).toBeTruthy();
    expect(screen.queryByText('Diary entries')).toBeNull();
    expect(mockToast.info).not.toHaveBeenCalled();
  });

  // Water rides in the same file: a file of drinks alone is something to import.
  it('shows a file of water alone with its days and total', async () => {
    await review('date,water_ml\n2026-03-02,500\n2026-03-03,250');

    expect(screen.getByText('Water entries')).toBeTruthy();
    expect(screen.getByText('Total: 750 ml')).toBeTruthy();
    expect(screen.getByLabelText('Import')).toBeTruthy();
  });

  it('names a CSV without the columns it needs, before any review', async () => {
    await pick('day,what\n2026-03-02,oats');

    await waitFor(() =>
      expect(mockToast.error).toHaveBeenCalledWith(
        'That CSV needs at least the date, meal, food and kcal columns, or the date and water_ml.',
      ),
    );
    expect(mockPreview).not.toHaveBeenCalled();
    expect(screen.queryByText(TITLE)).toBeNull();
  });

  it('does nothing when the picker is closed', async () => {
    await pick(null);

    await waitFor(() => expect(mockPick).toHaveBeenCalledTimes(1));
    expect(mockPreview).not.toHaveBeenCalled();
    expect(mockToast.error).not.toHaveBeenCalled();
  });
});
