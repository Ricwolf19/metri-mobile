import { useLiveQuery } from '@/db/useLiveQuery';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { StarIcon } from '@/components/icons';
import { TopBar } from '@/components/TopBar';
import {
  Card,
  CARD_GUTTER,
  DurationPicker,
  EmptyState,
  FadeInUp,
  Screen,
  ScreenLead,
  SectionLabel,
  TextLink,
} from '@/components/ui';
import {
  BODY_TEXT,
  CARD_TITLE,
  HINT_TEXT,
  ITEM_TITLE,
  META_TEXT,
} from '@/components/ui/typography';
import { useAuth } from '@/features/auth/auth-context';
import { HowItWorksLink } from '@/features/docs/HowItWorksLink';
import { LiftTrendShare } from '@/features/share/metrics/MetricsShare';
import { ExerciseDocButton } from '@/features/training/components/ExerciseDocButton';
import { ExerciseFrames } from '@/features/training/components/ExerciseFrames';
import { ExerciseTrendCard } from '@/features/training/components/ExerciseTrendCard';
import { MachineLoadChooser } from '@/features/training/components/MachineLoadChooser';
import { ExerciseNote } from '@/features/training/components/ExerciseNote';
import { ExerciseReadNext } from '@/features/training/components/ExerciseReadNext';
import { getExercise } from '@/features/training/exercises.repo';
import { EXERCISE_CONTENT } from '@/features/training/exercise-content';
import { defaultRestFor } from '@/features/training/exercise-rest';
import { DEFAULT_REST } from '@/features/training/slot-draft';
import { buildExerciseSeries } from '@/features/training/exercise-trend';
import {
  getExerciseSetting,
  upsertExerciseSetting,
  type SettingPatch,
} from '@/features/training/exercise-settings.repo';
import { CC_BY_SA_URL, visualIdFor } from '@/features/training/exercise-visuals';
import { openExternal } from '@/lib/open-external';
import { exerciseDisplayName } from '@/features/training/labels';
import {
  machineLoadKind,
  PLATE_MACHINE_SEED,
  POST_MACHINE_SEED,
  STACK_MACHINE_SEED,
  type MachineKind,
} from '@/features/training/load';
import { fromKgHalf } from '@/features/training/progression';
import { exerciseHistoryQuery, groupSessions } from '@/features/training/stats.repo';
import { isLoadless, rateSessions } from '@/features/training/strength';
import { recordReason } from '@/features/training/summary-copy';
import { useI18n, useT } from '@/i18n';
import { mmss } from '@/lib/duration';
import { numberText, type NumberStyle } from '@/lib/number-format';
import { settings, type Units } from '@/lib/storage';
import { useDateFormat } from '@/lib/useDateFormat';
import { useNumberFormat } from '@/lib/useNumberFormat';
import { useTheme } from '@/theme/theme-context';

/**
 * "100kg × 6/6/5" when the weight holds, "100×6 · 95×8" when it varies. The reps
 * are split by "/", never a comma: with a decimal comma "6,6,5" read as 6.6 and 5.
 */
const fmtSession = (
  sets: { weightKg: number; reps: number }[],
  unit: Units,
  style: NumberStyle,
): string => {
  const first = sets[0]?.weightKg ?? 0;
  const weight = (kg: number) => numberText(fromKgHalf(kg, unit), style);
  if (sets.every((s) => s.weightKg === first)) {
    return `${weight(first)}${unit} × ${sets.map((s) => s.reps).join('/')}`;
  }
  return sets.map((s) => `${weight(s.weightKg)}×${s.reps}`).join(' · ');
};

/**
 * Per-exercise history: the top-set trend per week plus every logged session.
 * Reached from the live session (tap the exercise name) and from Progress.
 */
const CueList = ({ title, items }: { title: string; items: string[] }) => (
  <View className="mt-4">
    <Text className="mb-1.5 text-xs font-sans-semibold uppercase tracking-wide text-ink-300">
      {title}
    </Text>
    <View className="gap-2">
      {items.map((item, i) => (
        <View key={i} className="flex-row gap-2">
          <Text className="text-sm leading-6 text-ink-500">•</Text>
          <Text className={`flex-1 ${BODY_TEXT}`}>
            {item.split('**').map((part, j) =>
              j % 2 === 1 ? (
                <Text key={j} className="font-sans-semibold text-ink-50">
                  {part}
                </Text>
              ) : (
                part
              ),
            )}
          </Text>
        </View>
      ))}
    </View>
  </View>
);

