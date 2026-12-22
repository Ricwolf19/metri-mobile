import { BlockingOverlay } from '@/components/ui';
import { useAuth } from '@/features/auth/auth-context';
import { DataEntryRow } from '@/features/plan/DataEntryRow';
import { useT } from '@/i18n';

import { useMediaTotals, useTimelineExport } from '../useTimelineExport';
import { TimelineFile } from './TimelineFile';

type Props = {
  userId: string;
  /** The Metrics tab's jump-row stop (`metricsData`). */
  anchor?: string;
};

/**
 * The Metrics tab's own data, its LAST block (owner's request, 2026-12-21): one row whose
 * sheet exports the whole timeline — every session and set, problem, weigh-in, tape day,
 * check-in, food day and drink — as one .json file to read or hand to an AI, or that file in
 * a .zip with the progress photos when the lifter turns them on. Export only: the file is
 * built to be read, not restored (the body log travels in the full backup on /plan). The job
 * and its overlay live here, beside the row: the sheet is gone before they run.
 */
export const MetricsDataCard = ({ userId, anchor }: Props) => {
  const t = useT();
  const totals = useMediaTotals(userId);
  const exporter = useTimelineExport(userId);

  return (
    <>
      <DataEntryRow
        title={t('metricsData.title')}
        line={t('metricsData.line')}
        anchor={anchor}
        className=""
      >
        <TimelineFile totals={totals} onJson={exporter.exportJson} onZip={exporter.exportZip} />
      </DataEntryRow>
      <BlockingOverlay visible={exporter.busy} label={exporter.label} onShow={exporter.onShow} />
    </>
  );
};

/** The section the Metrics tab lists last (`METRICS_SECTIONS`). */
export const MetricsDataSection = () => {
  const { user } = useAuth();
  if (!user) return null;
  return <MetricsDataCard userId={user.id} anchor="metricsData" />;
};
