import { useState } from 'react';
import { Text, View } from 'react-native';

import { TopBar } from '@/components/TopBar';
import { Card, Screen, SectionLabel, Stepper, SwitchRow } from '@/components/ui';
import { CONTROL_FONT_SCALE, HINT_TEXT } from '@/components/ui/typography';
import { TrainingCalendarCard } from '@/features/calendar/TrainingCalendarCard';
import { DIARY_REMINDER_HOUR } from '@/features/notifications/diary-reminder';
import {
  EVENT_GROUPS,
  NOTIFICATION_EVENTS,
  type EventConfig,
  type NotificationEvent,
} from '@/features/notifications/events';
import { getEventConfig, syncNotificationEvents } from '@/features/notifications/policies';
import {
  MONTH_DAY_MAX,
  monthDayOf,
  monthDaysOf,
  TIMES_PER_MONTH_MAX,
  timesPerMonthOf,
  toggleWeekday,
} from '@/features/notifications/schedule-entries';
import { TIP_WINDOW } from '@/features/notifications/tips';
import { StartTimeField } from '@/features/training/components/StartTimeField';
import { WeekdayChips } from '@/features/training/components/WeekdayChips';
import { formatClockTime, fromHourMinute, toHourMinute } from '@/features/training/schedule';
import { useT } from '@/i18n';
import { listSeparator } from '@/lib/number-format';
import { settings } from '@/lib/storage';
import { useClockFormat } from '@/lib/useClockFormat';
import { useNumberFormat } from '@/lib/useNumberFormat';

/** A control's name inside a card: the form fields' label, never a section heading. */
const FieldLabel = ({ label, className }: { label: string; className?: string }) => (
  <Text
    maxFontSizeMultiplier={CONTROL_FONT_SCALE}
    className={[
      'font-mono-medium text-xs uppercase tracking-wider text-ink-300',
      className ?? '',
    ].join(' ')}
  >
    {label}
  </Text>
);

