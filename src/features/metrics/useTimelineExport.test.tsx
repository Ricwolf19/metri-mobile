import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, renderHook } from '@testing-library/react-native';

import { I18nProvider } from '@/i18n';
import { settings } from '@/lib/storage';

import { useTimelineExport } from './useTimelineExport';

// Jest hoists `jest.mock` above the imports: only `mock`-prefixed names may be
// captured by a factory, and only read lazily (inside the returned functions).
let mockLocked = false;
const mockAuthenticate = jest.fn<() => Promise<boolean>>();
const mockBuild = jest.fn(() => ({}));
const mockShare = jest.fn();

jest.mock('@/features/app-lock/lock', () => ({
  isLocked: () => mockLocked,
  authenticate: () => mockAuthenticate(),
}));
jest.mock('@/features/timeline/timeline-export', () => ({
  buildTimelineExport: () => mockBuild(),
  mediaTotalsQuery: () => ({}),
  timelineExportName: () => 'metri-timeline',
}));
jest.mock('@/lib/file-transfer', () => ({
  // The job runs as soon as it is made: the overlay's frame is not what this tests.
  useShareExport: () => (write: () => Promise<string>) => {
    mockShare();
    void write();
    return () => {};
  },
  writeCacheFile: async () => 'file:///cache/metri-timeline.json',
}));
jest.mock('@/components/ui', () => ({ useToast: () => ({ error: () => {} }) }));
jest.mock('@/lib/useTodayKey', () => ({ useTodayKey: () => '2026-12-21' }));
jest.mock('@/db/useLiveQuery', () => ({ useLiveQuery: () => ({ data: [] }) }));
jest.mock('@/features/body/body-metrics.repo', () => ({
  bodyMetricsQuery: () => ({ all: () => [] }),
}));
jest.mock('@/features/photos/photos.repo', () => ({
  checkinsQuery: () => ({ all: () => [] }),
  mediaQuery: () => ({ all: () => [] }),
}));
jest.mock('@/features/photos/media-export-writer', () => ({ writeZips: async () => ({}) }));
jest.mock('@/features/photos/useMediaExport', () => ({ shareZips: async () => true }));

const wrapper = ({ children }: { children: React.ReactNode }) => (
  <I18nProvider>{children}</I18nProvider>
);

const run = async (job: (exporter: ReturnType<typeof useTimelineExport>) => void) => {
  const { result } = await renderHook(() => useTimelineExport('u-1'), { wrapper });
  await act(async () => {
    job(result.current);
    await new Promise((r) => setTimeout(r, 0));
  });
};
const exportJson = () => run((e) => e.exportJson());
const exportZip = () => run((e) => e.exportZip(true));

describe('useTimelineExport', () => {
  beforeEach(() => {
    settings.setLocale('en');
    mockLocked = false;
    jest.clearAllMocks();
  });

  it('exports the .json without asking while photos are not locked', async () => {
    await exportJson();
    expect(mockAuthenticate).not.toHaveBeenCalled();
    expect(mockShare).toHaveBeenCalledTimes(1);
  });

  // Senior review, 2026-12-21: the .json alone carries the photos' poses, times and notes and
  // the check-ins' notes, and it left without the unlock the .zip asked for.
  it('asks for the unlock before the .json while photos are locked', async () => {
    mockLocked = true;
    mockAuthenticate.mockResolvedValue(true);
    await exportJson();
    expect(mockAuthenticate).toHaveBeenCalledTimes(1);
    expect(mockShare).toHaveBeenCalledTimes(1);
  });

  it('exports nothing when the unlock is cancelled', async () => {
    mockLocked = true;
    mockAuthenticate.mockResolvedValue(false);
    await exportJson();
    expect(mockAuthenticate).toHaveBeenCalledTimes(1);
    expect(mockShare).not.toHaveBeenCalled();
    expect(mockBuild).not.toHaveBeenCalled();
  });

  it('asks once before the .zip, and a cancel writes nothing', async () => {
    mockLocked = true;
    mockAuthenticate.mockResolvedValue(false);
    await exportZip();
    expect(mockAuthenticate).toHaveBeenCalledTimes(1);
    expect(mockShare).not.toHaveBeenCalled();
    expect(mockBuild).not.toHaveBeenCalled();
  });

  // No photo to put in the zip falls back to the .json — without asking a second time.
  it('falls back to the .json behind the one unlock when the zip has nothing to carry', async () => {
    mockLocked = true;
    mockAuthenticate.mockResolvedValue(true);
    await exportZip();
    expect(mockAuthenticate).toHaveBeenCalledTimes(1);
    expect(mockShare).toHaveBeenCalledTimes(1);
  });
});
