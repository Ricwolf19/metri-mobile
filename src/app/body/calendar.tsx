import { Pressable, Text, View } from 'react-native';

import { TopBar } from '@/components/TopBar';
import { Card, EmptyState, Screen, SectionLabel, useDialog } from '@/components/ui';
import { BODY_TEXT, CONTROL_FONT_SCALE, ITEM_TITLE, META_TEXT } from '@/components/ui/typography';
import { useAuth } from '@/features/auth/auth-context';
import { applyAdjustment } from '@/features/body/body-goals.repo';
import { judgedTrend, type WeekStatus } from '@/features/body/calendar';
import { suggestAdjustment } from '@/features/body/targets';
import { useBodyLog } from '@/features/body/useBodyLog';
import { fromKg } from '@/features/training/progression';
import { useT } from '@/i18n';
import { announce } from '@/lib/announce';
import { settings } from '@/lib/storage';
import { useDateFormat } from '@/lib/useDateFormat';
import { useNumberFormat } from '@/lib/useNumberFormat';

const STATUS_CLASS: Record<WeekStatus, string> = {
  ahead: 'text-brand',
  on: 'text-brand',
  behind: 'text-amber-500',
  'low-data': 'text-ink-400',
  pending: 'text-ink-500',
};

/** The phase week by week: the weight the plan asked for, next to what happened. */
const BodyCalendar = () => {
  const t = useT();
  const dialog = useDialog();
  const { user } = useAuth();
  const { dateKey } = useDateFormat();
  const { num } = useNumberFormat();
  const units = settings.getUnits();
  const log = useBodyLog(user?.id ?? '', user?.sex ?? null);
  const goal = log.goal;

  const past = log.calendar.filter((r) => r.week < log.currentWeek);
  const step = goal
    ? suggestAdjustment({
        trend: judgedTrend(past),
        phase: goal.phase,
        targetKcal: goal.targetKcal,
      })
    : null;
  // One proposal per fortnight: a step just applied needs its own two weeks.
  const lastAdjusted = goal?.adjustments?.[goal.adjustments.length - 1]?.date ?? null;
  const canAdjust =
    step != null && (!lastAdjusted || lastAdjusted < (past[past.length - 2]?.weekStart ?? ''));

  const onAdjust = () => {
    if (!goal || step == null) return;
    dialog.confirm({
      title: t('goal.adjustTitle'),
      message: t(step < 0 ? 'goal.adjustLess' : 'goal.adjustMore', { n: Math.abs(step) }),
      confirmLabel: t('goal.adjustConfirm'),
      onConfirm: () => {
        applyAdjustment(goal, log.today, step);
        announce(t('goal.adjusted'));
      },
    });
  };

  return (
    <Screen
      scroll
      contentClassName="px-5 pb-10"
      header={
        <TopBar showBack title={t('goal.calendarTitle')} subtitle={t('goal.calendarSubtitle')} />
      }
    >
      {!goal ? (
        <View className="mt-4">
          <EmptyState hint={t('goal.calendarEmpty')} />
        </View>
      ) : (
        <>
          {canAdjust ? (
            <Card className="mt-2 border-amber-500/40">
              <Text className={BODY_TEXT}>{t('goal.adjustPrompt')}</Text>
              {/* A pressable 44 dp tall: the bare line of text took a 20 dp tap. */}
              <Pressable
                onPress={onAdjust}
                accessibilityRole="button"
                className="min-h-11 justify-center self-start"
              >
                <Text className="text-sm font-sans-semibold text-brand">{t('goal.adjustCta')}</Text>
              </Pressable>
            </Card>
          ) : null}

          <SectionLabel
            label={t('goal.weekByWeek')}
            hint={t('goal.weekByWeekHint', { unit: units })}
          />
          <Card className="gap-0 py-1">
            {/* The columns' names, for the eye: each row speaks its own. */}
            <View
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              className="flex-row items-end gap-2 pb-1 pt-2"
            >
              <View className="min-w-0 flex-1" />
              <Text
                maxFontSizeMultiplier={CONTROL_FONT_SCALE}
                className={`min-w-14 text-right ${META_TEXT}`}
              >
                {t('goal.colTarget')}
              </Text>
              <Text
                maxFontSizeMultiplier={CONTROL_FONT_SCALE}
                className={`min-w-14 text-right ${META_TEXT}`}
              >
                {t('goal.colActual')}
              </Text>
              <Text
                maxFontSizeMultiplier={CONTROL_FONT_SCALE}
                className={`min-w-20 text-right ${META_TEXT}`}
              >
                {t('goal.colStatus')}
              </Text>
            </View>
            {log.calendar.map((row) => (
              <View
                key={row.week}
                accessible
                accessibilityLabel={t('goal.weekRow', {
                  n: row.week + 1,
                  target: `${num(fromKg(row.targetKg, units))} ${units}`,
                  actual:
                    row.actualKg != null
                      ? `${num(fromKg(row.actualKg, units))} ${units}`
                      : t('goal.noActual'),
                  status:
                    row.status === 'pending' ? t('goal.noActual') : t(`goal.status.${row.status}`),
                })}
                className="flex-row items-center gap-2 border-t border-ink-700 py-3"
              >
                <View className="min-w-0 flex-1">
                  <Text className={ITEM_TITLE}>{t('goal.weekN', { n: row.week + 1 })}</Text>
                  <Text className={META_TEXT}>{dateKey(row.weekStart)}</Text>
                </View>
                <Text className="min-w-14 text-right text-sm text-ink-300">
                  {num(fromKg(row.targetKg, units))}
                </Text>
                <Text className="min-w-14 text-right text-sm font-sans-semibold text-ink-50">
                  {row.actualKg != null ? num(fromKg(row.actualKg, units)) : '—'}
                </Text>
                <Text
                  className={['min-w-20 text-right text-xs', STATUS_CLASS[row.status]].join(' ')}
                >
                  {t(`goal.status.${row.status}`)}
                </Text>
              </View>
            ))}
          </Card>
        </>
      )}
    </Screen>
  );
};

export default BodyCalendar;
