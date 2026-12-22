import { FlashList } from '@shopify/flash-list';
import { useState } from 'react';
import { Text, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';

import {
  Button,
  ChipRow,
  EmptyState,
  FadeInUp,
  SCREEN_GUTTER,
  ScreenLead,
  SectionLabel,
  TOP_BAR_GAP,
  type ChipItem,
} from '@/components/ui';
import { HINT_TEXT, ITEM_TITLE, withInk } from '@/components/ui/typography';
import { addDays } from '@/features/body/weekly';
import { dateFromKey } from '@/features/training/dates';
import { useT, type TranslationKey } from '@/i18n';
import type { Units } from '@/lib/storage';
import { useDateFormat } from '@/lib/useDateFormat';

import {
  TIMELINE_FILTERS,
  timelineItems,
  type TimelineEvent,
  type TimelineFilter,
} from '../events';
import { RAIL_WIDTH, RailLine } from './Rail';
import { TimelineEventRow } from './TimelineEventRow';

const FILTER_KEY: Record<TimelineFilter, TranslationKey> = {
  all: 'timeline.filter.all',
  training: 'timeline.filter.training',
  records: 'timeline.filter.records',
  body: 'timeline.filter.body',
  nutrition: 'timeline.filter.nutrition',
  photos: 'timeline.filter.photos',
};

/** A day's name: an item's weight, a step under the events' own ink, so the day reads as a heading. */
const DAY_TITLE = withInk(ITEM_TITLE, 'text-ink-300');

/** A day's heading on the rail: a small ring, then the day — "Today", "Yesterday", else its date. */
const DayHeading = ({ label }: { label: string }) => (
  <View className="flex-row items-center pb-1 pt-3">
    <View style={{ width: RAIL_WIDTH }} className="items-center self-stretch justify-center">
      <RailLine />
      <View className="h-2.5 w-2.5 rounded-full border-2 border-ink-500 bg-ink-900" />
    </View>
    <Text accessibilityRole="header" className={DAY_TITLE} numberOfLines={1}>
      {label}
    </Text>
  </View>
);

/**
 * The timeline as one virtualized list that IS the scroller (src/components/AGENTS.md "Lists"):
 * the lead and the filter chips ride as its header, a month heading opens each month, a day
 * heading each day, then the day's events on the rail; "Load earlier" closes it while anything
 * older is recorded. The chips only narrow what was read — they never read more.
 */
export const TimelineList = ({
  events,
  from,
  today,
  hasEarlier,
  empty,
  photosLocked,
  units,
  gymUnits,
  onLoadEarlier,
  openerFor,
  onScroll,
}: {
  events: readonly TimelineEvent[];
  /** The window's first day. */
  from: string;
  today: string;
  hasEarlier: boolean;
  /** Nothing recorded, ever. */
  empty: boolean;
  photosLocked: boolean;
  units: Units;
  gymUnits: Units;
  onLoadEarlier: () => void;
  /** What a tap on an event does; null for one with nowhere to go. */
  openerFor: (event: TimelineEvent) => (() => void) | null;
  onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => void;
}) => {
  const t = useT();
  const { dateKey, monthYear } = useDateFormat();
  const [filter, setFilter] = useState<TimelineFilter>('all');
  const items = timelineItems(events, filter);
  const filters: ChipItem<TimelineFilter>[] = TIMELINE_FILTERS.map((value) => ({
    value,
    label: t(FILTER_KEY[value]),
  }));
  const yesterday = addDays(today, -1);
  const dayLabel = (date: string) =>
    date === today
      ? t('timeline.today')
      : date === yesterday
        ? t('timeline.yesterday')
        : dateKey(date);

  const header = (
    <View className="pb-1">
      <ScreenLead text={t('timeline.lead')} />
      {empty ? null : (
        <ChipRow
          items={filters}
          value={filter}
          onChange={setFilter}
          bleed={SCREEN_GUTTER}
          accessibilityLabel={t('timeline.filtersLabel')}
        />
      )}
    </View>
  );

  const footer = empty ? null : (
    <View className="mt-4 items-center gap-2">
      {hasEarlier ? (
        <>
          <Text className={`text-center ${HINT_TEXT}`}>
            {t('timeline.since', { date: dateKey(from) })}
          </Text>
          <Button label={t('timeline.loadEarlier')} variant="secondary" onPress={onLoadEarlier} />
        </>
      ) : items.length ? (
        <Text className={`text-center ${HINT_TEXT}`}>{t('timeline.start')}</Text>
      ) : null}
    </View>
  );

  const emptyHint = empty
    ? t('timeline.empty')
    : filter === 'all'
      ? t('timeline.windowEmpty', { date: dateKey(from) })
      : t('timeline.filterEmpty', { date: dateKey(from) });

  return (
    // The list arrives from its skeleton with a calm native fade (`FadeInUp`, an `entering`
    // animation: its resting state is visible whether or not it runs).
    <FadeInUp style={{ flex: 1 }}>
      <FlashList
        data={items}
        keyExtractor={(item) => item.key}
        getItemType={(item) => (item.type === 'event' ? `event:${item.event.kind}` : item.type)}
        showsVerticalScrollIndicator={false}
        // The chips scroll sideways: Android 12+'s stretch caught the next swipe after a drag.
        overScrollMode="never"
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={{
          paddingHorizontal: SCREEN_GUTTER,
          paddingTop: TOP_BAR_GAP,
          paddingBottom: 40,
        }}
        ListHeaderComponent={header}
        ListFooterComponent={footer}
        ListEmptyComponent={
          <View className="mt-4">
            <EmptyState hint={emptyHint} />
          </View>
        }
        renderItem={({ item }) => {
          if (item.type === 'month') {
            return (
              <SectionLabel label={monthYear(dateFromKey(`${item.month}-01`))} className="mt-6" />
            );
          }
          if (item.type === 'day') return <DayHeading label={dayLabel(item.date)} />;
          return (
            <TimelineEventRow
              event={item.event}
              lastOfDay={item.lastOfDay}
              photosLocked={photosLocked}
              units={units}
              gymUnits={gymUnits}
              onOpen={openerFor(item.event)}
            />
          );
        }}
      />
    </FadeInUp>
  );
};
