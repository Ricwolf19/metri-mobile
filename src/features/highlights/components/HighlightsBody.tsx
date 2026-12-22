import { useRouter } from 'expo-router';
import { useCallback } from 'react';
import { Text, View } from 'react-native';

import { ChevronRightIcon, LockIcon } from '@/components/icons';
import { EmptyState, PressableScale, SectionLabel, Stat, StatRow, TextLink } from '@/components/ui';
import { BODY_TEXT, ITEM_TITLE, META_TEXT } from '@/components/ui/typography';
import { lengthUnitFor, fromCm } from '@/features/body/units';
import { siteLabelKey } from '@/features/body/sites';
import { HowItWorksLink } from '@/features/docs/HowItWorksLink';
import { MediaThumb } from '@/features/photos/components/MediaThumb';
import { usePhotosLocked } from '@/features/timeline/usePhotosLocked';
import { EffortCheckList } from '@/features/training/components/EffortCheckList';
import { dateFromKey } from '@/features/training/dates';
import { exerciseDisplayName } from '@/features/training/labels';
import { kgToUnit } from '@/features/training/load';
import { fromKgHalf } from '@/features/training/progression';
import { durationText } from '@/features/training/session-report';
import { recordReason } from '@/features/training/summary-copy';
import { useActiveEffort } from '@/features/training/useActiveEffort';
import { useI18n, useT } from '@/i18n';
import { useDateFormat } from '@/lib/useDateFormat';
import { useFocusRead } from '@/lib/useFocusRead';
import { useNumberFormat } from '@/lib/useNumberFormat';
import { useTodayKey } from '@/lib/useTodayKey';
import { useEquipmentUnits, useUnits } from '@/lib/useUnits';
import { useTheme } from '@/theme/theme-context';

import { buildHighlights, type Highlights, type LiftChange, type Period } from '../highlights';
import { highlightSources } from '../highlights.repo';
import { HighlightCard } from './HighlightCard';

/**
 * The period's highlights, one idea per card, top to bottom: the training it
 * held, its best month (a year) and its biggest session, consistency, the
 * records and the strongest gains, the body (weight against the phase, the
 * tape's most improved site), the first and last photos behind the privacy
 * lock, the diary against its targets, what went the other way, and the
 * effort anomalies last with what to do. Every card hides without its data.
 * Read once on mount and again after each focus (`useFocusRead`).
 */
export const HighlightsBody = ({ userId, period }: { userId: string; period: Period }) => {
  const t = useT();
  const { locale } = useI18n();
  const today = useTodayKey();
  const effort = useActiveEffort(userId);
  const failureByDesign = effort.failureByDesign;
  const read = useCallback(() => {
    const sources = highlightSources(userId, period, { today, locale, failureByDesign });
    return { h: buildHighlights(sources), names: sources.names };
  }, [userId, period, today, locale, failureByDesign]);
  const { h, names } = useFocusRead(read);
  const gymUnit = useEquipmentUnitsValue();
  const nameOf = (id: string) => exerciseDisplayName({ id, name: names.get(id) ?? id }, locale);

  if (h.empty)
    return (
      <View>
        <EmptyState hint={t('highlights.empty')} />
        <HowItWorksLink docId="how-metrics-reports#your-highlights" center />
      </View>
    );
  return (
    <>
      <TrainingCards h={h} nameOf={nameOf} />
      <BodyCards h={h} />
      <NutritionCard h={h} />
      <OtherWay h={h} nameOf={nameOf} />
      {h.anomalies.length ? (
        <>
          <SectionLabel label={t('highlights.anomalies')} hint={t('effortCheck.periodHint')} />
          <EffortCheckList
            anomalies={h.anomalies}
            nameOf={nameOf}
            unit={gymUnit}
            mode={effort.mode}
          />
        </>
      ) : null}
    </>
  );
};

