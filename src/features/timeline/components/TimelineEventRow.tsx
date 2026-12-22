import { Text, View } from 'react-native';

import {
  ActivityIcon,
  CameraIcon,
  CheckCircleIcon,
  CutleryIcon,
  DumbbellIcon,
  LockIcon,
  PlayIcon,
  ScaleIcon,
  StarIcon,
  TapeIcon,
  TrophyIcon,
  WarningIcon,
} from '@/components/icons';
import { PressableScale } from '@/components/ui';
import { HINT_TEXT, ITEM_TITLE, META_TEXT, VALUE_TEXT } from '@/components/ui/typography';
import { siteLabelKey } from '@/features/body/sites';
import { fromCm, lengthUnitFor } from '@/features/body/units';
import { MIN_WEIGH_INS } from '@/features/body/weekly';
import { mealColor } from '@/features/nutrition/colors';
import { MediaThumb } from '@/features/photos/components/MediaThumb';
import { problemName } from '@/features/training/injuries/locks';
import { dayDisplayName, weeksText } from '@/features/training/labels';
import { presetProgramCopy } from '@/features/training/programs';
import { fromKg, fromKgHalf } from '@/features/training/progression';
import { recordReason } from '@/features/training/summary-copy';
import { durationText } from '@/features/training/session-report';
import { useI18n, useT, type TFunction } from '@/i18n';
import type { NumberStyle } from '@/lib/number-format';
import { numberText } from '@/lib/number-format';
import type { Units } from '@/lib/storage';
import { useNumberFormat } from '@/lib/useNumberFormat';
import { useTheme } from '@/theme/theme-context';
import { tokenHex } from '@/theme/tokens';

import type {
  CheckinEvent,
  FoodEvent,
  InjuryEvent,
  PhaseEvent,
  ProgramEvent,
  SessionEvent,
  TapeEvent,
  TimelineEvent,
  WeighInEvent,
} from '../events';
import { RAIL_WIDTH, RailLine } from './Rail';

/** The disc on the rail: 24 dp, its glyph 13. */
const DOT = 24;
const GLYPH = 13;

/**
 * Each event's colour on the rail: training's backbone neutral, the body's
 * readings and the phases informational (sky, never a state), a photo
 * check-in quiet; a RECORD is the one lime, and a food day wears its meals'
 * colours (`nutrition/colors.ts`); a problem (recorded, updated, resolved) the
 * lock's red-400. Never colour alone: every disc carries its glyph, and the row
 * its words.
 */
const TONE: Record<Exclude<TimelineEvent['kind'], 'food'>, string> = {
  session: '--ink-100',
  program: '--ink-100',
  weighIn: '--info',
  tape: '--info',
  phase: '--info',
  checkin: '--ink-300',
  injury: '--red-400',
};

/** The event's glyph, drawn in `color`. */
const Glyph = ({ event, color }: { event: TimelineEvent; color: string }) => {
  const props = { size: GLYPH, color };
  switch (event.kind) {
    case 'session':
      return event.records.length ? <StarIcon {...props} /> : <DumbbellIcon {...props} />;
    case 'program':
      return event.edge === 'finish' ? <TrophyIcon {...props} /> : <PlayIcon {...props} />;
    case 'phase':
      return event.edge === 'start' ? <PlayIcon {...props} /> : <CheckCircleIcon {...props} />;
    case 'weighIn':
      return <ScaleIcon {...props} />;
    case 'tape':
      return <TapeIcon {...props} />;
    case 'checkin':
      return <CameraIcon {...props} />;
    case 'food':
      return <CutleryIcon {...props} />;
    case 'injury':
      return event.edge === 'start' ? (
        <WarningIcon {...props} />
      ) : event.edge === 'resolved' ? (
        <CheckCircleIcon {...props} />
      ) : (
        <ActivityIcon {...props} />
      );
  }
};

/** The share of a day's calories each meal holds, as a width. */
const shareOf = (kcal: number, total: number): `${number}%` =>
  `${total > 0 ? (Math.max(kcal, 0) / total) * 100 : 0}%`;