const ExerciseHistory = () => {
  const { id, view } = useLocalSearchParams<{ id: string; view?: string }>();
  // From Metrics the question is "what did I do" — sessions first, the guide a tap away.
  const historyFirst = view === 'history';
  const { user } = useAuth();
  const t = useT();
  const { locale } = useI18n();
  const { dayMonth } = useDateFormat();
  const { style } = useNumberFormat();
  const { brand } = useTheme();
  const unit = settings.getEquipmentUnits();

  const exercise = id ? getExercise(id) : null;
  // Live, with deps: a screen mounted before auth resolves must not stay bound
  // to an empty user (AGENTS.md), and a set deleted elsewhere re-renders here.
  const { data: rows } = useLiveQuery(exerciseHistoryQuery(user?.id ?? '', id ?? ''), [
    user?.id,
    id,
  ]);
  // Oldest first, rated as the summary rates them: a star here is the one it showed.
  // (The React Compiler memoizes these on `rows` and the exercise's kit.)
  const points = buildExerciseSeries(rateSessions(groupSessions(rows)), {
    loadless: isLoadless(exercise?.equipment),
  });
  const newestFirst = [...points].reverse();
  const [setting, setSetting] = useState(() =>
    user && id ? getExerciseSetting(user.id, id) : null,
  );
  const [restOpen, setRestOpen] = useState(false);
  // Nothing saved: the row shows the exercise's own default, marked as such, and
  // the picker opens on it. Nothing is written until the lifter turns the wheel.
  const restIsSuggested = setting?.restSeconds == null;
  const restSeconds = setting?.restSeconds ?? (exercise ? defaultRestFor(exercise) : DEFAULT_REST);

  const dateLabel = dayMonth;
  const content = id ? (EXERCISE_CONTENT[id]?.[locale] ?? null) : null;
  const visualId = exercise ? visualIdFor(exercise) : null;

  const saveSetting = (patch: SettingPatch) => {
    if (!user || !id) return;
    upsertExerciseSetting(user.id, id, patch);
    setSetting(getExerciseSetting(user.id, id));
  };
  // A machine's loading (plates vs pin stack) is chosen on the session card the
  // first time; this is where it can be changed later. Switching kinds resets
  // the saved config — the next session's sheet asks for the new base/pins.
  const machineKind = exercise?.equipment === 'machine' ? machineLoadKind(setting?.load) : null;
  const chooseMachineKind = (kind: MachineKind) =>
    saveSetting({
      load:
        kind === 'plates'
          ? PLATE_MACHINE_SEED
          : kind === 'post'
            ? POST_MACHINE_SEED
            : STACK_MACHINE_SEED,
    });

  return (
    <Screen
      scroll
      contentClassName="px-5 pb-10"
      header={
        <TopBar
          showBack
          title={exercise ? exerciseDisplayName(exercise, locale) : t('exHistory.title')}
          right={
            exercise ? (
              <LiftTrendShare name={exerciseDisplayName(exercise, locale)} points={points} />
            ) : undefined
          }
        />
      }
    >
      {/* A sentence, so the content's lead: the bar's one-line subtitle cut it off. */}
      <ScreenLead text={t('exHistory.subtitle')} />
      {historyFirst && exercise ? (
        <View className="mb-4 flex-row items-center justify-between">
          <Text className={ITEM_TITLE}>{t('exHistory.sessions')}</Text>
          <ExerciseDocButton exerciseId={exercise.id} />
        </View>
      ) : null}

      {!historyFirst && exercise && visualId ? (
        <FadeInUp>
          <View className="mb-4">
            <ExerciseFrames
              visualId={visualId}
              accessibilityLabel={exerciseDisplayName(exercise, locale)}
            />
            <View className="mt-1.5 items-center">
              <TextLink
                center
                label={t('exercise.illustrationCredit')}
                onPress={() => openExternal(CC_BY_SA_URL)}
              />
            </View>
          </View>
        </FadeInUp>
      ) : null}

      {/* Per-user defaults, applied whenever this exercise joins a split. */}
      {!historyFirst && exercise && user ? (
        <FadeInUp>
          <Card className="mb-4">
            <Text className={CARD_TITLE}>{t('exercise.defaultsTitle')}</Text>
            <Text className={`mt-0.5 ${HINT_TEXT}`}>{t('exercise.defaultsHint')}</Text>

            <View className="mt-3 flex-row items-center justify-between">
              <View className="min-w-0 flex-1 pr-3">
                <Text className="text-sm text-ink-200">{t('editor.rest')}</Text>
                {restIsSuggested ? (
                  <Text className={`mt-0.5 ${META_TEXT}`}>{t('exercise.restSuggested')}</Text>
                ) : null}
              </View>
              <Pressable
                onPress={() => setRestOpen((v) => !v)}
                accessibilityRole="button"
                // The label beside it is a sibling: alone, the button read "2:00".
                accessibilityLabel={[
                  `${t('editor.rest')}: ${mmss(restSeconds)}`,
                  restIsSuggested ? t('exercise.restSuggested') : null,
                ]
                  .filter(Boolean)
                  .join(', ')}
                accessibilityState={{ expanded: restOpen }}
                className="min-h-11 shrink-0 justify-center rounded-field border border-ink-700 bg-ink-800 px-4"
              >
                <Text className="font-mono text-base text-ink-50">{mmss(restSeconds)}</Text>
              </Pressable>
            </View>
            {restOpen ? (
              <View className="mt-3">
                <DurationPicker
                  seconds={restSeconds}
                  onChange={(s) => saveSetting({ restSeconds: Math.max(5, s) })}
                />
              </View>
            ) : null}

            {exercise.equipment === 'machine' ? (
              <View className="mt-4">
                <MachineLoadChooser
                  value={machineKind}
                  onChange={chooseMachineKind}
                  bleed={CARD_GUTTER}
                />
              </View>
            ) : null}
          </Card>
        </FadeInUp>
      ) : null}

      {/* The lifter's own note — surfaces on this exercise in every session. */}
      {exercise && user ? (
        <FadeInUp>
          <Card className="mb-4">
            <Text className={CARD_TITLE}>{t('exNote.title')}</Text>
            <Text className={`mb-3 mt-0.5 ${HINT_TEXT}`}>{t('exNote.hint')}</Text>
            <ExerciseNote userId={user.id} exerciseId={exercise.id} />
          </Card>
        </FadeInUp>
      ) : null}

      {/* Technique cues — curated catalog exercises only. */}
      {!historyFirst && content ? (
        <FadeInUp>
          <Card className="mb-4">
            <Text className={CARD_TITLE}>{t('exercise.techniqueTitle')}</Text>
            <Text className={`mt-2 ${BODY_TEXT}`}>{content.summary}</Text>
            {content.setup?.length ? (
              <CueList title={t('exercise.setup')} items={content.setup} />
            ) : null}
            {content.execution.length ? (
              <CueList title={t('exercise.execution')} items={content.execution} />
            ) : null}
            {content.mistakes.length ? (
              <CueList title={t('exercise.mistakes')} items={content.mistakes} />
            ) : null}
            {content.notes?.length ? (
              <CueList title={t('exercise.notes')} items={content.notes} />
            ) : null}
          </Card>
        </FadeInUp>
      ) : null}

      {points.length === 0 ? (
        <>
          <EmptyState hint={t('exHistory.empty')} />
          {/* Nothing logged yet: how its records and trend will read. */}
          <HowItWorksLink docId="how-progression#records" center />
        </>
      ) : (
        <>
          {points.length > 1 ? (
            <FadeInUp>
              <ExerciseTrendCard points={points} unit={unit} />
            </FadeInUp>
          ) : null}

          {historyFirst ? null : <SectionLabel label={t('exHistory.sessions')} />}
          {/* Rows on the surface between hairlines: a session here opens nothing, so it
              is no card of its own (owner's call, 2026-12-03). */}
          <View>
            {newestFirst.map((s, i) => (
              <FadeInUp key={s.logId} delay={Math.min(i, 6) * 40}>
                <View
                  className={[
                    'flex-row items-center py-3',
                    i > 0 ? 'border-t border-ink-700' : '',
                  ].join(' ')}
                >
                  <Text className={`w-16 shrink-0 ${META_TEXT}`}>{dateLabel(new Date(s.at))}</Text>
                  <View className="min-w-0 flex-1">
                    <Text className="font-mono text-sm text-ink-50" numberOfLines={2}>
                      {fmtSession(s.sets, unit, style)}
                    </Text>
                    {/* The first two sessions set the baseline: a line under the sets, never a column. */}
                    {s.baseline ? (
                      <Text className={`mt-0.5 ${META_TEXT}`}>{t('exHistory.baseline')}</Text>
                    ) : null}
                  </View>
                  {/* The star is the same record the summary announced, and says why. */}
                  {s.record ? (
                    <View
                      accessible
                      className="ml-2 shrink-0"
                      accessibilityLabel={recordReason(s.record, unit, t, style)}
                    >
                      <StarIcon color={brand} size={14} />
                    </View>
                  ) : null}
                </View>
              </FadeInUp>
            ))}
          </View>
        </>
      )}

      {/* Where to go from here, as on metrifitness.com's exercise page. */}
      {!historyFirst && exercise ? <ExerciseReadNext exercise={exercise} /> : null}
    </Screen>
  );
};

export default ExerciseHistory;
