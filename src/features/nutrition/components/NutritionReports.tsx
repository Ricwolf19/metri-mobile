import { useState } from 'react';
import { Text, View } from 'react-native';

import { FitText, SectionLabel } from '@/components/ui';
import { JumpAnchor } from '@/components/ui/SectionJump';
import { HINT_TEXT, ITEM_TITLE } from '@/components/ui/typography';
import { addDays } from '@/features/body/weekly';
import { ManualButton } from '@/features/manuals/ManualButton';
import { dateFromKey } from '@/features/training/dates';
import { useI18n, useT } from '@/i18n';
import { useDateFormat } from '@/lib/useDateFormat';

import { NUTRITION_MANUALS } from '../manuals';
import { weekStartOf, type Targets } from '../reports';
import { useWeekReport } from '../useDiary';
import { MealSplitCard } from './MealSplitCard';
import { NutrientsCard } from './NutrientsCard';
import { dayLabels, restingDay } from './report-days';
import { StepArrows } from './StepArrows';
import { WeekCaloriesCard } from './WeekCaloriesCard';
import { WeekMacrosCard } from './WeekMacrosCard';

type Props = {
  userId: string;
  /** 'YYYY-MM-DD': the week that holds it is the one the reports open on. */
  today: string;
  targets: Targets | null;
};

/**
 * The Nutrition tab's reports, a calendar week at a time (Monday first): the calories of each
 * day against the goal and the week's average, where they came from meal by meal, the macros
 * of each day, and every nutrient against its goal. Adapted from FatSecret's weekly reports,
 * read on one screen instead of four, with the averages and goals counted over the days that
 * were logged — an unlogged day is unknown, never a zero that drags the week down — and how
 * many days were left out as unknown said once, over all four (owner's call, 2026-12-10).
 */
export const NutritionReports = ({ userId, today, targets }: Props) => {
  const t = useT();
  const { locale } = useI18n();
  const { dayMonth } = useDateFormat();
  const thisWeek = weekStartOf(today);
  // Null follows the current week; set only once the lifter steps to another.
  const [picked, setPicked] = useState<string | null>(null);
  const start = picked ?? thisWeek;
  const report = useWeekReport(userId, start, today);
  const days = dayLabels(
    report.days.map((d) => d.date),
    { t, locale, dayMonth },
  );
  const current = restingDay(report.days, today);
  const range = `${dayMonth(dateFromKey(start))} – ${dayMonth(dateFromKey(addDays(start, 6)))}`;
  const isThisWeek = start === thisWeek;
  const step = (weeks: number) => {
    const next = addDays(start, weeks * 7);
    setPicked(next >= thisWeek ? null : next);
  };

  return (
    <View>
      <SectionLabel
        label={t('reports.title')}
        hint={t('reports.hint')}
        anchor="reports"
        info={<ManualButton manual={NUTRITION_MANUALS.reports} />}
        // The tab's section above ends on the bare page (its links or the day's buttons).
        rule
        right={
          <StepArrows
            onPrev={() => step(-1)}
            onNext={() => step(1)}
            nextDisabled={isThisWeek}
            prevLabel={t('reports.prevWeek')}
            nextLabel={t('reports.nextWeek')}
            reset={
              isThisWeek ? null : { label: t('reports.thisWeek'), onPress: () => setPicked(null) }
            }
          />
        }
      />
      {/* The week on ONE line (2026-12-10, as Today's title): shrunk to fit, else the dates alone,
          which name the week as well without "This week". */}
      <View className="mb-3 flex-row">
        <FitText
          forms={isThisWeek ? [t('reports.thisWeekRange', { range }), range] : [range]}
          className={ITEM_TITLE}
        />
      </View>
      {/* Left out of every card below, and said, since they may explain a surprise. */}
      {report.daysUnknown ? (
        <Text className={`-mt-1 mb-3 ${HINT_TEXT}`}>
          {report.daysUnknown === 1
            ? t('reports.unknownDaysOne')
            : t('reports.unknownDays', { n: report.daysUnknown })}
        </Text>
      ) : null}
      <View className="gap-3">
        {/* Each report is a stop of its own in the tab's sheet of sections (`nutrition/jumps.ts`). */}
        <JumpAnchor anchor="reportCalories">
          <WeekCaloriesCard
            report={report}
            targets={targets}
            days={days}
            current={current}
            today={today}
          />
        </JumpAnchor>
        <JumpAnchor anchor="reportMeals">
          <MealSplitCard report={report} />
        </JumpAnchor>
        <JumpAnchor anchor="reportMacros">
          <WeekMacrosCard report={report} targets={targets} days={days} current={current} />
        </JumpAnchor>
        <JumpAnchor anchor="reportNutrients">
          <NutrientsCard report={report} targets={targets} today={today} />
        </JumpAnchor>
      </View>
    </View>
  );
};
