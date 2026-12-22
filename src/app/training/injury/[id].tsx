import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { EditIcon, TrashIcon } from '@/components/icons';
import { TopBar } from '@/components/TopBar';
import {
  Button,
  ClampedText,
  HoldButton,
  IconButton,
  Screen,
  SectionLabel,
  Stat,
  StatRow,
  useDialog,
} from '@/components/ui';
import {
  BODY_TEXT,
  HINT_TEXT,
  ITEM_TITLE,
  LABEL_TEXT,
  META_TEXT,
} from '@/components/ui/typography';
import type { Exercise, InjuryAdaptation } from '@/db/schema';
import { useLiveQuery } from '@/db/useLiveQuery';
import { useAuth } from '@/features/auth/auth-context';
import { getExercise } from '@/features/training/exercises.repo';
import {
  changeAdaptation,
  exposedExercises,
  undoAdaptation,
  validAdaptations,
} from '@/features/training/injuries/adapt.repo';
import {
  InjurySwapSheet,
  type SwapTarget,
} from '@/features/training/injuries/components/InjurySwapSheet';
import { InjuryUpdateSheet } from '@/features/training/injuries/components/InjuryUpdateSheet';
import { LockTag } from '@/features/training/injuries/components/LockTag';
import { ResolveInjurySheet } from '@/features/training/injuries/components/ResolveInjurySheet';
import {
  deleteInjury,
  deleteInjuryUpdate,
  injuryQuery,
  injuryUpdatesQuery,
  reopenInjury,
} from '@/features/training/injuries/injuries.repo';
import { problemName } from '@/features/training/injuries/locks';
import { useInjuryLocks } from '@/features/training/injuries/useInjuryLocks';
import { useRemainingProgram } from '@/features/training/injuries/useRemainingProgram';
import { exerciseDisplayName } from '@/features/training/labels';
import { useI18n, useT } from '@/i18n';
import { announce } from '@/lib/announce';
import { useDateFormat } from '@/lib/useDateFormat';
import { useNumberFormat } from '@/lib/useNumberFormat';
import { useTheme } from '@/theme/theme-context';

/**
 * One problem (owner's call, 2026-12-10): what was recorded, how it went (its
 * updates, newest first), what it locks in the running program and the swaps
 * made for it (each changed or undone here), then resolving it — when and how
 * it was handled — or, once resolved, marking it active again. Deleting it
 * keeps the program as it is.
 */