/** The event's disc: a ring and glyph in its tone, a record filled lime, a food day in its meals' stripes. */
const Dot = ({ event }: { event: TimelineEvent }) => {
  const { brand, brandContrast } = useTheme();
  const frame = { width: DOT, height: DOT, borderRadius: DOT / 2 };
  if (event.kind === 'session' && event.records.length) {
    return (
      <View style={[frame, { backgroundColor: brand }]} className="items-center justify-center">
        <Glyph event={event} color={brandContrast} />
      </View>
    );
  }
  if (event.kind === 'food') {
    return (
      <View style={frame} className="overflow-hidden bg-ink-700">
        <View className="absolute inset-0 flex-row">
          {event.meals.map((m) => (
            <View
              key={m.meal}
              style={{ width: shareOf(m.kcal, event.kcal), backgroundColor: mealColor(m.meal) }}
            />
          ))}
        </View>
        <View className="flex-1 items-center justify-center">
          <Glyph event={event} color={brandContrast} />
        </View>
      </View>
    );
  }
  const tone = tokenHex(TONE[event.kind]);
  return (
    <View
      style={[frame, { borderColor: tone, borderWidth: 1.5 }]}
      className="items-center justify-center bg-ink-900"
    >
      <Glyph event={event} color={tone} />
    </View>
  );
};

type Fmt = { t: TFunction; style: NumberStyle; units: Units; gymUnits: Units };

const signed = (n: number, style: NumberStyle) =>
  n === 0 ? '±0' : numberText(n, style, { maxDecimals: 1, sign: true });

const weightText = (kg: number, { units, style }: Fmt) =>
  `${numberText(fromKg(kg, units), style)} ${units}`;

const SessionBody = ({ event, fmt }: { event: SessionEvent; fmt: Fmt }) => {
  const { t, style, gymUnits } = fmt;
  const { brand } = useTheme();
  const volume = fromKgHalf(event.volumeKg, gymUnits);
  const line = [
    durationText(event.durationSeconds),
    event.setCount === 1 ? t('timeline.setsOne') : t('timeline.sets', { n: event.setCount }),
    volume > 0 ? `${numberText(volume, style)} ${gymUnits}` : null,
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <>
      <Text className={ITEM_TITLE} numberOfLines={2}>
        {event.free
          ? t('freeSession.title')
          : event.dayName != null
            ? dayDisplayName({ name: event.dayName, orderIndex: event.dayOrder ?? 0 }, t)
            : t('timeline.session')}
      </Text>
      <Text className={`mt-0.5 ${META_TEXT}`}>{line}</Text>
      {event.records.length ? (
        // The records, each starred with its reason in words (`recordReason`), under a hairline:
        // the card is already lime-edged and its disc lime, so a tinted box inside it only took
        // room (owner's call, 2026-12-03: never a box inside a box).
        <View className="mt-3 gap-2 border-t border-ink-700 pt-3">
          {event.records.map((r) => (
            <View key={r.exerciseId} className="flex-row gap-2">
              <View className="pt-0.5">
                <StarIcon size={14} color={brand} />
              </View>
              <View className="min-w-0 flex-1">
                <Text className={ITEM_TITLE}>{r.name}</Text>
                <Text className={HINT_TEXT}>{recordReason(r.record, gymUnits, t, style)}</Text>
              </View>
            </View>
          ))}
        </View>
      ) : null}
    </>
  );
};

const WeighInBody = ({ event, fmt }: { event: WeighInEvent; fmt: Fmt }) => {
  const { t, style, units } = fmt;
  // One reading is its own average: the week says something from the second one on.
  const average =
    event.avgCount > 1
      ? t('timeline.weekAverage', {
          // Under three weigh-ins a week is shown, never judged: "~" says it is rough.
          weight: `${event.avgCount < MIN_WEIGH_INS ? '~' : ''}${weightText(event.avgKg, fmt)}`,
        })
      : null;
  const change =
    event.weekChangeKg != null
      ? t('timeline.weekChange', {
          change: `${signed(fromKg(event.weekChangeKg, units), style)} ${units}`,
        })
      : null;
  const line = [average, change].filter(Boolean).join(' · ');
  return (
    <>
      <Text className={ITEM_TITLE}>
        {t('timeline.weighIn', { weight: weightText(event.weightKg, fmt) })}
      </Text>
      {line ? <Text className={`mt-0.5 ${META_TEXT}`}>{line}</Text> : null}
    </>
  );
};

