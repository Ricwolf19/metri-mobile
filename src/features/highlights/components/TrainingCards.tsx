import { useRouter } from 'expo-router';
import { Text, View } from 'react-native';

import { ChevronRightIcon } from '@/components/icons';
import { PressableScale, SectionLabel, Stat, StatRow } from '@/components/ui';
import { ITEM_TITLE, META_TEXT } from '@/components/ui/typography';
import { dateFromKey } from '@/features/training/dates';
import { fromKgHalf } from '@/features/training/progression';
import { durationText } from '@/features/training/session-report';
import { recordReason } from '@/features/training/summary-copy';
import { useT } from '@/i18n';
import { useDateFormat } from '@/lib/useDateFormat';
import { useNumberFormat } from '@/lib/useNumberFormat';
import { useEquipmentUnits } from '@/lib/useUnits';
import { useTheme } from '@/theme/theme-context';

import type { Highlights } from '../highlights';
import { pct } from '../highlight-format';
import { HighlightCard } from './HighlightCard';
import { LiftRows } from './LiftRows';

/** The period's training: sessions, its best month and session, consistency, records, gains. */
export const TrainingCards = ({ h, nameOf }: { h: Highlights; nameOf: (id: string) => string }) => {
  const t = useT();
  const router = useRouter();
  const { num, signed, style } = useNumberFormat();
  const { dateKey, month } = useDateFormat();
  const unit = useEquipmentUnits().units;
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
