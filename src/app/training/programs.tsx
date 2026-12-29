import { useLiveQuery } from '@/db/useLiveQuery';
import { Redirect, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { DumbbellIcon, TrophyIcon, PlusIcon, ScanQrIcon, SparksIcon } from '@/components/icons';
import { TopBar } from '@/components/TopBar';
import {
  Card,
  EmptyState,
  Input,
  NavCard,
  Screen,
  ScreenLead,
  SectionLabel,
} from '@/components/ui';
import type { Program } from '@/db/schema';
import { useAuth } from '@/features/auth/auth-context';
import { ProgramRow } from '@/features/training/components/ProgramRow';
import { ProgramSection } from '@/features/training/components/ProgramSection';
import { isHomePreset, presetProgramCopy } from '@/features/training/programs';
import {
  focusVersions,
  isAnswered,
  planOf,
  programFit,
  readFitAnswers,
} from '@/features/training/programs/program-fit';
import { ownProgramsQuery, recommendedProgramsQuery } from '@/features/training/programs.repo';
import { useEnrollment } from '@/features/training/useEnrollment';
import { useI18n, useT } from '@/i18n';
import { settings } from '@/lib/storage';
import { fold } from '@/lib/text';
import { useTheme } from '@/theme/theme-context';

/** From this many programs on the page a search field heads it: fewer read at a glance. */
const SEARCH_FROM = 8;

/**
 * Every program the lifter can start, off the Train tab (owner's request,
 * 2026-12-21: with many programs of their own the tab was a long scroll). The
 * program running now comes first, then the lifter's own as compact rows of one
 * card, with the ways to add one (owner's request, 2026-12-28); then the level
 * check, the ready-made plans and the ones for a home as cards. With no other
 * program of their own that section closes the page: it would only be the ways
 * to add one, above the plans a new lifter needs. The running program is not repeated
 * in its own section. A search field heads the page once it lists `SEARCH_FROM`
 * programs; a program's page stays `/training/program/[id]`.
 */
const Programs = () => {
  const router = useRouter();
  const t = useT();
  const { locale } = useI18n();
  const { user } = useAuth();
  const { brand, muted } = useTheme();
  const userId = user?.id ?? '';
  const { data: recommended } = useLiveQuery(recommendedProgramsQuery(), []);
  const { data: own } = useLiveQuery(ownProgramsQuery(userId), [userId]);
  const { enrollment, structure } = useEnrollment(userId);
  const [query, setQuery] = useState('');
  // Read again on every return: the answers change on their own screen.
  const [answers, setAnswers] = useState(() => readFitAnswers(settings.getProgramFit()));
  useFocusEffect(useCallback(() => setAnswers(readFitAnswers(settings.getProgramFit())), []));

  if (!user) return <Redirect href="/" />;

  const fit = isAnswered(answers) ? programFit(answers) : null;
  const runningId = enrollment?.programId ?? null;
  const runningPlanId = runningId && planOf(runningId);
  // From the live lists: the hook reads the program once, so a rename would not reach this page.
  // A focus version is in no list, since its plan's card offers it, and a preset is never renamed.
  const running =
    [...recommended, ...own].find((p) => p.id === runningId) ??
    (runningPlanId !== runningId ? (structure?.program ?? null) : null);
  const nameOf = (p: Program) => presetProgramCopy(p.id, locale)?.name ?? p.name;
  const needle = fold(query.trim());
  const says = (name: string) => !needle || fold(name).includes(needle);
  // A plan is found by the name of any of its versions, and is not offered while one of them runs.
  const versionNames = (p: Program) =>
    focusVersions(p.id).map((v) => presetProgramCopy(v.programId, locale)?.name ?? '');
  const shown = (p: Program) =>
    p.id !== runningPlanId && [nameOf(p), ...versionNames(p)].some(says);
  const ready = recommended.filter((p) => shown(p) && !isHomePreset(p.id));
  const atHome = recommended.filter((p) => shown(p) && isHomePreset(p.id));
  const mine = own.filter(shown);
  const runningShown = !!running && says(nameOf(running));
  const searchable = recommended.length + own.length >= SEARCH_FROM;
  const nothing = !!needle && !runningShown && !ready.length && !atHome.length && !mine.length;
  const ownFirst = own.some((p) => p.id !== running?.id);
  // The first block sits against the lead; every later one keeps its section's gap.
  const first = searchable ? 'search' : running ? 'running' : ownFirst ? 'own' : 'fit';
  // A program running is the page's lime card. With none, the two ways to get one are.
  const wayIn = running
    ? ({ tone: 'default', color: muted } as const)
    : ({ tone: 'brand', color: brand } as const);

  // The lifter's own: compact rows of one card, a long list stays short (owner's request,
  // 2026-12-21); create and scan close it, so it shows even empty.
  const ownSection =
    needle && !mine.length ? null : (
      <>
        <SectionLabel
          label={t('training.yourPrograms')}
          className={first === 'own' ? 'mt-0' : undefined}
        />
        <View className="gap-3">
          {mine.length ? (
            <Card className="py-1">
              {mine.map((p, i) => (
                <ProgramRow
                  key={p.id}
                  program={p}
                  className={i > 0 ? 'border-t border-ink-700' : ''}
                />
              ))}
            </Card>
          ) : null}
          <NavCard
            tone={wayIn.tone}
            icon={<PlusIcon color={wayIn.color} size={22} />}
            title={t('editor.createOwn')}
            line={t('editor.createOwnSub')}
            onPress={() => router.push('/training/edit/new')}
          />
          {/* A program another lifter shows as QR codes joins "Your programs". */}
          <NavCard
            icon={<ScanQrIcon color={muted} size={20} />}
            title={t('programShare.scan')}
            line={t('programShare.scanSub')}
            onPress={() => router.push('/training/scan')}
          />
        </View>
      </>
    );

  return (
    <Screen
      scroll
      edges={['top']}
      contentClassName="px-5 pb-10"
      header={<TopBar showBack title={t('programs.title')} />}
    >
      <ScreenLead text={t('programs.lead')} />
      {searchable ? (
        <Input
          value={query}
          onChangeText={setQuery}
          search={t('programs.search')}
          autoCapitalize="none"
          autoCorrect={false}
        />
      ) : null}
      {nothing ? (
        <View className="mt-6">
          <EmptyState hint={t('programs.noMatch', { query: query.trim() })} />
        </View>
      ) : null}

      {structure && running && runningShown ? (
        <>
          <SectionLabel
            label={t('training.currentProgram')}
            className={first === 'running' ? 'mt-0' : undefined}
          />
          {/* It opens the program, never starts it over; the words say it runs, not the lime. */}
          <NavCard
            tone="brand"
            icon={<DumbbellIcon color={brand} size={22} />}
            title={nameOf(running)}
            line={`${t('plan.currentBadge')} · ${t('training.weekOf', {
              week: structure.programWeek,
              total: structure.totalWeeks,
            })}`}
            onPress={() =>
              router.push({ pathname: '/training/program/[id]', params: { id: running.id } })
            }
          />
        </>
      ) : null}
      {ownFirst ? ownSection : null}

      {/* Before the plans: which one fits (owner). Once answered, it names the answer. */}
      {needle ? null : (
        <NavCard
          tone={wayIn.tone}
          icon={<TrophyIcon color={wayIn.color} size={22} />}
          title={t('fit.title')}
          line={
            fit
              ? t('fit.entryDone', {
                  level: t(`fit.level.${fit.level}`),
                  plan: presetProgramCopy(fit.programId, locale)?.name ?? '',
                })
              : t('fit.entry')
          }
          onPress={() => router.push('/training/fit')}
          className={first === 'fit' ? 'mb-6' : 'mb-6 mt-9'}
        />
      )}
      <ProgramSection
        label={t('training.recommended')}
        icon={<SparksIcon color={brand} size={18} />}
        programs={ready}
        className={needle ? undefined : 'mt-0'}
      />
      <ProgramSection
        label={t('training.atHome')}
        hint={t('training.atHomeHint')}
        programs={atHome}
      />

      {ownFirst ? null : ownSection}
    </Screen>
  );
};

export default Programs;