const TapeBody = ({ event, fmt }: { event: TapeEvent; fmt: Fmt }) => {
  const { t, style, units } = fmt;
  const unit = lengthUnitFor(units);
  return (
    <>
      <Text className={ITEM_TITLE}>{t('timeline.tape')}</Text>
      {/* A grid of readings, two to a line: each site keeps its name over its number. */}
      <View className="mt-1.5 flex-row flex-wrap">
        {event.sites.map((s) => (
          <View key={s.site} className="w-1/2 py-1 pr-2">
            <Text className={HINT_TEXT} numberOfLines={1}>
              {t(siteLabelKey(s.site))}
            </Text>
            <Text className={`text-sm ${VALUE_TEXT}`}>
              {`${numberText(fromCm(s.valueCm, units), style)} ${unit}`}
              {s.deltaCm != null ? (
                <Text className={META_TEXT}>{`  ${signed(fromCm(s.deltaCm, units), style)}`}</Text>
              ) : null}
            </Text>
          </View>
        ))}
      </View>
    </>
  );
};

const CheckinBody = ({
  event,
  fmt,
  photosLocked,
}: {
  event: CheckinEvent;
  fmt: Fmt;
  photosLocked: boolean;
}) => {
  const { t } = fmt;
  const { muted } = useTheme();
  const line = [
    event.photos
      ? event.photos === 1
        ? t('timeline.photosOne')
        : t('timeline.photos', { n: event.photos })
      : null,
    event.clips
      ? event.clips === 1
        ? t('timeline.clipsOne')
        : t('timeline.clips', { n: event.clips })
      : null,
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <>
      <Text className={ITEM_TITLE}>{t('timeline.checkin')}</Text>
      {line ? <Text className={`mt-0.5 ${META_TEXT}`}>{line}</Text> : null}
      {photosLocked ? (
        // The privacy lock holds: no photo is read or drawn outside the unlocked section.
        <View className="mt-2 flex-row items-center gap-1.5">
          <LockIcon size={14} color={muted} />
          <Text className={META_TEXT}>{t('timeline.photosLocked')}</Text>
        </View>
      ) : event.thumbs.length ? (
        <View className="mt-2.5 flex-row gap-2">
          {event.thumbs.map((m) => (
            <View key={m.id} style={{ width: 48 }}>
              <MediaThumb media={m} />
            </View>
          ))}
        </View>
      ) : null}
    </>
  );
};

const FoodBody = ({ event, fmt }: { event: FoodEvent; fmt: Fmt }) => {
  const { t, style } = fmt;
  const meals = event.meals.length;
  const line = [
    event.targetKcal != null
      ? t('timeline.foodVsTarget', {
          diff: signed(Math.round(event.kcal - event.targetKcal), style),
          target: Math.round(event.targetKcal),
        })
      : null,
    event.mark === 'fasted'
      ? t('dayMarks.fastedShort')
      : meals === 1
        ? t('timeline.mealsOne')
        : t('timeline.meals', { n: meals }),
    event.mark === 'unknown' ? t('dayMarks.unknownShort') : null,
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <>
      <Text className={ITEM_TITLE}>{t('timeline.food', { kcal: Math.round(event.kcal) })}</Text>
      <Text className={`mt-0.5 ${META_TEXT}`}>{line}</Text>
      {/* Where the day's calories came from, in the meals' own colours (as the week's split). */}
      {meals ? (
        <View className="mt-2 h-1.5 flex-row overflow-hidden rounded-full bg-ink-700">
          {event.meals.map((m) => (
            <View
              key={m.meal}
              style={{ width: shareOf(m.kcal, event.kcal), backgroundColor: mealColor(m.meal) }}
            />
          ))}
        </View>
      ) : null}
    </>
  );
};

