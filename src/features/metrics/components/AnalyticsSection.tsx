import { useCallback, useEffect, useMemo, useState, useTransition } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import { ActivityIcon, FlameIcon, HistoryIcon } from '@/components/icons';
import {
  Card,
  CARD_GUTTER,
  ChipRow,
  ChoiceCarousel,
  ClampedText,
  EmptyState,
  SectionLabel,
  SegmentedControl,
  type ChipItem,
  type ChoiceCard,
  type Segment,
} from '@/components/ui';
import { HINT_TEXT } from '@/components/ui/typography';
import { useAuth } from '@/features/auth/auth-context';
import { BodyMap } from '@/features/training/components/BodyMap';
import { MapLegend, type MapView } from '@/features/training/components/MapLegend';
import { MuscleDetailSheet } from '@/features/training/components/MuscleDetailSheet';
import { balanceFill, fatigueFill, recencyFill } from '@/features/training/muscle-colors';
import {
  muscleBalance,
  muscleFatigue,
  muscleStrength,
  WEEKLY_SET_TARGET,
  type MuscleIndex,
} from '@/features/training/muscle-load';
import type { MuscleHead } from '@/features/training/muscles';
import { exerciseNames, loadedSets, muscleIndex } from '@/features/training/stats.repo';
import { ManualButton } from '@/features/manuals/ManualButton';
import { useT } from '@/i18n';
import { DAY_MS, dayStartMs } from '@/lib/date';
import { useFocusRead } from '@/lib/useFocusRead';
import { useTodayKey } from '@/lib/useTodayKey';
import { useTheme } from '@/theme/theme-context';

import { METRICS_MANUALS } from '../manuals';
import { muscleDetails, setsThisWeek, weekStartMs } from '../muscle-week';
import { WeekSetsCard } from './WeekSetsCard';

type Window = '7' | '30' | '90';

/** A read that lands within this never dims the map: a dim that flashes for a
 * frame or two is the very flicker the busy state exists to replace. */
const BUSY_DELAY_MS = 120;

/** What a tapped muscle opens: the heads behind it, and whether the tap came
 * from the map (its window) or from this week's bars. */
type OpenMuscles = { heads: MuscleHead[]; from: 'map' | 'week' };

/**
 * Where the work is landing: the body map, its three views over one window,
 * then this week's sets per muscle against the target right under it, and the
 * drilldown behind a tapped muscle. Both read ONE set of rows: the window
 * always reaches back past this week's Monday. On a fresh install the map
 * still draws, with an empty state naming what fills it in, rather than a
 * blank page that looks broken.
 */
