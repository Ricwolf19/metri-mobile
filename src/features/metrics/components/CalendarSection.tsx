import { useState } from 'react';

import { ChevronDownIcon, ChevronUpIcon } from '@/components/icons';
import { SectionLabel } from '@/components/ui';
import { HighlightsEntryCard } from '@/features/highlights/components/HighlightsEntryCard';
import { SectionAction } from '@/features/home/components/SectionAction';
import { useHomeClock } from '@/features/home/useHomeClock';
import { ManualButton } from '@/features/manuals/ManualButton';
import { TrainingCalendar } from '@/features/training/components/TrainingCalendar';
import { WeekStrip } from '@/features/training/components/WeekStrip';
import { TRAINING_MANUALS } from '@/features/training/manuals';
import { useT } from '@/i18n';

import { TimelineCard } from './TimelineCard';

/**
 * The calendar, first on Metrics (owner's call, 2026-12-03: moved from Home):
 * the week strip, which opens into the month (`TrainingCalendar`) from the
 * control on the section's own title line, and back. Either way a day opens its
 * detail sheet, as it does everywhere a day is drawn. Under it, the way into
 * the timeline and into Highlights (the month or the year, 2026-12-21). The
 * day is read on focus AND on foreground (`useHomeClock`):
 * the tabs stay mounted, so a phone left on Metrics overnight still marks today.
 */
export const CalendarSection = () => {
  const t = useT();
  const { today } = useHomeClock();
  const [month, setMonth] = useState(false);

  return (
    <>
      <SectionLabel
        label={t('home.calendar')}
        anchor="calendar"
        info={<ManualButton manual={TRAINING_MANUALS.calendar} />}
        className="mt-0"
        right={
          <SectionAction
            label={t(month ? 'home.showWeeks' : 'home.showMonth')}
            Icon={month ? ChevronUpIcon : ChevronDownIcon}
            expanded={month}
            onPress={() => setMonth((open) => !open)}
          />
        }
      />
      {month ? <TrainingCalendar today={today} /> : <WeekStrip today={today} />}
      <TimelineCard />
      <HighlightsEntryCard />
    </>
  );
};
