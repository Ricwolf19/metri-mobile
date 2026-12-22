import { Text, View } from 'react-native';

import { Button } from '@/components/ui';
import { HINT_TEXT } from '@/components/ui/typography';
import type { DayMarkKind, DayMarkStatus } from '@/db/schema';
import { useLiveQuery } from '@/db/useLiveQuery';
import { useT, type TranslationKey } from '@/i18n';
import { announce } from '@/lib/announce';

import { foodDayState, waterDayState, type FoodDayState, type WaterDayState } from '../day-marks';
import { clearDayMark, setDayMark } from '../day-marks.repo';
import { useDayMarks } from '../useDiary';
import { dayWaterQuery } from '../water.repo';

type Props = {
  kind: DayMarkKind;
  userId: string;
  /** The day the tab shows. */
  date: string;
  today: string;
  /** Food: how many entries the day holds (the tab's own read, `useDiary`). Water reads its
   * drinks itself. */
  entries?: number;
  /** Its place in the host card: the food's sits under a hairline, the water's under its buttons. */
  className?: string;
};

/** One thing the mark offers: a mark to set, or null to clear the one it carries. */
type Action = { label: TranslationKey; status: DayMarkStatus | null };

const LINE: Record<DayMarkKind, Partial<Record<FoodDayState, TranslationKey>>> = {
  food: {
    logged: 'dayMarks.foodLogged',
    fasted: 'dayMarks.foodFasted',
    unknown: 'dayMarks.foodUnknown',
    unlogged: 'dayMarks.foodUnlogged',
    open: 'dayMarks.foodOpen',
  },
  water: {
    logged: 'dayMarks.waterLogged',
    unknown: 'dayMarks.waterUnknown',
    unlogged: 'dayMarks.waterUnlogged',
    open: 'dayMarks.waterOpen',
  },
};

/** The kind's name, which each button carries for a screen reader: the two marks offer the same
 * words, one in the food card and one in the water card. */
const NAME: Record<DayMarkKind, TranslationKey> = { food: 'dayDetail.food', water: 'water.title' };

/** What a kind offers: clear a mark it carries, else mark it unknown — and, for food with
 * nothing logged, fasted (a fast beside food is no fast). */
const actionsFor = (kind: DayMarkKind, state: FoodDayState | WaterDayState): Action[] => {
  if (state === 'unknown' || state === 'fasted') return [{ label: 'dayMarks.clear', status: null }];
  const unknown: Action = { label: 'dayMarks.markUnknown', status: 'unknown' };
  return kind === 'food' && state !== 'logged'
    ? [unknown, { label: 'dayMarks.markFasted', status: 'fasted' }]
    : [unknown];
};

/**
 * The shown day's food OR water as the metrics read it, at the foot of the card it is about
 * (owner's request, 2026-12-21: the marks sat in a card of their own, apart from the food and the
 * water they mark): the food's under the day's calories (`DayTotalsCard`'s `mark`), the water's
 * under its add buttons (`WaterQuickAdd`'s). Each says the state in words and offers what the
 * entries cannot say: UNKNOWN — eaten or drunk but not (fully) logged, so the day leaves every
 * average while its entries stay — or, for food with nothing logged, FASTED, a real day of 0 kcal,
 * and the way to clear the mark. A past day with nothing logged already reads as unknown, and says
 * so with no mark written. Nothing for a day ahead: planned, never counted. The card shows every
 * change, so a mark is spoken, never toasted.
 */
export const DayMark = ({ kind, userId, date, today, entries = 0, className }: Props) => {
  const t = useT();
  const marks = useDayMarks(userId, date);
  // Deps are load-bearing: the user resolves after mount and the day is stepped. Water only, but
  // a hook is never conditional; the food card's read is the tab's.
  const { data: drinks } = useLiveQuery(dayWaterQuery(userId, date), [userId, date]);
  const state =
    kind === 'food'
      ? foodDayState({ date, today, entries, mark: marks.food })
      : waterDayState({ date, today, drinks: drinks.length, mark: marks.water });
  const line = LINE[kind][state];
  if (state === 'ahead' || !line) return null;
  const name = t(NAME[kind]);

  const act = (status: DayMarkStatus | null) => {
    if (status == null) {
      clearDayMark(userId, date, kind);
      announce(t('dayMarks.cleared'));
      return;
    }
    if (!setDayMark(userId, date, kind, status)) return;
    announce(
      t(
        kind === 'water'
          ? 'dayMarks.waterUnknown'
          : status === 'fasted'
            ? 'dayMarks.foodFasted'
            : 'dayMarks.foodUnknown',
      ),
    );
  };

  return (
    <View className={className}>
      <Text className={HINT_TEXT}>{t(line)}</Text>
      <View className="mt-2 flex-row flex-wrap gap-2">
        {actionsFor(kind, state).map((a) => (
          <Button
            key={a.label}
            label={t(a.label)}
            variant="outline"
            fullWidth={false}
            accessibilityLabel={`${name}: ${t(a.label)}`}
            onPress={() => act(a.status)}
          />
        ))}
      </View>
    </View>
  );
};
