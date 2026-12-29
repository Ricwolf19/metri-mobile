import { useLiveQuery } from '@/db/useLiveQuery';
import {
  Redirect,
  useFocusEffect,
  useLocalSearchParams,
  useNavigation,
  useRouter,
} from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import {
  ActivityIcon,
  ChevronRightIcon,
  EditIcon,
  SparksIcon,
  WarningIcon,
} from '@/components/icons';
import { TopBar } from '@/components/TopBar';
import {
  BlockingOverlay,
  Button,
  Card,
  ChoiceCarousel,
  type ChoiceCard,
  FadeInUp,
  HoldButton,
  Screen,
  SCREEN_GUTTER,
  SectionLabel,
  SwitchRow,
  TextLink,
  useDialog,
} from '@/components/ui';
import { CARD_TITLE, HINT_TEXT, LEAD_TEXT, META_TEXT } from '@/components/ui/typography';
import { useAuth } from '@/features/auth/auth-context';
import { NearbyLinks } from '@/features/nearby/NearbyLinks';
import { canShareProgram } from '@/features/plan/program-share';
import { FocusPicker } from '@/features/training/components/FocusPicker';
import { ProgramAbout } from '@/features/training/components/ProgramAbout';
import {
  ProgramQuickView,
  type QuickViewTarget,
} from '@/features/training/components/ProgramQuickView';
import {
  isHomePreset,
  presetDayName,
  presetProgramCopy,
  presetRoutineName,
} from '@/features/training/programs';
import { focusOf, focusVersions } from '@/features/training/programs/program-fit';
import { deleteProgramTree } from '@/features/training/authoring.repo';
import type { EffortMode } from '@/db/schema';
import { EFFORT_MODES, effortModeFor } from '@/features/training/effort-mode';
import { activeEnrollmentQuery, setEffortMode } from '@/features/training/enroll';
import { exerciseIdsOn } from '@/features/training/injuries/adapt.repo';
import { LOCK_HEX } from '@/features/training/injuries/locks';
import { useInjuryLocks } from '@/features/training/injuries/useInjuryLocks';
import {
  dayDisplayName,
  EFFORT_MODE_COPY,
  phaseMeta,
  routineDisplayName,
  scheduleLabel,
} from '@/features/training/labels';
import { getProgram, getProgramTree } from '@/features/training/programs.repo';
import { resumableEnrollmentsQuery, resumePlace } from '@/features/training/resume.repo';
import { useResumeProgram } from '@/features/training/useResumeProgram';
import { useSuggestionSetting } from '@/features/training/useSuggestionSetting';
import { programSheetHtml } from '@/features/print/program-sheet';
import { programSheetInput } from '@/features/print/program-sheet-data';
import { usePdfActions } from '@/features/print/usePdfActions';
import { useI18n, useT } from '@/i18n';
import { announce } from '@/lib/announce';
import { useDateFormat } from '@/lib/useDateFormat';
import { useNumberFormat } from '@/lib/useNumberFormat';
import { afterTransition } from '@/lib/useTransitionSettled';
import { useTheme } from '@/theme/theme-context';

/** One glyph per effort-logging mode: a measured scale, plain words, the lifter's own pen. */
const EFFORT_MODE_ICON: Record<EffortMode, ChoiceCard<EffortMode>['Icon']> = {
  rir: ActivityIcon,
  simple: SparksIcon,
  free: EditIcon,
};

