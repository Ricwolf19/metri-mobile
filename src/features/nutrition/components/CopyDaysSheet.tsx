import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { useOpenKey } from '@/components/form';
import { ChevronLeftIcon, ChevronRightIcon } from '@/components/icons';
import { IconButton, ScrollArea, Sheet, useSheetHeader } from '@/components/ui';
import { CONTROL_FONT_SCALE, ITEM_TITLE, LABEL_TEXT, LEAD_TEXT } from '@/components/ui/typography';
import { DAY_LETTERS } from '@/features/training/labels';
import { dateFromKey, localDateKey } from '@/features/training/dates';
import { useI18n, useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { useDateFormat } from '@/lib/useDateFormat';
import { useTheme } from '@/theme/theme-context';

import type { CopySource } from '../food-copy.repo';
import { useCopyToDays } from '../useCopyToDays';
import {
  copyBounds,
  defaultCopyDays,
  monthGrid,
  monthOf,
  shiftMonth,
  toggleDay,
} from '../copy-days';

type FormProps = {
  /** The day the copy comes from: the picks start on the next one, and it is never a target. */
  from: string;
  /** What is copied, and where it lands, in a sentence. */
  lead: string;
  /** The days picked, in calendar order. The host writes and says how it went. */
  onCopy: (days: string[]) => void;
};

/**
 * Where a copy goes: a month at a time, Monday first, any number of days picked (the day after
 * the source to start with — FatSecret's "copy foods", which it charges for). A picked day is a
 * filled disc and the source day a ring, so neither leans on colour; each day is a 44 dp
 * checkbox a screen reader names by its date. The copy is its sheet's header ✓, whose name says
 * where it copies to.
 */
export const CopyDaysForm = ({ from, lead, onCopy }: FormProps) => {
  const t = useT();
  const { locale } = useI18n();
  const { dateKey, monthYear } = useDateFormat();
  const { muted } = useTheme();
  // Read once per opening (the form is keyed by it): the bounds never move under a finger.
  const [today] = useState(() => localDateKey());
  const bounds = copyBounds(today);
  const [days, setDays] = useState(() => defaultCopyDays(from, today));
  const [month, setMonth] = useState(() => monthOf(days[0] ?? from));
  // One copy per opening: a second tap while the sheet falls would copy twice.
  const [sent, setSent] = useState(false);

  const canPrev = shiftMonth(month, -1) >= monthOf(bounds.from);
  const canNext = shiftMonth(month, 1) <= monthOf(bounds.to);
  const label =
    days.length === 1
      ? t('foodCopy.copyTo', { date: dateKey(days[0]) })
      : days.length > 1
        ? t('foodCopy.copyToDays', { n: days.length })
        : t('foodCopy.copy');
  useSheetHeader({
    onApply: () => {
      if (sent || !days.length) return;
      setSent(true);
      haptic('confirm');
      onCopy(days);
    },
    applyLabel: label,
    applyDisabled: !days.length || sent,
  });

  return (
    <View>
      <Text className={LEAD_TEXT}>{lead}</Text>

      <View className="mt-4 flex-row items-center justify-between">
        <IconButton
          icon={<ChevronLeftIcon color={muted} size={18} />}
          onPress={() => setMonth(shiftMonth(month, -1))}
          disabled={!canPrev}
          accessibilityLabel={t('foodCopy.prevMonth')}
        />
        <Text
          accessibilityLiveRegion="polite"
          maxFontSizeMultiplier={CONTROL_FONT_SCALE}
          className={ITEM_TITLE}
        >
          {monthYear(dateFromKey(`${month}-01`))}
        </Text>
        <IconButton
          icon={<ChevronRightIcon color={muted} size={18} />}
          onPress={() => setMonth(shiftMonth(month, 1))}
          disabled={!canNext}
          accessibilityLabel={t('foodCopy.nextMonth')}
        />
      </View>

      <View className="mt-3 flex-row" importantForAccessibility="no-hide-descendants">
        {(DAY_LETTERS[locale] ?? DAY_LETTERS.en).map((letter, i) => (
          <Text
            key={i}
            maxFontSizeMultiplier={CONTROL_FONT_SCALE}
            className={`flex-1 text-center ${LABEL_TEXT}`}
          >
            {letter}
          </Text>
        ))}
      </View>
      {monthGrid(month).map((week, w) => (
        <View key={w} className="flex-row">
          {week.map((day, i) => {
            if (!day) return <View key={i} className="flex-1" />;
            const picked = days.includes(day);
            const source = day === from;
            const outside = day < bounds.from || day > bounds.to;
            return (
              <Pressable
                key={day}
                onPress={() => {
                  haptic('tick');
                  setDays(toggleDay(days, day));
                }}
                disabled={source || outside}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: picked, disabled: source || outside }}
                accessibilityLabel={
                  source ? t('foodCopy.sourceDay', { date: dateKey(day) }) : dateKey(day)
                }
                className="min-h-11 flex-1 items-center justify-center"
              >
                <View
                  className={[
                    'h-9 w-9 items-center justify-center rounded-full',
                    picked ? 'bg-lime-400' : source ? 'border border-ink-400' : '',
                  ].join(' ')}
                >
                  <Text
                    maxFontSizeMultiplier={CONTROL_FONT_SCALE}
                    className={[
                      'text-sm',
                      picked
                        ? 'font-sans-bold text-ink-950'
                        : outside || source
                          ? 'text-ink-500'
                          : 'text-ink-100',
                      // Today underlined: a mark of its own, never a colour.
                      day === today ? 'font-sans-bold underline' : '',
                    ].join(' ')}
                  >
                    {Number(day.slice(8))}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
};

type SheetProps = FormProps & { visible: boolean; onClose: () => void };

/** The copy on its own sheet: an entry's, or a whole day's. A fresh pick on every opening. */
const CopyDaysSheet = ({ visible, onClose, ...form }: SheetProps) => {
  const t = useT();
  const openKey = useOpenKey(visible);
  return (
    <Sheet visible={visible} onClose={onClose} title={t('foodCopy.action')}>
      <ScrollArea inSheet>
        <CopyDaysForm key={openKey} {...form} />
      </ScrollArea>
    </Sheet>
  );
};

type EntriesProps = Omit<SheetProps, 'onCopy'> & {
  userId: string;
  /** What is copied: an entry, a meal's entries or a day's. */
  entries: readonly CopySource[];
};

/** The copy sheet that writes: the entries to every day picked, then it closes and says where. */
export const CopyEntriesSheet = ({ userId, entries, onClose, ...sheet }: EntriesProps) => {
  const copyToDays = useCopyToDays(userId);
  return (
    <CopyDaysSheet
      {...sheet}
      onClose={onClose}
      onCopy={(days) => {
        copyToDays(entries, days);
        onClose();
      }}
    />
  );
};
