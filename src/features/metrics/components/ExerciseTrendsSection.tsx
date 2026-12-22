import { useLiveQuery } from '@/db/useLiveQuery';
import { useRouter } from 'expo-router';
import { useCallback, useMemo } from 'react';
import { Text, View } from 'react-native';

import { ChevronRightIcon } from '@/components/icons';
import { Card, EmptyState, PressableScale, SectionLabel } from '@/components/ui';
import {
  BODY_TEXT,
  HINT_TEXT,
  ITEM_TITLE,
  LABEL_TEXT,
  META_TEXT,
} from '@/components/ui/typography';
import { useAuth } from '@/features/auth/auth-context';
import { ManualButton } from '@/features/manuals/ManualButton';
import { EffortCheckList } from '@/features/training/components/EffortCheckList';
import { currentAnomalies, mostToFailure } from '@/features/training/effort-anomalies';
import { effortRules } from '@/features/training/effort-rules.repo';
import { activeExercises, mostImproved } from '@/features/training/exercise-trend';
import { exerciseDisplayName } from '@/features/training/labels';
import { fromKgHalf } from '@/features/training/progression';
import { exerciseSetsSinceQuery, groupByExercise } from '@/features/training/stats.repo';
import { isLoadless, rateSessions, type RatedSession } from '@/features/training/strength';
import { useActiveEffort } from '@/features/training/useActiveEffort';
import { useI18n, useT } from '@/i18n';
import { dateFromKey } from '@/features/training/dates';
import { DAY_MS } from '@/lib/date';
import { useFocusRead } from '@/lib/useFocusRead';
import { useEquipmentUnits } from '@/lib/useUnits';
import { useTodayKey } from '@/lib/useTodayKey';
import { useTheme } from '@/theme/theme-context';

import { METRICS_MANUALS } from '../manuals';

const ACTIVE_DAYS = 30;
const IMPROVED_DAYS = 90;
const MIN_SESSIONS = 4;
const MAX_ROWS = 3;
/** The effort check reads patterns still standing, their last session this recent. */
const EFFORT_CHECK_DAYS = 28;

/**
 * What is moving: how many lifts were trained lately, and which ones raised
 * their estimated max the most over the last three months — the app's one
 * estimate, at comparable sets, a rise under normal variation left out
 * (`mostImproved`). Every row opens the exercise's own trend.
 */
export const ExerciseTrendsSection = () => {
  const router = useRouter();
  const t = useT();
  const { locale } = useI18n();
  const { user } = useAuth();
  const userId = user?.id ?? '';
  const { muted } = useTheme();
  const { units: unit } = useEquipmentUnits();
  const today = useTodayKey();
  // Anchored to the day key, not the clock, so the query identity is stable
  // within a day and the deps still refresh it after midnight.
  const since = useMemo(
    () => new Date(dateFromKey(today).getTime() - IMPROVED_DAYS * DAY_MS),
    [today],
  );
  const { data: rows } = useLiveQuery(exerciseSetsSinceQuery(user?.id ?? '', since), [
    user?.id,
    today,
  ]);

  const { byExercise, names, equipment } = useMemo(() => {
    const grouped = groupByExercise(rows);
    const rated = new Map<string, RatedSession[]>();
    for (const [id, sessions] of grouped.sessions) rated.set(id, rateSessions(sessions));
    return { byExercise: rated, names: grouped.names, equipment: grouped.equipment };
  }, [rows]);
  const now = dateFromKey(today).getTime() + DAY_MS;
  const active = activeExercises(byExercise, { windowDays: ACTIVE_DAYS, now });
  const improved = mostImproved(byExercise, {
    windowDays: IMPROVED_DAYS,
    minSessions: MIN_SESSIONS,
    now,
    loadless: (id) => isLoadless(equipment.get(id)),
  }).slice(0, MAX_ROWS);
  const nameOf = (id: string) => exerciseDisplayName({ id, name: names.get(id) ?? id }, locale);
  // The effort check (owner's request, 2026-12-21): ratings of the last four
  // weeks that do not add up, read from the rows already here.
  const effortMode = useActiveEffort(userId);
  // Read again on each focus: a program edited or an exercise's muscles changed moves them.
  const rules = useFocusRead(useCallback(() => effortRules(userId), [userId]));
  const window = { ...rules, now, withinDays: EFFORT_CHECK_DAYS };
  const anomalies = currentAnomalies(byExercise, window).slice(0, MAX_ROWS);
  const most = mostToFailure(byExercise, window);

  return (
    <>
      <SectionLabel
        label={t('metrics.trends')}
        anchor="trends"
        info={<ManualButton manual={METRICS_MANUALS.trends} />}
        className="mt-0"
      />
      {active.length ? (
        // The hairlines are ink-700: ink-800 is the card's own fill, so they never showed.
        <Card className="py-1">
          <Text className={`py-3 ${BODY_TEXT}`}>
            {t('metrics.trendsActive', {
              exercises: active.length,
              sessions: active.reduce((n, a) => n + a.sessions, 0),
            })}
          </Text>
          <View className="border-t border-ink-700 py-3">
            <Text className={LABEL_TEXT}>{t('metrics.trendsImproved')}</Text>
            <Text className={`mt-0.5 ${HINT_TEXT}`}>{t('metrics.trendsImprovedHint')}</Text>
          </View>
          {improved.length ? (
            improved.map((r) => (
              <PressableScale
                key={r.exerciseId}
                onPress={() =>
                  router.push({
                    pathname: '/training/exercise/[id]',
                    params: { id: r.exerciseId, view: 'history' },
                  })
                }
                className="flex-row items-center border-t border-ink-700 py-3"
              >
                {/* The session count rides under the name: as a third column it
                    squeezed long (Spanish) names to a few letters. */}
                <View className="min-w-0 flex-1 pr-2">
                  <Text className={ITEM_TITLE} numberOfLines={2}>
                    {nameOf(r.exerciseId)}
                  </Text>
                  <View className="mt-0.5 flex-row flex-wrap gap-x-2">
                    <Text className="text-xs text-accent" numberOfLines={1}>
                      {t('metrics.trendsDelta', {
                        kg: fromKgHalf(r.deltaKg, unit),
                        unit,
                        pct: Math.round(r.deltaPct),
                      })}
                    </Text>
                    <Text className={META_TEXT} numberOfLines={1}>
                      {t('metrics.exSessions', { n: r.sessions })}
                    </Text>
                  </View>
                </View>
                <ChevronRightIcon color={muted} size={16} />
              </PressableScale>
            ))
          ) : (
            <Text className={`border-t border-ink-700 py-3 ${HINT_TEXT}`}>
              {t('metrics.trendsEmpty')}
            </Text>
          )}
        </Card>
      ) : (
        <EmptyState hint={t('metrics.trendsEmpty')} />
      )}
      {anomalies.length || most ? (
        <>
          <SectionLabel label={t('effortCheck.title')} hint={t('effortCheck.metricsHint')} />
          <EffortCheckList
            anomalies={anomalies}
            most={most}
            nameOf={nameOf}
            unit={unit}
            mode={effortMode}
          />
        </>
      ) : null}
    </>
  );
};