/** The gym's unit: every number measured on the bar. */
const useEquipmentUnitsValue = () => useEquipmentUnits().units;

const pct = (change: number) => Math.round(change * 100);

const TrainingCards = ({ h, nameOf }: { h: Highlights; nameOf: (id: string) => string }) => {
  const t = useT();
  const router = useRouter();
  const { num, signed, style } = useNumberFormat();
  const { dateKey, month } = useDateFormat();
  const unit = useEquipmentUnitsValue();
  const { muted } = useTheme();
  const training = h.training;
  const best = h.bestSession;
  if (!training) return null;
  const volume = (kg: number) => num(Math.round(fromKgHalf(kg, unit)));

  return (
    <>
      <SectionLabel label={t('highlights.training')} className="mt-6" />
      <HighlightCard
        eyebrow={t('highlights.sessions')}
        value={num(training.sessions)}
        unit={
          training.sessions === 1 ? t('highlights.sessionsUnitOne') : t('highlights.sessionsUnit')
        }
        body={t('highlights.sessionsBody', { days: training.days })}
        accent
      >
        <StatRow className="mt-4">
          <Stat label={t('highlights.sets')} value={num(training.sets)} />
          <Stat label={t('highlights.volume')} value={volume(training.volumeKg)} unit={unit} />
          {training.seconds ? (
            <Stat label={t('highlights.time')} value={durationText(training.seconds)} />
          ) : null}
        </StatRow>
      </HighlightCard>

      {h.bestMonth ? (
        <HighlightCard
          eyebrow={t('highlights.bestMonth')}
          value={month(dateFromKey(`${h.bestMonth.month}-01`), 'long')}
          body={t('highlights.bestMonthBody', {
            sessions: h.bestMonth.sessions,
            volume: volume(h.bestMonth.volumeKg),
            unit,
          })}
        />
      ) : null}

      {best ? (
        <PressableScale
          onPress={() =>
            router.push({ pathname: '/training/summary/[id]', params: { id: best.logId } })
          }
          accessibilityHint={t('highlights.openSession')}
        >
          <HighlightCard
            eyebrow={t('highlights.bestSession')}
            value={volume(best.volumeKg)}
            unit={unit}
            body={t('highlights.bestSessionBody', {
              name: best.dayName ?? t('training.workout'),
              date: dateKey(best.date),
              sets: best.sets,
            })}
          >
            <View className="mt-2 flex-row justify-end">
              <ChevronRightIcon color={muted} size={16} />
            </View>
          </HighlightCard>
        </PressableScale>
      ) : null}

      {h.consistency ? (
        <HighlightCard
          eyebrow={t('highlights.consistency')}
          value={num(h.consistency.weeksTrained)}
          unit={
            h.consistency.weeksTrained === 1
              ? t('highlights.weeksUnitOne')
              : t('highlights.weeksUnit')
          }
          body={[
            h.consistency.longestWeekRun > 1
              ? t('highlights.weekRun', { n: h.consistency.longestWeekRun })
              : null,
            h.consistency.adherence
              ? t('highlights.adherence', {
                  pct: Math.round(h.consistency.adherence.share * 100),
                  trained: h.consistency.adherence.trained,
                  total: h.consistency.adherence.trained + h.consistency.adherence.missed,
                })
              : null,
          ]
            .filter(Boolean)
            .join(' ')}
        />
      ) : null}

      {h.records ? (
        <HighlightCard
          eyebrow={t('highlights.records')}
          value={num(h.records.count)}
          unit={
            h.records.count === 1 ? t('highlights.recordsUnitOne') : t('highlights.recordsUnit')
          }
        >
          {h.records.top.map((r) => (
            <View key={`${r.exerciseId}:${r.date}`} className="mt-3 border-t border-ink-700 pt-3">
              <Text className={ITEM_TITLE} numberOfLines={2}>
                {r.name}
              </Text>
              <Text className={`mt-0.5 ${META_TEXT}`}>
                {`${dateKey(r.date)} · ${recordReason(r.record, unit, t, style)}`}
              </Text>
            </View>
          ))}
        </HighlightCard>
      ) : null}

      {h.gains.length ? (
        <HighlightCard
          eyebrow={t('highlights.gains')}
          value={`${signed(pct(h.gains[0].change))}%`}
          body={t('highlights.gainsHint')}
        >
          <LiftRows changes={h.gains} nameOf={nameOf} />
        </HighlightCard>
      ) : null}
    </>
  );
};

