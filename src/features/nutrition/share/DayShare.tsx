import { useState } from 'react';

import { useOpenKey } from '@/components/form';
import { ShareIcon } from '@/components/icons';
import { Button, Sheet } from '@/components/ui';
import type { Meal } from '@/db/schema';
import { useAuth } from '@/features/auth/auth-context';
import { CardComposer, type SharePage } from '@/features/share/ShareComposer';
import { dateFromKey } from '@/features/training/dates';
import { useI18n, useT } from '@/i18n';
import { useDateFormat } from '@/lib/useDateFormat';
import { useNumberFormat } from '@/lib/useNumberFormat';
import { useTheme } from '@/theme/theme-context';

import { dayLabels } from '../components/report-days';
import type { DayMarks } from '../day-marks';
import { MEALS, sumTotals, type Totals } from '../diary';
import { weekDays, weekStartOf, type Targets } from '../reports';
import { useWeekReport } from '../useDiary';
import { useWater } from '../useWater';
import { dayShareModel, foodWeekShareModel, weekShareable } from './models';

type Props = {
  userId: string;
  /** The day the tab shows. */
  date: string;
  today: string;
  /** The weight the water target is worked out on, as the water card reads it. */
  weightKg: number | null;
  /** The tab's own read of the day (`useDiary`). */
  diary: { entries: readonly unknown[]; meals: Record<Meal, readonly Totals[]>; totals: Totals };
  /** The phase's targets, or null — the tab passes null on a day whose food is unknown, which is
   * never judged against them. */
  targets: Targets | null;
  /** The day's marks (`useDayMarks`): water marked unknown is left off the card. */
  marks: DayMarks;
};

/**
 * The composer's pages for the day shown: the day, then the week it sits in
 * (once anything in it was eaten). Mounted only while the sheet is up, so the
 * week and the water are read only then.
 */
const DayComposer = ({ userId, date, today, weightKg, diary, targets, marks }: Props) => {
  const t = useT();
  const { locale } = useI18n();
  const { style } = useNumberFormat();
  const { dayMonth } = useDateFormat();
  const { user } = useAuth();
  // The water card's own read, so the card and the screen give the same target.
  const water = useWater(
    userId,
    date,
    weightKg ?? user?.weightKg ?? null,
    user?.activityLevel ?? null,
  );
  const start = weekStartOf(date);
  const report = useWeekReport(userId, start, today);
  const labels = dayLabels([date, ...weekDays(start)], { t, locale, dayMonth });
  const mealKcal = Object.fromEntries(
    MEALS.map((m) => [m, sumTotals(diary.meals[m]).kcal]),
  ) as Record<Meal, number>;

  const pages: SharePage[] = [
    {
      key: 'day',
      label: t('nutritionShare.page.day'),
      model: (format) =>
        dayShareModel({
          totals: diary.totals,
          mealKcal,
          targets,
          water:
            marks.water === 'unknown' ? null : { ml: water.totalMl, targetMl: water.target.ml },
          dayTitle: labels[0].long,
          // A day after today is planned, not eaten (`copy-days.ts`).
          when: date === today ? 'today' : date > today ? 'planned' : 'past',
          format,
          t,
          style,
        }),
    },
  ];
  if (weekShareable(report)) {
    pages.push({
      key: 'week',
      label: t('nutritionShare.page.week'),
      model: (format) =>
        foodWeekShareModel({
          report,
          targets,
          dayLabels: labels.slice(1).map((l) => l.short),
          weekTitle: t('share.weekOf', { date: dayMonth(dateFromKey(start)) }),
          format,
          t,
          style,
        }),
    });
  }
  return <CardComposer title={t('nutritionShare.title')} pages={pages} />;
};

/**
 * "Share this day" under the day's meals (owner's call, 2026-12-03): a card of
 * what was eaten — the calories against the phase, the macros and water, the
 * meals — and of its week, made on the phone and handed to the share sheet.
 * Nothing to share until something is logged.
 */
export const DayShare = (props: Props) => {
  const t = useT();
  const { muted } = useTheme();
  const [open, setOpen] = useState(false);
  // The sheet mounts on the first tap: a day only read never builds a card.
  const [asked, setAsked] = useState(false);
  const openKey = useOpenKey(open);
  if (!props.diary.entries.length) return null;
  return (
    <>
      <Button
        label={t('nutritionShare.action')}
        variant="ghost"
        leftIcon={<ShareIcon color={muted} size={18} />}
        onPress={() => {
          setAsked(true);
          setOpen(true);
        }}
      />
      {asked ? (
        <Sheet visible={open} onClose={() => setOpen(false)}>
          <DayComposer key={openKey} {...props} />
        </Sheet>
      ) : null}
    </>
  );
};
