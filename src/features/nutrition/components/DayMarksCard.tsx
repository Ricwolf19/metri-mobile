import { Text, View } from 'react-native';

import { CutleryIcon, DropletIcon } from '@/components/icons';
import { Card } from '@/components/ui';
import { CARD_TITLE, HINT_TEXT } from '@/components/ui/typography';
import type { DayMarkKind, DayMarkStatus } from '@/db/schema';
import { useLiveQuery } from '@/db/useLiveQuery';
import { useT, type TranslationKey } from '@/i18n';
import { announce } from '@/lib/announce';
import { useTheme } from '@/theme/theme-context';

import { waterColor } from '../colors';
import { foodDayState, waterDayState, type FoodDayState, type WaterDayState } from '../day-marks';
import { clearDayMark, setDayMark } from '../day-marks.repo';
import { useDayMarks } from '../useDiary';
import { dayWaterQuery } from '../water.repo';
import { DayMarkRow, type DayMarkAction } from './DayMarkRow';

type Props = {
  userId: string;
  /** The day the tab shows. */
  date: string;
  today: string;
  /** How many food entries the day holds (the tab's own read, `useDiary`). */
  entries: number;
  className?: string;
};

const FOOD_LINE: Record<Exclude<FoodDayState, 'ahead'>, TranslationKey> = {
  logged: 'dayMarks.foodLogged',
  fasted: 'dayMarks.foodFasted',
  unknown: 'dayMarks.foodUnknown',
  unlogged: 'dayMarks.foodUnlogged',
  open: 'dayMarks.foodOpen',
};

const WATER_LINE: Record<Exclude<WaterDayState, 'ahead'>, TranslationKey> = {
  logged: 'dayMarks.waterLogged',
  unknown: 'dayMarks.waterUnknown',
  unlogged: 'dayMarks.waterUnlogged',
  open: 'dayMarks.waterOpen',
};

/** What a kind's row offers: clear a mark it carries, else mark it unknown — and, for food with
 * nothing logged, fasted (a fast beside food is no fast). */
const actionsFor = (kind: DayMarkKind, state: FoodDayState | WaterDayState): DayMarkAction[] => {
  if (state === 'unknown' || state === 'fasted') return [{ label: 'dayMarks.clear', status: null }];
  const unknown: DayMarkAction = { label: 'dayMarks.markUnknown', status: 'unknown' };
  return kind === 'food' && state !== 'logged'
    ? [unknown, { label: 'dayMarks.markFasted', status: 'fasted' }]
    : [unknown];
};

/**
 * The shown day's food and water as the metrics read them (owner's call, 2026-12-10: a missing
 * number beats a wrong 0), each with the way to say what the entries cannot: food or water
 * UNKNOWN — eaten or drunk but not (fully) logged, so the day leaves every average while its
 * entries stay — or food FASTED, a real day of 0 kcal (offered only while no food is logged),
 * and the way to clear the mark. A past day with nothing logged already reads as unknown, and
 * says so here with no mark written. Nothing for a day ahead: planned, never counted. The card
 * shows every change, so a mark is spoken, never toasted.
 */
export const DayMarksCard = ({ userId, date, today, entries, className }: Props) => {
  const t = useT();
  const { brand } = useTheme();
  const marks = useDayMarks(userId, date);
  // Deps are load-bearing: the user resolves after mount and the day is stepped.
  const { data: drinks } = useLiveQuery(dayWaterQuery(userId, date), [userId, date]);
  const food = foodDayState({ date, today, entries, mark: marks.food });
  const water = waterDayState({ date, today, drinks: drinks.length, mark: marks.water });
  if (food === 'ahead' || water === 'ahead') return null;

  const act = (kind: DayMarkKind, status: DayMarkStatus | null) => {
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
    <Card className={className}>
      <Text className={CARD_TITLE}>{t('dayMarks.title')}</Text>
      {/* What a mark is for, while the day is anything but plainly logged. */}
      {food !== 'logged' || water !== 'logged' ? (
        <Text className={`mt-1 ${HINT_TEXT}`}>{t('dayMarks.hint')}</Text>
      ) : null}
      <View className="mt-4 gap-4">
        <DayMarkRow
          icon={<CutleryIcon color={brand} size={18} />}
          name={t('dayDetail.food')}
          line={t(FOOD_LINE[food])}
          actions={actionsFor('food', food)}
          onAct={(status) => act('food', status)}
        />
        <View className="border-t border-ink-700 pt-4">
          <DayMarkRow
            icon={<DropletIcon color={waterColor()} size={18} />}
            name={t('water.title')}
            line={t(WATER_LINE[water])}
            actions={actionsFor('water', water)}
            onAct={(status) => act('water', status)}
          />
        </View>
      </View>
    </Card>
  );
};
