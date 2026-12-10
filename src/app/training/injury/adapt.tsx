import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { SwapIcon } from '@/components/icons';
import { TopBar } from '@/components/TopBar';
import { Button, Screen, ScreenLead } from '@/components/ui';
import { BODY_TEXT, HINT_TEXT, ITEM_TITLE } from '@/components/ui/typography';
import { useAuth } from '@/features/auth/auth-context';
import {
  adaptProgram,
  exposedExercises,
  type ExposedExercise,
} from '@/features/training/injuries/adapt.repo';
import {
  InjurySwapSheet,
  type SwapTarget,
} from '@/features/training/injuries/components/InjurySwapSheet';
import { LockTag } from '@/features/training/injuries/components/LockTag';
import { problemName } from '@/features/training/injuries/locks';
import { useInjuryLocks } from '@/features/training/injuries/useInjuryLocks';
import { useRemainingProgram } from '@/features/training/injuries/useRemainingProgram';
import {
  dayDisplayName,
  exerciseDisplayName,
  routineDisplayName,
} from '@/features/training/labels';
import { useI18n, useT, type TFunction } from '@/i18n';
import { announce } from '@/lib/announce';
import { useTheme } from '@/theme/theme-context';

/** Where an exercise sits in what is left: its splits, with the phase once there is more than one. */
const placesOf = (entry: ExposedExercise, t: TFunction): string => {
  const phases = new Set(entry.slots.map((s) => s.routine.id));
  const labels = entry.slots.map((s) =>
    phases.size > 1
      ? `${routineDisplayName(s.routine, t)} · ${dayDisplayName(s.day, t)}`
      : dayDisplayName(s.day, t),
  );
  return [...new Set(labels)].join(', ');
};

/**
 * Adapting the running program around a problem (owner's call, 2026-12-10):
 * every exercise left in the program that loads it (`?id=` one problem, else
 * every active one), each with a swap that changes it on every split at once.
 * A swap is recorded on the problem, whose page changes or undoes it.
 */
const AdaptProgram = () => {
  const t = useT();
  const { locale } = useI18n();
  const { brand } = useTheme();
  const { user } = useAuth();
  const userId = user?.id ?? '';
  const { id } = useLocalSearchParams<{ id?: string }>();
  const locks = useInjuryLocks(userId);
  const program = useRemainingProgram(userId);
  const problems = id ? locks.active.filter((p) => p.id === id) : locks.active;
  const exposed = program ? exposedExercises(program.rows, locks, id) : [];
  const [swapping, setSwapping] = useState<{ target: SwapTarget; entry: ExposedExercise } | null>(
    null,
  );

  if (!user) return null;

  const adapt = (entry: ExposedExercise, toId: string) => {
    // The problem it is recorded on: the one asked about, else the first it loads.
    const problemId = id ?? entry.lock.problems[0].id;
    const changed = adaptProgram(userId, problemId, entry.exercise.id, toId);
    announce(t('injury.adaptDone', { n: changed }));
  };

  return (
    <Screen
      scroll
      contentClassName="px-5 pb-10"
      header={<TopBar showBack title={t('injury.adaptCta')} />}
    >
      {problems.length ? (
        <ScreenLead
          text={t('injury.adaptLead', {
            problems: problems.map((p) => problemName(p, t)).join(', '),
          })}
        />
      ) : null}
      {!program ? (
        <Text className={`mt-4 ${BODY_TEXT}`}>{t('injury.adaptNoProgram')}</Text>
      ) : !exposed.length ? (
        <Text className={`mt-4 ${BODY_TEXT}`}>{t('injury.lockNone')}</Text>
      ) : (
        <View className="mt-2">
          {exposed.map((entry, i) => (
            <View
              key={entry.exercise.id}
              className={[
                'flex-row items-center gap-3 py-4',
                i > 0 ? 'border-t border-ink-700' : '',
              ].join(' ')}
            >
              <View className="min-w-0 flex-1">
                <Text className={ITEM_TITLE}>{exerciseDisplayName(entry.exercise, locale)}</Text>
                <LockTag lock={entry.lock} className="mt-1" />
                <Text className={`mt-1 ${HINT_TEXT}`}>
                  {t('injury.adaptOn', { splits: placesOf(entry, t) })}
                </Text>
              </View>
              <Button
                label={t('injury.adaptSwap')}
                size="sm"
                variant="secondary"
                leftIcon={<SwapIcon color={brand} size={16} />}
                accessibilityLabel={`${t('injury.adaptSwap')}: ${exerciseDisplayName(entry.exercise, locale)}`}
                onPress={() =>
                  setSwapping({
                    entry,
                    target: {
                      current: entry.exercise,
                      basis: entry.exercise,
                      alternativeIds: entry.alternativeIds,
                    },
                  })
                }
              />
            </View>
          ))}
        </View>
      )}
      <InjurySwapSheet
        target={swapping?.target ?? null}
        userId={userId}
        locks={locks}
        onClose={() => setSwapping(null)}
        onPick={(toId) => {
          if (swapping) adapt(swapping.entry, toId);
        }}
      />
    </Screen>
  );
};

export default AdaptProgram;
