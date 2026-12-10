import { Text } from 'react-native';

import { BarChart } from '@/components/ui';
import { HINT_TEXT } from '@/components/ui/typography';
import { useT } from '@/i18n';
import { useNumberFormat } from '@/lib/useNumberFormat';

import { macroColor } from '../colors';
import { macroSplit, type Targets, type WeekReport } from '../reports';
import { dayStateCaption, type DayLabel } from './report-days';
import { ReportCard } from './ReportCard';

type Props = {
  report: WeekReport;
  targets: Targets | null;
  days: readonly DayLabel[];
  current: number;
};

const COLORS = [macroColor('protein'), macroColor('carbs'), macroColor('fat')];

/**
 * Each day's protein, carbs and fat as shares of the energy they bring, one full bar a logged
 * day: the split reads the same on a light day and a heavy one. The finger reads a day's grams;
 * the legend gives the week's split, and the hint the phase's.
 */
export const WeekMacrosCard = ({ report, targets, days, current }: Props) => {
  const t = useT();
  const { num } = useNumberFormat();
  const g = (n: number) => num(Math.round(n));
  const [protein, carbs, fat] = macroSplit(report.total);
  const planned = targets ? macroSplit(targets) : null;

  return (
    <ReportCard title={t('reports.macros')} hint={t('reports.macrosHint')}>
      <BarChart
        title={t('reports.macros')}
        unit="g"
        height={100}
        current={current}
        stack={{
          colors: COLORS,
          labels: [
            t('reports.macroShare', { macro: t('goal.protein'), n: protein }),
            t('reports.macroShare', { macro: t('goal.carbs'), n: carbs }),
            t('reports.macroShare', { macro: t('goal.fat'), n: fat }),
          ],
        }}
        bars={report.days.map((d, i) => ({
          label: days[i].short,
          // A fast is logged at 0: nothing to split, so no bar.
          value: d.logged && d.state !== 'fasted' ? 100 : 0,
          parts: d.logged ? macroSplit(d.totals) : [0, 0, 0],
          // Grams listed together are split by "/", never commas (a decimal comma reads as one).
          display: d.logged
            ? `${g(d.totals.proteinG)} / ${g(d.totals.carbsG)} / ${g(d.totals.fatG)}`
            : '—',
          caption:
            dayStateCaption(d, days[i].long, t) ?? `${days[i].long} · ${t('reports.macroOrder')}`,
        }))}
      />
      {planned ? (
        <Text className={`mt-3 ${HINT_TEXT}`}>
          {t('reports.macrosPlanned', { p: planned[0], c: planned[1], f: planned[2] })}
        </Text>
      ) : null}
    </ReportCard>
  );
};
