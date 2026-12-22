import { useState } from 'react';

import { useToast } from '@/components/ui';
import { useLiveQuery } from '@/db/useLiveQuery';
import { authenticate, isLocked } from '@/features/app-lock/lock';
import { bodyMetricsQuery } from '@/features/body/body-metrics.repo';
import { groupCheckins } from '@/features/photos/checkins';
import { planMediaExport } from '@/features/photos/media-export';
import { writeZips } from '@/features/photos/media-export-writer';
import { checkinsQuery, mediaQuery } from '@/features/photos/photos.repo';
import { shareZips } from '@/features/photos/useMediaExport';
import {
  buildTimelineExport,
  mediaTotalsQuery,
  timelineExportName,
} from '@/features/timeline/timeline-export';
import { useI18n, useT } from '@/i18n';
import { useShareExport, writeCacheFile } from '@/lib/file-transfer';
import { settings } from '@/lib/storage';
import { captureError } from '@/lib/telemetry';
import { useBlockingTask } from '@/lib/useBlockingTask';
import { useTodayKey } from '@/lib/useTodayKey';

export type MediaTotals = {
  photos: { n: number; bytes: number };
  clips: { n: number; bytes: number };
};

/** What the photos and clips a zip could carry take, for the sheet to say up front. */
export const useMediaTotals = (userId: string): MediaTotals => {
  const { data } = useLiveQuery(mediaTotalsQuery(userId), [userId]);
  const of = (kind: 'photo' | 'video') => {
    const row = data.find((r) => r.kind === kind);
    return { n: row?.n ?? 0, bytes: row?.bytes ?? 0 };
  };
  return { photos: of('photo'), clips: of('video') };
};

/** Each day's weigh-in, for the photos' manifest. */
const weighInsOf = (userId: string): Map<string, number> =>
  new Map(
    bodyMetricsQuery(userId, '')
      .all()
      .flatMap((m) => (m.weightKg != null ? [[m.date, m.weightKg] as const] : [])),
  );

/**
 * The Metrics tab's exports (owner's request, 2026-12-21), each behind the blocking overlay:
 * the whole timeline as one .json file, or that file in a .zip with the progress photos (and
 * the clips when asked) — streamed by the progress screen's own zip writer, a megabyte at a
 * time, with a running count. While photos sit behind the privacy lock, EVERY export asks for
 * the unlock first — the .json alone carries the photos' poses, times and notes and the
 * check-ins' notes; a cancelled unlock exports nothing. Only a failure is told, and the files gone from the phone.
 */
export const useTimelineExport = (userId: string) => {
  const t = useT();
  const { locale } = useI18n();
  const toast = useToast();
  const today = useTodayKey();
  const shareExport = useShareExport();
  const blocking = useBlockingTask<'json' | 'zip'>();
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);

  const options = () => ({
    locale,
    today,
    displayUnits: { body: settings.getUnits(), equipment: settings.getEquipmentUnits() },
  });

  // Photos behind the privacy lock are the lock's to give, and the timeline file carries
  // their poses, times and notes (and each check-in's note) even without the pictures: every
  // export asks first, and a cancel is an answer — nothing leaves.
  const unlocked = async () =>
    !isLocked('photos') || (await authenticate(t('lock.prompt'), t('common.cancel')));

  const startJson = () =>
    blocking.start(
      'json',
      shareExport(
        () =>
          writeCacheFile(
            `${timelineExportName(today)}.json`,
            JSON.stringify(buildTimelineExport(userId, options())),
          ),
        'json',
        t('metricsData.exportTitle'),
      ),
    );

  const exportJson = async () => {
    if (!userId || blocking.busy) return;
    if (!(await unlocked())) return;
    startJson();
  };

  const exportZip = async (clips: boolean) => {
    if (!userId || blocking.busy) return;
    if (!(await unlocked())) return;
    const entries = groupCheckins(checkinsQuery(userId).all(), mediaQuery(userId).all()).map(
      (entry) => (clips ? entry : { ...entry, videos: [] }),
    );
    const media = planMediaExport(entries, weighInsOf(userId), today);
    if (!media.fileCount) {
      startJson();
      return;
    }
    const plan = { ...media, root: timelineExportName(today) };
    // Each item's path beside timeline.json, so the file names what the zip holds.
    const files = new Map(
      plan.checkins.flatMap((c) => c.files.map((f) => [f.id, `${c.folder}/${f.name}`] as const)),
    );
    setProgress({ done: 0, total: plan.fileCount });
    blocking.start('zip', async () => {
      try {
        const exportedAt = new Date();
        const doc = buildTimelineExport(userId, { ...options(), now: exportedAt, files, clips });
        const { uris, missing } = await writeZips(
          plan,
          (done, total) => setProgress({ done, total }),
          exportedAt,
          [{ name: 'timeline.json', text: JSON.stringify(doc) }],
        );
        if (missing > 0) toast.error(t('photos.exportMissing', { n: missing }));
        // Not awaited: the overlay closes as the sheet rises.
        void shareZips(uris, t('metricsData.exportTitle')).then((ok) => {
          if (!ok) toast.error(t('share.failed'));
        });
      } catch (e) {
        captureError(e);
        toast.error(t('plan.exportErrFailed'));
      } finally {
        setProgress(null);
      }
    });
  };

  return {
    exportJson: () => void exportJson(),
    exportZip: (clips: boolean) => void exportZip(clips),
    busy: blocking.busy !== null,
    onShow: blocking.onShow,
    /** The overlay's words: "Exporting 12 of 340…" while the photos go in. */
    label: progress
      ? t('photos.exporting', { done: progress.done, total: progress.total })
      : t('plan.exporting'),
  };
};
