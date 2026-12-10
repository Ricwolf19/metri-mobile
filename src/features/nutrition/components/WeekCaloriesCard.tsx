import { BarChart, type BarGuide } from '@/components/ui';
import { useT } from '@/i18n';
import { useNumberFormat } from '@/lib/useNumberFormat';

import { statusColor } from '../colors';
import type { Targets, WeekReport } from '../reports';
import { judge, statusText, tenseOf } from '../status';
import { dayStateCaption, type DayLabel } from './report-days';
import { ReportCard } from './ReportCard';

type Props = {
  report: WeekReport;
  targets: Targets | null;
  days: readonly DayLabel[];
  /** The bar read at rest: today in this week, else the last day logged. */
  current: number;
  /** 'YYYY-MM-DD': today's bar is still being eaten, so only an excess is flagged on it. */
  today: string;
};

/**
 * Each day's calories, with the phase's goal dashed across them and the week's daily average
 * solid — the average is what gets judged, so it is the line to read, not any one bar. Each
 * logged day's bar takes its status colour against the goal (owner's call, 2026-12-10: within
 * 10 % green, 10–20 % orange, past 20 % red; today only when over), its height against the
 * dashed goal and the readout's words saying the same. A fast, a day marked unknown and one with
 * nothing logged say so instead (`dayStateCaption`), never coloured.
 */
export const WeekCaloriesCard = ({ report, targets, days, current, today }: Props) => {
  const t = useT();
  const { num } = useNumberFormat();
  const guides: BarGuide[] = [];
  if (targets) {
    guides.push({
      value: targets.kcal,
      label: t('reports.goalLine', { n: Math.round(targets.kcal) }),
      mark: 'dashed',
    });
  }
  if (report.average) {
    guides.push({
      value: report.average.kcal,
      label: t('reports.averageLine', { n: report.average.kcal }),
      mark: 'solid',
    });
  }

  return (
    <ReportCard
      title={t('reports.calories')}
      hint={t('reports.daysLogged', { n: report.daysLogged })}
    >
      <BarChart
        title={t('reports.calories')}
        unit="kcal"
        current={current}
        guides={guides}
        bars={report.days.map((d, i) => {
          // Only a day with food in it is judged: a fast draws no bar, and a day unknown
          // (marked, or gone by with nothing) or ahead is never judged (`day-marks.ts`).
          const status =
            d.state === 'logged'
              ? judge(d.totals.kcal, targets?.kcal, tenseOf(d.date, today))
              : null;
          const said = dayStateCaption(d, days[i].long, t);
          return {
            label: days[i].short,
            value: d.logged ? d.totals.kcal : 0,
            display: d.logged ? num(Math.round(d.totals.kcal)) : '—',
            caption:
              said ??
              (status
                ? `${days[i].long} · ${statusText(t, status, { percent: true })}`
                : days[i].long),
            color: status ? statusColor(status.level) : undefined,
          };
        })}
      />
    </ReportCard>
  );
};