export const AnalyticsSection = () => {
  const t = useT();
  const theme = useTheme();
  const { user } = useAuth();
  const today = useTodayKey();

  const [view, setView] = useState<MapView>('balance');
  const [side, setSide] = useState<'front' | 'back'>('front');
  // The window the control shows answers the tap at once; the window the
  // numbers are READ for follows in a transition. A three-month read takes
  // long enough to feel, so the map dims meanwhile and then every number lands
  // together, never the old sets against the new window's target.
  const [days, setDays] = useState<Window>('30');
  const [readDays, setReadDays] = useState<Window>('30');
  const [reading, startReading] = useTransition();
  const pickWindow = (next: Window) => {
    setDays(next);
    startReading(() => setReadDays(next));
  };
  const [open, setOpen] = useState<OpenMuscles | null>(null);

  const busy = useSharedValue(0);
  useEffect(() => {
    busy.value = reading
      ? withDelay(BUSY_DELAY_MS, withTiming(1, { duration: 150 }))
      : withTiming(0, { duration: 120 });
  }, [reading, busy]);
  const mapStyle = useAnimatedStyle(() => ({ opacity: 1 - 0.6 * busy.value }));
  const spinnerStyle = useAnimatedStyle(() => ({ opacity: busy.value }));

  const userId = user?.id ?? '';
  const windowDays = Number(readDays);
  // Day-anchored, so a window is the same object all day. It reaches back to
  // this week's Monday at least, so the week's bars read from the same rows.
  const since = useMemo(
    () => new Date(Math.min(dayStartMs(today) - windowDays * DAY_MS, weekStartMs(today))),
    [today, windowDays],
  );

  const index: MuscleIndex = useMemo(() => muscleIndex(), []);
  const names = useMemo(() => exerciseNames(), []);
  // A synchronous read, refreshed after each return to the tab (`useFocusRead`),
  // never during the transition that brings it in.
  const sets = useFocusRead(
    useCallback(() => (userId ? loadedSets(userId, since) : []), [userId, since]),
  );

  const weeks = windowDays / 7;
  const balance = useMemo(() => muscleBalance(sets, index, weeks), [sets, index, weeks]);
  const fatigue = useMemo(() => muscleFatigue(sets, index), [sets, index]);
  const strength = useMemo(() => muscleStrength(sets, index), [sets, index]);

  /** One fill per head for the current view, plus the weight used to resolve
   * heads that share a drawn region. */
  const fills = useMemo(() => {
    const out = new Map<MuscleHead, { color: string; weight: number }>();
    for (const b of balance) {
      const f = fatigue.find((x) => x.head === b.head)!;
      const s = strength.find((x) => x.head === b.head)!;
      if (view === 'balance') {
        out.set(b.head, { color: balanceFill(theme, b.status), weight: b.sets });
      } else if (view === 'fatigue') {
        out.set(b.head, { color: fatigueFill(theme, f.index), weight: f.index });
      } else {
        out.set(b.head, {
          color: recencyFill(theme, s.daysSince),
          weight: s.daysSince == null ? -1 : 1 / (s.daysSince + 1),
        });
      }
    }
    return out;
  }, [balance, fatigue, strength, view, theme]);

  /** Per-head drilldown, including which exercises produced the volume. */
  const details = useMemo(
    () => muscleDetails({ balance, fatigue, strength, counted: sets, index, names }),
    [sets, index, names, balance, fatigue, strength],
  );

  // This week's sets per muscle against the weekly target. Its drilldown
  // counts the week's sets, with the window's fatigue and recency (a week alone
  // would call a muscle trained last Friday "never").
  const weekSets = useMemo(() => setsThisWeek(sets, today), [sets, today]);
  const week = useMemo(() => muscleBalance(weekSets, index), [weekSets, index]);
  const weekDetails = useMemo(
    () => muscleDetails({ balance: week, fatigue, strength, counted: weekSets, index, names }),
    [week, fatigue, strength, weekSets, index, names],
  );

  if (!user) return null;

  const hasSets = sets.length > 0;

  const viewCards: ChoiceCard<MapView>[] = [
    {
      value: 'balance',
      label: t('stats.balance'),
      caption: t('stats.balanceCaption'),
      Icon: ActivityIcon,
    },
    {
      value: 'fatigue',
      label: t('stats.fatigue'),
      caption: t('stats.fatigueCaption'),
      Icon: FlameIcon,
    },
    {
      value: 'strength',
      label: t('stats.strength'),
      caption: t('stats.strengthCaption'),
      Icon: HistoryIcon,
    },
  ];
  const sideSegments: Segment<'front' | 'back'>[] = [
    { value: 'front', label: t('stats.front') },
    { value: 'back', label: t('stats.back') },
  ];
  const windowChips: ChipItem<Window>[] = [
    { value: '7', label: t('stats.windowWeek') },
    { value: '30', label: t('stats.windowMonth') },
    { value: '90', label: t('stats.windowQuarter') },
  ];

  return (
    <>
      <SectionLabel
        label={t('stats.bodyMap')}
        anchor="bodyMap"
        info={<ManualButton manual={METRICS_MANUALS.bodyMap} />}
        className="mt-0"
      />
      <Card>
        <ChoiceCarousel items={viewCards} value={view} onChange={setView} bleed={CARD_GUTTER} />
        {/* What the chosen view reads, right under the choice. */}
        <ClampedText lines={3} className={`mt-3 ${HINT_TEXT}`}>
          {view === 'balance'
            ? t('stats.balanceHint', { min: WEEKLY_SET_TARGET.min, max: WEEKLY_SET_TARGET.max })
            : view === 'fatigue'
              ? t('stats.fatigueHint')
              : t('stats.strengthHint')}
        </ClampedText>
        <View className="mt-3">
          <ChipRow items={windowChips} value={days} onChange={pickWindow} bleed={CARD_GUTTER} />
        </View>

        <View className="mt-4" accessibilityState={{ busy: reading }}>
          <Animated.View style={mapStyle}>
            <BodyMap
              fills={fills}
              side={side}
              sex={user.sex ?? null}
              onPressRegion={(heads) => setOpen({ heads, from: 'map' })}
            />
          </Animated.View>
          <Animated.View
            pointerEvents="none"
            style={spinnerStyle}
            className="absolute inset-0 items-center justify-center"
          >
            <ActivityIndicator color={theme.brand} />
          </Animated.View>
        </View>

        <View className="mt-3 w-52 self-center">
          <SegmentedControl size="sm" value={side} segments={sideSegments} onChange={setSide} />
        </View>

        <View className="mt-4">
          <MapLegend view={view} />
        </View>

        {/* The map is tappable and nothing else says so. */}
        <Text className={`mt-3 ${HINT_TEXT}`}>{t('stats.tapMuscle')}</Text>

        {hasSets ? null : (
          <View className="mt-3">
            <EmptyState hint={t('stats.emptyMap')} />
          </View>
        )}
      </Card>

      <WeekSetsCard
        rows={week}
        empty={weekSets.length === 0}
        onOpen={(head) => setOpen({ heads: [head], from: 'week' })}
      />

      <MuscleDetailSheet
        heads={open?.heads ?? []}
        details={open?.from === 'week' ? weekDetails : details}
        onClose={() => setOpen(null)}
      />
    </>
  );
};
