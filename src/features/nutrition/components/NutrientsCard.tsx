import { Text, View } from 'react-native';

import { useT } from '@/i18n';
import { useNumberFormat } from '@/lib/useNumberFormat';

import { FIBER_G_PER_1000_KCAL, nutrientRows, type Targets, type WeekReport } from '../reports';
import { judgeRows } from '../status';
import { NutrientCell, NutrientHead, NutrientName } from './NutrientTable';
import { ReportCard } from './ReportCard';

/**
 * Every nutrient metri stores — calories, protein, carbs, fat, fiber — as the logged days'
 * total against the goal for those same days, and the difference: signed, and in its status
 * colour with its words under it (owner's call, 2026-12-10: within 10 % of the goal on target,
 * 10–20 % a bit off, past 20 % well off; fiber's goal a floor). While today is one of the days
 * logged the week is still being eaten, so only an excess is judged.
 */
export const NutrientsCard = ({
  report,
  targets,
  today,
}: {
  report: WeekReport;
  targets: Targets | null;
  /** 'YYYY-MM-DD': a week holding today, logged, judges only an excess. */
  today: string;
}) => {
  const t = useT();
  const { num, signed } = useNumberFormat();
  const rows = nutrientRows(report, targets);
  const status = judgeRows(
    rows,
    report.days.some((d) => d.date === today && d.logged),
  );

  return (
    <ReportCard
      title={t('reports.nutrients')}
      hint={
        targets
          ? t('reports.nutrientsHint', {
              n: report.daysLogged,
              fiber: FIBER_G_PER_1000_KCAL,
              per: 1000,
            })
          : t('reports.noGoals')
      }
    >
      {report.daysLogged === 0 ? (
        <Text className="text-sm text-ink-300">{t('reports.empty')}</Text>
      ) : (
        <View>
          <View className="flex-row gap-3 pb-2">
            <NutrientHead first>{t('reports.nutrient')}</NutrientHead>
            <NutrientHead>{t('reports.total')}</NutrientHead>
            <NutrientHead>{t('reports.goal')}</NutrientHead>
            <NutrientHead>{t('reports.diff')}</NutrientHead>
          </View>
          {rows.map((r) => (
            <View
              key={r.key}
              className="min-h-11 flex-row items-center gap-3 border-t border-ink-700 py-2"
            >
              <NutrientName nutrient={r.key} />
              <NutrientCell strong>{num(Math.round(r.total))}</NutrientCell>
              <NutrientCell>{r.goal != null ? num(r.goal) : '—'}</NutrientCell>
              <NutrientCell status={status[r.key]}>
                {r.diff != null ? signed(r.diff) : '—'}
              </NutrientCell>
            </View>
          ))}
        </View>
      )}
    </ReportCard>
  );
};
