import { Redirect, useRouter } from 'expo-router';
import { useState, type ComponentProps } from 'react';

import { TopBar } from '@/components/TopBar';
import { Deferred, Screen, useScrollEdge } from '@/components/ui';
import { useAuth } from '@/features/auth/auth-context';
import type { TimelineEvent } from '@/features/timeline/events';
import { TimelineList } from '@/features/timeline/components/TimelineList';
import { TimelineSkeleton } from '@/features/timeline/components/TimelineSkeleton';
import { usePhotosLocked } from '@/features/timeline/usePhotosLocked';
import { useTimeline } from '@/features/timeline/useTimeline';
import { DayDetailSheet } from '@/features/training/components/DayDetailSheet';
import { useT } from '@/i18n';
import { useTodayKey } from '@/lib/useTodayKey';
import { useEquipmentUnits, useUnits } from '@/lib/useUnits';

/** The list and its reads: mounted once the push has settled, the skeleton holding the page meanwhile. */
const TimelineContent = ({
  userId,
  onScroll,
  onOpenDay,
}: {
  userId: string;
  onScroll: ComponentProps<typeof TimelineList>['onScroll'];
  onOpenDay: (date: string) => void;
}) => {
  const router = useRouter();
  const today = useTodayKey();
  const { units } = useUnits();
  const { units: gymUnits } = useEquipmentUnits();
  const photosLocked = usePhotosLocked();
  const timeline = useTimeline(userId);

  // Each event opens what already exists for it; nothing here edits.
  const openerFor = (event: TimelineEvent): (() => void) | null => {
    switch (event.kind) {
      case 'session':
        return () =>
          router.push({ pathname: '/training/summary/[id]', params: { id: event.logId } });
      case 'checkin':
        // Its page sits behind the privacy lock like every progress screen.
        return () =>
          router.push({ pathname: '/progress/checkin/[id]', params: { id: event.checkinId } });
      case 'weighIn':
      case 'tape':
        // The check-in opens on that day, its readings loaded to correct.
        return () => router.push({ pathname: '/body/checkin', params: { date: event.date } });
      case 'food':
        // The day sheet reads that date's diary and water (and the day's training).
        return () => onOpenDay(event.date);
      case 'phase':
        return event.active ? () => router.push('/body/calendar') : null;
      case 'program':
        return event.name != null
          ? () =>
              router.push({ pathname: '/training/program/[id]', params: { id: event.programId } })
          : null;
      case 'injury':
        // Read from the problem's own row: a deleted one has no events left.
        return () =>
          router.push({ pathname: '/training/injury/[id]', params: { id: event.injuryId } });
    }
  };

  return (
    <TimelineList
      events={timeline.events}
      from={timeline.from}
      today={today}
      hasEarlier={timeline.hasEarlier}
      empty={timeline.empty}
      photosLocked={photosLocked}
      units={units}
      gymUnits={gymUnits}
      onLoadEarlier={timeline.loadEarlier}
      openerFor={openerFor}
      onScroll={onScroll}
    />
  );
};

/**
 * The timeline: everything metri recorded, newest first, on one rail — the
 * sessions with their records, weigh-ins with the week's trend, tape with each
 * site's change, photo check-ins (no thumbnail while the photos are locked),
 * food days against the phase's target, and the phases and programs begun and
 * ended (`src/features/timeline/AGENTS.md`).
 */
const Timeline = () => {
  const t = useT();
  const { user } = useAuth();
  // The list scrolls itself: it tells the bar when rows pass under it.
  const edge = useScrollEdge();
  const [day, setDay] = useState<string | null>(null);

  if (!user) return <Redirect href="/" />;

  return (
    <Screen
      edges={['top']}
      header={<TopBar showBack title={t('timeline.title')} />}
      scrollEdge={edge}
    >
      <Deferred fallback={<TimelineSkeleton />}>
        <TimelineContent userId={user.id} onScroll={edge.onScroll} onOpenDay={setDay} />
      </Deferred>
      <DayDetailSheet date={day} onClose={() => setDay(null)} />
    </Screen>
  );
};

export default Timeline;
