import { useState } from 'react';
import { Platform } from 'react-native';

import { useToast } from '@/components/ui';
import { bodyMetricsQuery } from '@/features/body/body-metrics.repo';
import { keepUnlockedWhile } from '@/features/app-lock/lock';
import { useT } from '@/i18n';
import { shareFailed, shareFile } from '@/lib/share-file';
import { captureError } from '@/lib/telemetry';
import { useBlockingTask } from '@/lib/useBlockingTask';
import { useTodayKey } from '@/lib/useTodayKey';

import type { CheckinEntry } from './checkins';
import { planMediaExport } from './media-export';
import {
  deleteCacheFile,
  LeftoverFolderError,
  pickExportFolder,
  writeToFolder,
  writeZips,
} from './media-export-writer';

/** Each day's weigh-in, for the manifest's body weight. */
const weighInsOf = (userId: string): Map<string, number> =>
  new Map(
    bodyMetricsQuery(userId, '')
      .all()
      .flatMap((m) => (m.weightKg != null ? [[m.date, m.weightKg] as const] : [])),
  );

/** Each zip to the share sheet in turn ("Save to Files" on iOS), deleted once it is answered. */
export const shareZips = async (uris: readonly string[], title: string): Promise<boolean> => {
  let failed = false;
  for (const uri of uris) {
    const outcome = await keepUnlockedWhile(() => shareFile(uri, 'zip', title));
    deleteCacheFile(uri);
    if (shareFailed(outcome)) failed = true;
    // Backed out of one: the rest would only open the sheet again.
    if (outcome === 'dismissed') break;
  }
  for (const uri of uris) deleteCacheFile(uri);
  return !failed;
};

/**
 * Every progress photo and clip out to the lifter's own storage, behind the
 * blocking overlay with a running count (`progress`, for its label). Android
 * asks for the folder first, then writes; iOS builds the zip(s), and the share
 * sheet stands on its own once the overlay is gone. Only what the screen
 * cannot show is told: the folder written (Android — out of sight), files
 * that were gone, a failure.
 */
export const useMediaExport = (userId: string, entries: readonly CheckinEntry[]) => {
  const t = useT();
  const toast = useToast();
  const today = useTodayKey();
  const blocking = useBlockingTask<'export'>();
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const onProgress = (done: number, total: number) => setProgress({ done, total });

  const missingNote = (missing: number) => {
    if (missing > 0) toast.error(t('photos.exportMissing', { n: missing }));
  };

  const fail = (e: unknown) => {
    if (e instanceof LeftoverFolderError) {
      // The folder it began is still in the picked one: said by name, never found unexplained.
      captureError(e.reason);
      toast.error(t('photos.exportFailedLeftover', { folder: e.folder }));
      return;
    }
    captureError(e);
    toast.error(t('photos.exportFailed'));
  };

  const start = async () => {
    if (!userId || blocking.busy) return;
    const plan = planMediaExport(entries, weighInsOf(userId), today);
    if (!plan.fileCount) return;
    const exportedAt = new Date();

    if (Platform.OS === 'android') {
      // A refused picker is a failure; a cancelled one (null) is an answer.
      const folder = await pickExportFolder().catch((e: unknown) => {
        fail(e);
        return null;
      });
      if (!folder) return;
      setProgress({ done: 0, total: plan.fileCount });
      blocking.start('export', async () => {
        try {
          const { missing } = await writeToFolder(folder, plan, onProgress, exportedAt);
          toast.success(t('photos.exportDone', { n: plan.fileCount - missing }));
          missingNote(missing);
        } catch (e) {
          fail(e);
        } finally {
          setProgress(null);
        }
      });
      return;
    }

    setProgress({ done: 0, total: plan.fileCount });
    blocking.start('export', async () => {
      try {
        const { uris, missing } = await writeZips(plan, onProgress, exportedAt);
        missingNote(missing);
        // Not awaited: the overlay closes as the sheet rises.
        void shareZips(uris, t('photos.exportTitle')).then((ok) => {
          if (!ok) toast.error(t('share.failed'));
        });
      } catch (e) {
        fail(e);
      } finally {
        setProgress(null);
      }
    });
  };

  return {
    start: () => void start(),
    busy: blocking.busy !== null,
    onShow: blocking.onShow,
    /** The overlay's words: "Exporting 12 of 340…". */
    label: progress
      ? t('photos.exporting', { done: progress.done, total: progress.total })
      : t('photos.exportingStart'),
  };
};
