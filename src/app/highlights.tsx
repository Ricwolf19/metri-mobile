import { Redirect, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { TopBar } from '@/components/TopBar';
import {
  ChipRow,
  Deferred,
  Screen,
  SCREEN_GUTTER,
  ScreenLead,
  SegmentedControl,
  Skeleton,
} from '@/components/ui';
import { useAuth } from '@/features/auth/auth-context';
import { HighlightsBody } from '@/features/highlights/components/HighlightsBody';
import { HIGHLIGHTS_MANUALS } from '@/features/highlights/manuals';
import { ManualButton } from '@/features/manuals/ManualButton';
import {
  defaultPeriod,
  isClosed,
  parsePeriod,
  periodsBetween,
  type Period,
  type PeriodKind,
} from '@/features/highlights/highlights';
import { firstRecordedDay } from '@/features/timeline/timeline.repo';
import { dateFromKey } from '@/features/training/dates';
import { useT } from '@/i18n';
import { useDateFormat } from '@/lib/useDateFormat';
import { useTodayKey } from '@/lib/useTodayKey';

/** The cards' room while the reads wait for the push to settle. */
const HighlightsSkeleton = () => (
  <View className="mt-6 gap-3">
    <Skeleton className="h-40 rounded-card" />
    <Skeleton className="h-28 rounded-card" />
    <Skeleton className="h-28 rounded-card" />
  </View>
);

/**
 * Highlights (owner's request, 2026-12-21): a month or a year of metri on one
 * page, Wrapped-style — the period picked by month or year, then the cards
 * (`HighlightsBody`). `?period=2026-11` or `?period=2026` opens one (the
 * inbox note of a closed month does); without it, the month just closed. All
 * worked out on the phone: `src/features/highlights/AGENTS.md`.
 */
const HighlightsScreen = () => {
  const t = useT();
  const { user } = useAuth();
  const userId = user?.id ?? '';
  const { period: param } = useLocalSearchParams<{ period?: string }>();
  const today = useTodayKey();
  const { monthYear } = useDateFormat();
  // Read once per lifter: only where the picker's options start.
  const first = useMemo(() => (userId ? firstRecordedDay(userId) : null), [userId]);
  const [picked, setPicked] = useState<Period | null>(() => parsePeriod(param));
  const period = useMemo(() => picked ?? defaultPeriod(first, today), [picked, first, today]);
  const options = periodsBetween(first, today, period.kind);
  // The period shown is always among the options, even one opened by a link.
  const items = (options.some((o) => o.key === period.key) ? options : [period, ...options]).map(
    (p) => {
      const label = p.kind === 'year' ? p.key : monthYear(dateFromKey(`${p.key}-01`));
      return {
        value: p.key,
        label: isClosed(p, today) ? label : t('highlights.soFar', { period: label }),
      };
    },
  );

  if (!user) return <Redirect href="/" />;

  const switchKind = (kind: PeriodKind) => {
    if (kind === period.kind) return;
    setPicked(
      kind === 'year'
        ? { kind, key: period.key.slice(0, 4) }
        : (periodsBetween(first, today, 'month').find((p) => p.key.startsWith(period.key)) ??
            defaultPeriod(first, today)),
    );
  };

  return (
    <Screen
      scroll
      contentClassName="px-5 pb-12"
      header={
        <TopBar
          showBack
          title={t('highlights.title')}
          right={<ManualButton manual={HIGHLIGHTS_MANUALS.highlights} />}
        />
      }
    >
      <ScreenLead text={t('highlights.lead')} />
      <SegmentedControl
        label={t('highlights.periodKind')}
        segments={[
          { value: 'month', label: t('highlights.month') },
          { value: 'year', label: t('highlights.year') },
        ]}
        value={period.kind}
        onChange={switchKind}
      />
      <View className="mt-3">
        <ChipRow
          items={items}
          value={period.key}
          onChange={(key) => setPicked(parsePeriod(key))}
          accessibilityLabel={t('highlights.periods')}
          bleed={SCREEN_GUTTER}
        />
      </View>
      <Deferred fallback={<HighlightsSkeleton />}>
        <HighlightsBody key={period.key} userId={userId} period={period} />
      </Deferred>
    </Screen>
  );
};

export default HighlightsScreen;