const EventCard = ({ event }: { event: NotificationEvent }) => {
  const t = useT();
  const { style } = useNumberFormat();
  const clock = useClockFormat();
  const [cfg, setCfg] = useState<EventConfig>(() => getEventConfig(event));
  const [timeOpen, setTimeOpen] = useState(false);

  const update = (patch: Partial<EventConfig>) => {
    const next = { ...cfg, ...patch };
    setCfg(next);
    settings.setEventConfig(event.id, next);
    void syncNotificationEvents();
  };

  const detail = () => {
    switch (event.tuning) {
      case 'evening':
        return (
          <Text className={HINT_TEXT}>
            {t('notifEvent.diaryWhen', {
              time: formatClockTime(DIARY_REMINDER_HOUR * 60, clock),
            })}
          </Text>
        );
      case 'daily-random':
        return (
          <Text className={HINT_TEXT}>
            {t('notifEvent.tipsWindow', {
              from: formatClockTime(TIP_WINDOW.from, clock),
              to: formatClockTime(TIP_WINDOW.to, clock),
            })}
          </Text>
        );
      case 'monthly': {
        const timesLabel = t('notifEvent.timesPerMonth');
        const times = timesPerMonthOf(cfg);
        // More than once a month, the day picked is where the spread starts: day 20 twice a
        // month lands on the 6th and the 20th.
        const dayLabel = t(times > 1 ? 'notifEvent.startingDay' : 'notifEvent.monthDay');
        return (
          <>
            <FieldLabel label={timesLabel} />
            <View className="mt-2">
              <Stepper
                value={times}
                min={1}
                max={TIMES_PER_MONTH_MAX}
                onChange={(timesPerMonth) => update({ timesPerMonth })}
                decLabel={t('common.decreaseNamed', { label: timesLabel })}
                incLabel={t('common.increaseNamed', { label: timesLabel })}
              />
            </View>
            <FieldLabel label={dayLabel} className="mt-5" />
            <View className="mt-2">
              <Stepper
                value={monthDayOf(cfg)}
                min={1}
                max={MONTH_DAY_MAX}
                onChange={(monthDay) => update({ monthDay })}
                decLabel={t('common.decreaseNamed', { label: dayLabel })}
                incLabel={t('common.increaseNamed', { label: dayLabel })}
              />
            </View>
            {times > 1 ? (
              <Text className={`mt-2 ${HINT_TEXT}`}>
                {t('notifEvent.monthDays', { days: monthDaysOf(cfg).join(listSeparator(style)) })}
              </Text>
            ) : null}
            <FieldLabel label={t('notifEvent.time')} className="mt-5" />
            <StartTimeField
              value={fromHourMinute(cfg.hour, cfg.minute)}
              open={timeOpen}
              onToggle={() => setTimeOpen(!timeOpen)}
              onChange={(startMinute) => update(toHourMinute(startMinute))}
            />
          </>
        );
      }
      case 'weekly':
        return (
          <>
            <FieldLabel label={t('notifEvent.days')} />
            <View className="mt-2">
              <WeekdayChips
                selected={cfg.weekdays}
                onPress={(weekday) => update({ weekdays: toggleWeekday(cfg.weekdays, weekday) })}
              />
            </View>
            <FieldLabel label={t('notifEvent.time')} className="mt-5" />
            <StartTimeField
              value={fromHourMinute(cfg.hour, cfg.minute)}
              open={timeOpen}
              onToggle={() => setTimeOpen(!timeOpen)}
              onChange={(startMinute) => update(toHourMinute(startMinute))}
            />
          </>
        );
    }
  };

  return (
    <Card>
      <SwitchRow
        title={t(event.titleKey)}
        body={t(event.descKey)}
        value={cfg.enabled}
        onValueChange={(enabled) => update({ enabled })}
      />
      {/* The hairline is ink-700: ink-800 is the card's own fill, so it never showed. */}
      {cfg.enabled ? <View className="mt-4 border-t border-ink-700 pt-4">{detail()}</View> : null}
    </Card>
  );
};

/**
 * Notification settings, one section per subject: every notification at once,
 * then each group of the catalogue (`EVENT_GROUPS`), then the phone calendar,
 * which is not a notification and so outlives the master switch. Every section
 * is a `SectionLabel` with a hint; a control inside a card is named by a field
 * label, never by another heading. The catalogue itself is feature-owned — the
 * user tunes events, never adds them.
 */
const Notifications = () => {
  const t = useT();
  const [masterOn, setMasterOn] = useState(settings.getNotificationsEnabled());

  const onMasterToggle = (value: boolean) => {
    setMasterOn(value);
    settings.setNotificationsEnabled(value);
    void syncNotificationEvents();
  };

  return (
    <Screen
      scroll
      contentClassName="px-5 pb-12"
      header={<TopBar showBack title={t('menu.notifications')} />}
    >
      {/* One switch, its heading's lone companion: no card (the events below each keep
          theirs — a switch and, once on, its own settings). */}
      <SectionLabel label={t('notifGroup.all')} className="mt-0" />
      <SwitchRow
        title={t('profile.notificationsLabel')}
        body={t('profile.notificationsHint')}
        value={masterOn}
        onValueChange={onMasterToggle}
      />

      {masterOn
        ? EVENT_GROUPS.map(({ group, labelKey, hintKey }) => {
            const events = NOTIFICATION_EVENTS.filter((e) => e.group === group);
            if (!events.length) return null;
            return (
              <View key={group}>
                <SectionLabel label={t(labelKey)} hint={t(hintKey)} />
                <View className="gap-3">
                  {events.map((event) => (
                    <EventCard key={event.id} event={event} />
                  ))}
                </View>
              </View>
            );
          })
        : null}

      {/* Not a notification, so the master switch leaves it be. */}
      <TrainingCalendarCard />
    </Screen>
  );
};

export default Notifications;