const PhaseBody = ({ event, fmt }: { event: PhaseEvent; fmt: Fmt }) => {
  const { t, units } = fmt;
  const phase = t(`goal.phase.${event.phase}`);
  // The phase card's own words for the pace (`PhaseCard`).
  const pace =
    event.rateKgPerWeek !== 0
      ? t(event.rateKgPerWeek < 0 ? 'goal.losing' : 'goal.gaining', {
          n: fromKg(Math.abs(event.rateKgPerWeek), units),
          unit: units,
        })
      : null;
  const line =
    event.edge === 'start'
      ? [pace, weeksText(event.durationWeeks, t)].filter(Boolean).join(' · ')
      : event.endedWeek != null
        ? t('timeline.endedWeek', { n: event.endedWeek })
        : null;
  return (
    <>
      <Text className={ITEM_TITLE}>
        {t(event.edge === 'start' ? 'timeline.phaseStart' : 'timeline.phaseEnd', { phase })}
      </Text>
      {line ? <Text className={`mt-0.5 ${META_TEXT}`}>{line}</Text> : null}
    </>
  );
};

const ProgramBody = ({ event, fmt }: { event: ProgramEvent; fmt: Fmt }) => {
  const { t } = fmt;
  const { locale } = useI18n();
  const name =
    presetProgramCopy(event.programId, locale)?.name ?? event.name ?? t('timeline.programGone');
  return (
    <Text className={ITEM_TITLE} numberOfLines={2}>
      {t(event.edge === 'finish' ? 'timeline.programFinish' : 'timeline.programStart', { name })}
    </Text>
  );
};

const InjuryBody = ({ event, fmt }: { event: InjuryEvent; fmt: Fmt }) => {
  const { t } = fmt;
  const problem = problemName(event, t);
  const title =
    event.edge === 'start'
      ? t('injury.tlStart', { problem })
      : event.edge === 'resolved'
        ? t('injury.tlResolved', { problem })
        : t('injury.tlUpdate', {
            problem,
            trend: event.trend ? t(`injury.trend.${event.trend}`) : '',
          });
  return (
    <>
      <Text className={ITEM_TITLE} numberOfLines={2}>
        {title}
      </Text>
      {event.pain != null ? (
        <Text className={`mt-0.5 ${META_TEXT}`}>{t('injury.painOf', { n: event.pain })}</Text>
      ) : null}
      {event.resolution ? (
        <Text className={`mt-0.5 ${HINT_TEXT}`} numberOfLines={3}>
          {event.resolution}
        </Text>
      ) : null}
    </>
  );
};

/**
 * One event on the rail: its disc, and a compact card with its key numbers
 * (the typography roles: a name over a data line). A card that leads somewhere
 * is a button (`onOpen`); one with nowhere to go — a phase long ended, a
 * program whose template is gone — is plain.
 */
export const TimelineEventRow = ({
  event,
  lastOfDay,
  photosLocked,
  units,
  gymUnits,
  onOpen,
}: {
  event: TimelineEvent;
  lastOfDay: boolean;
  photosLocked: boolean;
  units: Units;
  gymUnits: Units;
  onOpen: (() => void) | null;
}) => {
  const t = useT();
  const { style } = useNumberFormat();
  const fmt: Fmt = { t, style, units, gymUnits };
  const record = event.kind === 'session' && event.records.length > 0;
  const body = (() => {
    switch (event.kind) {
      case 'session':
        return <SessionBody event={event} fmt={fmt} />;
      case 'weighIn':
        return <WeighInBody event={event} fmt={fmt} />;
      case 'tape':
        return <TapeBody event={event} fmt={fmt} />;
      case 'checkin':
        return <CheckinBody event={event} fmt={fmt} photosLocked={photosLocked} />;
      case 'food':
        return <FoodBody event={event} fmt={fmt} />;
      case 'phase':
        return <PhaseBody event={event} fmt={fmt} />;
      case 'program':
        return <ProgramBody event={event} fmt={fmt} />;
      case 'injury':
        return <InjuryBody event={event} fmt={fmt} />;
    }
  })();
  const card = [
    'min-h-11 rounded-card border px-4 py-3',
    record ? 'border-brand/30 bg-ink-800' : 'border-ink-600 bg-ink-800',
  ].join(' ');

  return (
    <View className={['flex-row', lastOfDay ? 'pb-1' : ''].join(' ')}>
      <View style={{ width: RAIL_WIDTH }} className="items-center">
        <RailLine />
        <View className="pt-3">
          <Dot event={event} />
        </View>
      </View>
      <View className="flex-1 pb-2">
        {onOpen ? (
          <PressableScale onPress={onOpen} className={card}>
            {body}
          </PressableScale>
        ) : (
          <View className={card}>{body}</View>
        )}
      </View>
    </View>
  );
};