/** Each lift's estimated max, first and last, and the change. */
const LiftRows = ({
  changes,
  nameOf,
}: {
  changes: readonly LiftChange[];
  nameOf: (id: string) => string;
}) => {
  const t = useT();
  const { num, signed } = useNumberFormat();
  const unit = useEquipmentUnitsValue();
  return (
    <>
      {changes.map((c) => (
        <View key={c.exerciseId} className="mt-3 border-t border-ink-700 pt-3">
          <Text className={ITEM_TITLE} numberOfLines={2}>
            {nameOf(c.exerciseId)}
          </Text>
          <Text className={`mt-0.5 ${META_TEXT}`}>
            {t('highlights.liftLine', {
              pct: `${signed(pct(c.change))}%`,
              from: num(fromKgHalf(c.firstKg, unit)),
              to: num(fromKgHalf(c.lastKg, unit)),
              unit,
            })}
          </Text>
        </View>
      ))}
    </>
  );
};

const BodyCards = ({ h }: { h: Highlights }) => {
  const t = useT();
  const router = useRouter();
  const { num, signed } = useNumberFormat();
  const { dateKey } = useDateFormat();
  const { units } = useUnits();
  const locked = usePhotosLocked();
  const { muted } = useTheme();
  const length = lengthUnitFor(units);
  const kg = (value: number) => num(kgToUnit(value, units), { maxDecimals: 1 });
  if (!h.weight && !h.tape?.best && !h.photos) return null;
  const w = h.weight;
  const best = h.tape?.best ?? null;

  const weightBody = (): string | null => {
    if (!w) return null;
    const vars = { from: kg(w.startKg), to: kg(w.endKg), unit: units };
    const phase = w.phase ? t(`goal.phase.${w.phase}`) : '';
    const line = !w.verdict
      ? t('highlights.weightNoPhase', vars)
      : t(
          w.verdict === 'onTrack'
            ? 'highlights.weightOnTrack'
            : w.verdict === 'otherWay'
              ? 'highlights.weightOtherWay'
              : 'highlights.weightFlat',
          { ...vars, phase },
        );
    const planned =
      w.plannedKg != null
        ? t('highlights.weightPlanned', {
            kg: signed(kgToUnit(w.plannedKg, units), { maxDecimals: 1 }),
            unit: units,
          })
        : null;
    return [line, planned].filter(Boolean).join(' ');
  };

  return (
    <>
      <SectionLabel label={t('highlights.body')} />
      {w ? (
        <HighlightCard
          eyebrow={t('highlights.weight')}
          value={signed(kgToUnit(w.changeKg, units), { maxDecimals: 1 })}
          unit={units}
          body={weightBody()}
        />
      ) : null}
      {best ? (
        <HighlightCard
          eyebrow={t('highlights.tape')}
          value={signed(fromCm(best.changeCm, units))}
          unit={length}
          body={t('highlights.tapeBody', {
            site: t(siteLabelKey(best.site)),
            from: num(fromCm(best.fromCm, units)),
            to: num(fromCm(best.toCm, units)),
            unit: length,
          })}
        />
      ) : null}
      {h.photos ? (
        <HighlightCard
          eyebrow={t('highlights.photos')}
          body={t('highlights.photosBody', { n: h.photos.checkins })}
        >
          {locked ? (
            // The privacy lock holds: no photo is read or drawn outside the unlocked section.
            <View className="mt-3 gap-2">
              <View className="flex-row items-center gap-1.5">
                <LockIcon size={14} color={muted} />
                <Text className={META_TEXT}>{t('timeline.photosLocked')}</Text>
              </View>
              <TextLink
                label={t('highlights.photosOpen')}
                onPress={() => router.push('/progress/compare')}
              />
            </View>
          ) : (
            <View className="mt-3 flex-row gap-3">
              {[h.photos.first, h.photos.last].map((end, i) => (
                <PressableScale
                  key={end.checkinId}
                  className="flex-1"
                  onPress={() =>
                    router.push({
                      pathname: '/progress/checkin/[id]',
                      params: { id: end.checkinId },
                    })
                  }
                  accessibilityLabel={t(i ? 'highlights.photoLast' : 'highlights.photoFirst', {
                    date: dateKey(end.date),
                  })}
                >
                  <MediaThumb media={end.media} />
                  <Text className={`mt-1 ${META_TEXT}`} numberOfLines={1}>
                    {dateKey(end.date)}
                  </Text>
                </PressableScale>
              ))}
            </View>
          )}
        </HighlightCard>
      ) : null}
    </>
  );
};