/** Program detail: phases/splits (schedule shown when active), a quick view of any phase or split, Start / Continue / Switch, Edit + hold-to-delete for the owner. */
const ProgramDetail = () => {
  const { id, focus: picked } = useLocalSearchParams<{ id: string; focus?: string }>();
  const router = useRouter();
  const t = useT();
  const { muted } = useTheme();
  const { locale } = useI18n();
  const dialog = useDialog();
  const { user } = useAuth();
  const { date } = useDateFormat();
  const { style: numberStyle } = useNumberFormat();
  const pdf = usePdfActions();
  const programId = typeof id === 'string' ? id : '';
  // A device setting per program, offered on custom programs only: never a built-in one.
  const suggestion = useSuggestionSetting(programId);

  const { data: enrollments } = useLiveQuery(activeEnrollmentQuery(user?.id ?? ''), [user?.id]);
  const enrollment = enrollments[0] ?? null;
  const enrolledHere = enrollment?.programId === programId;
  // The running version is a fact; anywhere else only what the lifter picked is marked.
  const focus = enrolledHere
    ? focusVersions(programId).find((v) => v.programId === programId)?.focus
    : focusOf(programId, picked);
  // An ended run of this program, to pick up where it was left (owner's request, 2026-12-21).
  const { data: resumables } = useLiveQuery(resumableEnrollmentsQuery(user?.id ?? ''), [user?.id]);
  const ended = enrolledHere
    ? null
    : (resumables.find((r) => r.enrollment.programId === programId)?.enrollment ?? null);
  const resumer = useResumeProgram(user?.id ?? '');
  // Its exercises that load a problem the lifter reported (owner's call, 2026-12-10).
  const locks = useInjuryLocks(user?.id ?? '');

  const [program, setProgram] = useState(() => (programId ? getProgram(programId) : null));
  const [tree, setTree] = useState(() => getProgramTree(programId, null));
  const [quick, setQuick] = useState<QuickViewTarget | null>(null);
  // Opening an exercise's guide closes the quick view (a sheet is a Modal, drawn
  // over anything pushed); coming back reopens it where the lifter was.
  const navigation = useNavigation();
  const resumeAt = useRef<QuickViewTarget | null>(null);
  useFocusEffect(
    useCallback(() => {
      const at = resumeAt.current;
      if (!at) return;
      resumeAt.current = null;
      return afterTransition(navigation, () => setQuick(at));
    }, [navigation]),
  );
  // Reload on focus: the editors behind Edit write straight to SQLite. Keyed by
  // the enrollment's id, not its row: an effort-mode pick rewrites the row and
  // changes nothing in the tree.
  const enrolledId = enrolledHere && enrollment ? enrollment.id : null;
  useFocusEffect(
    useCallback(() => {
      setProgram(programId ? getProgram(programId) : null);
      setTree(getProgramTree(programId, enrolledId));
    }, [programId, enrolledId]),
  );

  if (!program || !user) return <Redirect href="/training" />;

  // Read only while a problem is active: the tree's exercises, each once.
  const lockedHere = locks.active.length
    ? exerciseIdsOn(tree.routines.flatMap((r) => r.days.map((d) => d.id))).filter((exerciseId) =>
        locks.lockOf(exerciseId),
      ).length
    : 0;

  const preset = presetProgramCopy(program.id, locale);
  // Effort logging belongs to the enrollment (a preset is not editable), so it
  // is offered only while this program runs; unset, the program's default shows.
  const effortMode =
    enrolledHere && enrollment ? effortModeFor(enrollment.programId, enrollment.effortMode) : null;
  const effortCards: ChoiceCard<EffortMode>[] = EFFORT_MODES.map((mode) => ({
    value: mode,
    label: t(EFFORT_MODE_COPY[mode].label),
    caption: t(EFFORT_MODE_COPY[mode].caption),
    Icon: EFFORT_MODE_ICON[mode],
  }));

  const mine = program.isCustom && program.userId === user.id;
  const totalWeeks = tree.routines.reduce((sum, r) => sum + r.durationWeeks, 0);

  const onPrimary = () => {
    if (enrolledHere) {
      router.dismissTo('/training');
      return;
    }
    router.push({
      pathname: '/training/start/[id]',
      params: {
        id: programId,
        ...(enrollment ? { switch: '1' } : {}),
        ...(focus ? { focus } : {}),
      },
    });
  };
  const primaryLabel = enrolledHere
    ? t('training.enrolled')
    : ended
      ? t('resume.startOver')
      : enrollment
        ? t('training.switch')
        : t('training.enroll');
  // Where the ended run stood: its phase and the week of the whole program.
  const endedPlace = ended ? resumePlace(ended, t) : null;

  // The tree on screen — the enrolled copy when it runs here — is what travels and prints.
  const shownCopy = enrolledHere && enrollment ? enrollment.id : null;
  // Only the lifter's own programs travel by QR: every install has the presets, enrolled or not.
  const shareable = canShareProgram(program);
  const onShare = () =>
    router.push({
      pathname: '/training/program/share/[id]',
      params: shownCopy ? { id: programId, up: shownCopy } : { id: programId },
    });
  const onPrint = () =>
    pdf.open(t('print.programTitle'), () => {
      const input = programSheetInput({
        programId,
        userProgramId: shownCopy,
        locale,
        t,
        numberStyle,
        printedOn: t('print.printedOn', { date: date(new Date()) }),
      });
      return input ? { html: programSheetHtml(input, t), title: input.name } : null;
    });

  const remove = () => {
    if (!deleteProgramTree(programId)) {
      dialog.show({
        title: t('editor.inUseProgram'),
        actions: [{ label: t('common.continue'), style: 'cancel' }],
      });
      return;
    }
    announce(t('editor.deletedToast'));
    router.dismissTo('/training');
  };

  return (
    <Screen
      scroll
      edges={['top']}
      contentClassName="px-5 pb-10"
      header={
        <TopBar
          showBack
          title={preset?.name ?? program.name}
          subtitle={t('training.phasesWeeks', { phases: tree.routines.length, weeks: totalWeeks })}
        />
      }
    >
      <FadeInUp>
        <ProgramAbout
          programId={program.id}
          lead={preset?.description ?? (program.description || t('training.noDescription'))}
          empty={!preset && !program.description}
        />
        {/* A home preset says plainly what home training cannot do: the guide that
            explains it, and a gym near you for when the dumbbells stop being enough. */}
        {isHomePreset(program.id) ? (
          <View className="-mt-2 mb-5 gap-4">
            <TextLink
              size="base"
              label={t('program.homeGuide')}
              onPress={() =>
                router.push({ pathname: '/docs/[id]', params: { id: 'training-at-home' } })
              }
            />
            <NearbyLinks places={['gym']} bleed={SCREEN_GUTTER} />
          </View>
        ) : null}
      </FadeInUp>

      {/* The page is the picked version's: its phases, its sheet and what Start begins. */}
      <FocusPicker
        className="mb-6"
        programId={programId}
        value={focus}
        onChange={(next, versionId) => router.setParams({ id: versionId, focus: next })}
      />

      {lockedHere ? (
        // Glyph and words, never the colour alone: the splits say which in the quick view.
        <View className="mb-5">
          <View className="flex-row items-start gap-2">
            <View className="pt-0.5">
              <WarningIcon color={LOCK_HEX} size={16} />
            </View>
            <Text className="min-w-0 flex-1 text-sm font-sans-semibold text-red-400">
              {t('injury.programNotice', { n: lockedHere })}
            </Text>
          </View>
          {enrolledHere ? (
            <View className="mt-3 flex-row">
              <Button
                label={t('injury.adaptCta')}
                size="sm"
                variant="secondary"
                onPress={() => router.push('/training/injury/adapt')}
              />
            </View>
          ) : (
            <Text className={`mt-1 ${HINT_TEXT}`}>{t('injury.programNoticeHint')}</Text>
          )}
        </View>
      ) : null}

      <SectionLabel label={t('editor.phases')} className="mt-0" />
      <View className="gap-3">
        {tree.routines.map((routine, i) => (
          <FadeInUp key={routine.id} delay={i * 60}>
            <Card>
              {/* Stacked, never side by side: a preset phase name ("Fase 3 — Semana 1
                  (A·B·A)") and its weeks + RM test line both run long in Spanish, and
                  on one row they pushed each other off the screen. */}
              <Pressable
                onPress={() => setQuick({ routineId: routine.id, dayId: null })}
                accessibilityRole="button"
                accessibilityHint={t('program.quickViewHint')}
                className="-m-1 flex-row items-center rounded-field p-1 active:bg-ink-750"
              >
                <View className="min-w-0 flex-1">
                  <Text className={CARD_TITLE}>
                    {routineDisplayName(
                      {
                        name: presetRoutineName(program.id, routine.id, routine.name, locale),
                        orderIndex: routine.orderIndex,
                      },
                      t,
                    )}
                  </Text>
                  <Text className={`mt-0.5 ${META_TEXT}`}>{phaseMeta(routine, t)}</Text>
                </View>
                <View className="ml-2 shrink-0">
                  <ChevronRightIcon color={muted} size={18} />
                </View>
              </Pressable>
              {/* The splits are rows of the phase's card between hairlines, not boxes in it. */}
              <View className="mt-2">
                {routine.days.map((day) => {
                  const schedule = scheduleLabel(day, t);
                  // Every split opens the quick view on itself; on the active copy
                  // the quick view links on to the split's editor (the schedule
                  // lives there).
                  return (
                    <Pressable
                      key={day.id}
                      onPress={() => setQuick({ routineId: routine.id, dayId: day.id })}
                      accessibilityRole="button"
                      accessibilityHint={t('program.quickViewHint')}
                      className="min-h-11 flex-row items-center border-t border-ink-700 py-2 active:opacity-80"
                    >
                      <Text className="min-w-0 flex-1 text-sm text-ink-50">
                        {dayDisplayName(
                          {
                            name: presetDayName(program.id, routine.id, day.id, day.name, locale),
                            orderIndex: day.orderIndex,
                          },
                          t,
                        )}
                      </Text>
                      {schedule ? (
                        <Text className={`ml-2 shrink-0 ${META_TEXT}`}>{schedule}</Text>
                      ) : null}
                      <View className="ml-1 shrink-0">
                        <ChevronRightIcon color={muted} size={16} />
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            </Card>
          </FadeInUp>
        ))}
      </View>

      <ProgramQuickView
        programId={program.id}
        routines={tree.routines}
        target={quick}
        current={
          enrolledHere && enrollment?.currentRoutineId
            ? { routineId: enrollment.currentRoutineId, week: enrollment.currentWeek }
            : null
        }
        onClose={() => setQuick(null)}
        locks={locks}
        onOpenExercise={(at) => {
          resumeAt.current = at;
          setQuick(null);
        }}
        onEditDay={
          enrolledHere
            ? (dayId) => {
                setQuick(null);
                router.push({ pathname: '/training/edit/day/[id]', params: { id: dayId } });
              }
            : undefined
        }
      />

      {effortMode && enrollment ? (
        <View>
          <SectionLabel label={t('program.effortMode')} hint={t('program.effortModeHint')} />
          {/* A setting, not a draft: saved on the pick, and an open session follows it. */}
          <ChoiceCarousel
            items={effortCards}
            value={effortMode}
            onChange={(mode) => setEffortMode(user.id, enrollment.id, mode)}
            bleed={SCREEN_GUTTER}
          />
          <Text className={`mt-3 ${HINT_TEXT}`}>{t(EFFORT_MODE_COPY[effortMode].description)}</Text>
        </View>
      ) : null}

      {/* Offered whether or not the program runs: saved on the flip, and an open session follows it. */}
      {suggestion.offered ? (
        <Card className="mt-6">
          <SwitchRow
            title={t('program.setSuggestion')}
            body={t('program.setSuggestionHint')}
            value={suggestion.enabled}
            onValueChange={suggestion.setEnabled}
          />
        </Card>
      ) : null}

      <View className="mt-6 gap-3">
        {ended && endedPlace ? (
          <>
            <Text className={LEAD_TEXT}>{t('resume.detailLead', { place: endedPlace })}</Text>
            <Button
              variant="brand"
              size="lg"
              label={t('resume.detailCta')}
              onPress={() => resumer.resume(ended, () => router.dismissTo('/training'))}
            />
          </>
        ) : null}
        <Button
          variant={ended ? 'secondary' : 'brand'}
          size="lg"
          label={primaryLabel}
          onPress={onPrimary}
        />
        <View className="flex-row gap-3">
          {shareable ? (
            <View className="min-w-0 flex-1">
              <Button label={t('programShare.action')} onPress={onShare} />
            </View>
          ) : null}
          <View className="min-w-0 flex-1">
            <Button label={t('print.programPdf')} onPress={onPrint} />
          </View>
        </View>
        {mine ? (
          <Button
            label={t('editor.edit')}
            onPress={() =>
              router.push({ pathname: '/training/edit/program/[id]', params: { id: programId } })
            }
          />
        ) : null}
        {mine ? (
          <View className="mt-4">
            <HoldButton label={t('editor.deleteProgram')} onComplete={remove} />
          </View>
        ) : null}
      </View>
      {pdf.overlay}
      <BlockingOverlay
        visible={resumer.resuming}
        onShow={resumer.onShow}
        label={t('resume.continuing')}
      />
    </Screen>
  );
};

export default ProgramDetail;