const InjuryScreen = () => {
  const t = useT();
  const router = useRouter();
  const dialog = useDialog();
  const { locale } = useI18n();
  const { muted } = useTheme();
  const { dateKey } = useDateFormat();
  const { num } = useNumberFormat();
  const { user } = useAuth();
  const userId = user?.id ?? '';
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: rows } = useLiveQuery(injuryQuery(userId, id), [userId, id]);
  const { data: updates } = useLiveQuery(injuryUpdatesQuery(userId, id), [userId, id]);
  const locks = useInjuryLocks(userId);
  const program = useRemainingProgram(userId);
  const [updating, setUpdating] = useState(false);
  const [resolving, setResolving] = useState(false);
  const [changing, setChanging] = useState<{ target: SwapTarget; at: number } | null>(null);
  const injury = rows[0];

  if (!user || !injury) return null;

  const active = !injury.resolvedOn;
  const name = problemName(injury, t);
  const painNow = updates.find((u) => u.pain != null)?.pain ?? injury.pain;
  const exposed = active && program ? exposedExercises(program.rows, locks, injury.id) : [];
  const adaptations = validAdaptations(injury.adaptations).flatMap((a) => {
    const from = getExercise(a.fromExerciseId);
    const to = getExercise(a.toExerciseId);
    return from && to ? [{ record: a, from, to }] : [];
  });

  const openChange = (record: InjuryAdaptation, from: Exercise, to: Exercise) => {
    const slotIds = new Set(record.slots.map((s) => s.slotId));
    const alternativeIds = [
      ...new Set(
        (program?.rows ?? [])
          .filter((r) => slotIds.has(r.slot.id))
          .flatMap((r) => r.slot.alternativeExerciseIds ?? []),
      ),
    ];
    setChanging({ at: record.at, target: { current: to, basis: from, alternativeIds } });
  };

  const removeUpdate = (updateId: string) =>
    dialog.confirm({
      title: t('injury.deleteUpdate'),
      confirmLabel: t('injury.deleteUpdate'),
      destructive: true,
      onConfirm: () => {
        deleteInjuryUpdate(userId, updateId);
        announce(t('injury.updateDeleted'));
      },
    });

  return (
    <Screen
      scroll
      contentClassName="px-5 pb-10"
      header={
        <TopBar
          showBack
          title={name}
          subtitle={
            active
              ? t('injury.activeSince', { date: dateKey(injury.startedOn) })
              : t('injury.resolvedOn', { date: dateKey(injury.resolvedOn ?? injury.startedOn) })
          }
          right={
            <IconButton
              icon={<EditIcon color={muted} size={20} />}
              accessibilityLabel={t('injury.editTitle')}
              onPress={() =>
                router.push({ pathname: '/training/injury/new', params: { id: injury.id } })
              }
            />
          }
        />
      }
    >
      <View className="mt-2">
        <StatRow>
          <Stat label={t('injury.updates')} value={num(updates.length)} />
          <Stat label={t('injury.statPainStart')} value={num(injury.pain)} unit="/10" />
          <Stat label={t('injury.statPainNow')} value={num(painNow)} unit="/10" />
        </StatRow>
      </View>
      {injury.triggers ? (
        <View className="mt-5">
          <Text className={LABEL_TEXT}>{t('injury.triggersLabel')}</Text>
          <ClampedText lines={4} className={`mt-1 ${BODY_TEXT}`}>
            {injury.triggers}
          </ClampedText>
        </View>
      ) : null}
      {injury.notes ? (
        <View className="mt-5">
          <Text className={LABEL_TEXT}>{t('injury.notesLabel')}</Text>
          <ClampedText lines={4} className={`mt-1 ${BODY_TEXT}`}>
            {injury.notes}
          </ClampedText>
        </View>
      ) : null}
      {!active && injury.resolution ? (
        <View className="mt-5">
          <Text className={LABEL_TEXT}>{t('injury.resolution')}</Text>
          <ClampedText lines={4} className={`mt-1 ${BODY_TEXT}`}>
            {injury.resolution}
          </ClampedText>
        </View>
      ) : null}

      {active ? (
        <>
          <SectionLabel label={t('injury.lockSection')} hint={t('injury.lockSectionHint')} />
          {!program ? (
            <Text className={BODY_TEXT}>{t('injury.noProgram')}</Text>
          ) : !exposed.length ? (
            <Text className={BODY_TEXT}>{t('injury.lockNone')}</Text>
          ) : (
            <>
              {exposed.map((entry) => (
                <View key={entry.exercise.id} className="py-2">
                  <Text className={ITEM_TITLE}>{exerciseDisplayName(entry.exercise, locale)}</Text>
                  <LockTag lock={entry.lock} className="mt-1" />
                </View>
              ))}
              <View className="mt-3">
                <Button
                  label={t('injury.adaptCta')}
                  variant="brandSoft"
                  onPress={() =>
                    router.push({ pathname: '/training/injury/adapt', params: { id: injury.id } })
                  }
                />
              </View>
            </>
          )}
        </>
      ) : null}

      {adaptations.length ? (
        <>
          <SectionLabel label={t('injury.adapted')} hint={t('injury.adaptedHint')} />
          {!active ? (
            <Text className={`mb-2 ${BODY_TEXT}`}>{t('injury.resolvedSwapsNote')}</Text>
          ) : null}
          {adaptations.map(({ record, from, to }, i) => (
            <View
              key={record.at}
              className={['py-3', i > 0 ? 'border-t border-ink-700' : ''].join(' ')}
            >
              <Text className={ITEM_TITLE}>
                {exerciseDisplayName(from, locale)} → {exerciseDisplayName(to, locale)}
              </Text>
              <Text className={`mt-0.5 ${META_TEXT}`}>
                {t('injury.adaptedSlots', { n: record.slots.length })}
              </Text>
              <View className="mt-2 flex-row gap-3">
                <Button
                  label={t('injury.change')}
                  size="sm"
                  variant="secondary"
                  onPress={() => openChange(record, from, to)}
                />
                <Button
                  label={t('injury.undo')}
                  size="sm"
                  variant="secondary"
                  onPress={() => {
                    undoAdaptation(userId, injury.id, record.at);
                    announce(t('injury.undone'));
                  }}
                />
              </View>
            </View>
          ))}
        </>
      ) : null}

      <SectionLabel label={t('injury.updates')} hint={t('injury.updatesHint')} />
      {active ? (
        <Button
          label={t('injury.addUpdate')}
          variant="secondary"
          onPress={() => setUpdating(true)}
        />
      ) : null}
      {updates.length ? (
        <View className="mt-2">
          {updates.map((u, i) => (
            <View
              key={u.id}
              className={['flex-row items-start py-3', i > 0 ? 'border-t border-ink-700' : ''].join(
                ' ',
              )}
            >
              <View className="min-w-0 flex-1 pr-2">
                <Text className={ITEM_TITLE}>
                  {u.pain != null
                    ? `${t(`injury.trend.${u.trend}`)} · ${t('injury.painOf', { n: u.pain })}`
                    : t(`injury.trend.${u.trend}`)}
                </Text>
                <Text className={`mt-0.5 ${META_TEXT}`}>{dateKey(u.date)}</Text>
                {u.note ? <Text className={`mt-1 ${BODY_TEXT}`}>{u.note}</Text> : null}
              </View>
              <IconButton
                icon={<TrashIcon color={muted} size={18} />}
                tone="ghost"
                accessibilityLabel={`${t('injury.deleteUpdate')}: ${dateKey(u.date)}`}
                onPress={() => removeUpdate(u.id)}
              />
            </View>
          ))}
        </View>
      ) : (
        <Text className={`mt-2 ${HINT_TEXT}`}>{t('injury.noUpdates')}</Text>
      )}

      <View className="mt-9 gap-3">
        {active ? (
          <Button label={t('injury.resolve')} variant="brand" onPress={() => setResolving(true)} />
        ) : (
          <Button
            label={t('injury.reopen')}
            variant="secondary"
            onPress={() => {
              reopenInjury(userId, injury.id);
              announce(t('injury.reopened'));
            }}
          />
        )}
        <HoldButton
          label={t('injury.delete')}
          onComplete={() => {
            deleteInjury(userId, injury.id);
            announce(t('injury.deleted'));
            router.back();
          }}
        />
        <Text className={HINT_TEXT}>{t('injury.deleteHint')}</Text>
      </View>

      <InjuryUpdateSheet
        visible={updating}
        onClose={() => setUpdating(false)}
        userId={userId}
        injuryId={injury.id}
        lastPain={painNow}
      />
      <ResolveInjurySheet
        visible={resolving}
        onClose={() => setResolving(false)}
        userId={userId}
        injuryId={injury.id}
        startedOn={injury.startedOn}
      />
      <InjurySwapSheet
        target={changing?.target ?? null}
        userId={userId}
        locks={locks}
        onClose={() => setChanging(null)}
        onPick={(toId) => {
          if (!changing) return;
          const n = changeAdaptation(userId, injury.id, changing.at, toId);
          announce(t('injury.adaptDone', { n }));
        }}
      />
    </Screen>
  );
};

export default InjuryScreen;