const NutritionCard = ({ h }: { h: Highlights }) => {
  const t = useT();
  const { num } = useNumberFormat();
  const n = h.nutrition;
  if (!n) return null;
  const kcal = t('highlights.kcalLine', { kcal: Math.round(n.avgKcal) });
  const kcalTarget =
    n.targetKcal != null ? t('highlights.targetKcal', { target: Math.round(n.targetKcal) }) : null;
  const protein = t('highlights.proteinLine', { g: Math.round(n.avgProteinG) });
  const proteinTarget =
    n.targetProteinG != null
      ? t('highlights.targetProtein', { target: Math.round(n.targetProteinG) })
      : null;
  const unknown =
    n.daysUnknown === 0
      ? null
      : n.daysUnknown === 1
        ? t('highlights.unknownDaysOne')
        : t('highlights.unknownDays', { n: n.daysUnknown });
  return (
    <>
      <SectionLabel label={t('highlights.nutrition')} />
      <HighlightCard
        eyebrow={t('highlights.daysLoggedTitle')}
        value={num(n.daysLogged)}
        unit={n.daysLogged === 1 ? t('highlights.daysUnitOne') : t('highlights.daysUnit')}
        body={[
          [kcal, kcalTarget].filter(Boolean).join(' · '),
          [protein, proteinTarget].filter(Boolean).join(' · '),
        ].join('\n')}
      >
        {unknown ? <Text className={`mt-2 ${BODY_TEXT}`}>{unknown}</Text> : null}
      </HighlightCard>
    </>
  );
};

/** Lifts that dropped and a site that went the wrong way: worth a look, never a failure. */
const OtherWay = ({ h, nameOf }: { h: Highlights; nameOf: (id: string) => string }) => {
  const t = useT();
  const { num } = useNumberFormat();
  const { units } = useUnits();
  const length = lengthUnitFor(units);
  const wrong = h.tape?.wrongWay ?? null;
  if (!h.drops.length && !wrong) return null;
  return (
    <>
      <SectionLabel label={t('highlights.otherWay')} hint={t('highlights.otherWayHint')} />
      {h.drops.length ? (
        <HighlightCard eyebrow={t('highlights.drops')}>
          <LiftRows changes={h.drops} nameOf={nameOf} />
        </HighlightCard>
      ) : null}
      {wrong ? (
        <HighlightCard
          eyebrow={t('highlights.tapeWrong')}
          body={t('highlights.tapeBody', {
            site: t(siteLabelKey(wrong.site)),
            from: num(fromCm(wrong.fromCm, units)),
            to: num(fromCm(wrong.toCm, units)),
            unit: length,
          })}
        />
      ) : null}
    </>
  );
};
