import { useLiveQuery } from '@/db/useLiveQuery';
import { Redirect, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { TrophyIcon, PlusIcon, ScanQrIcon, SparksIcon } from '@/components/icons';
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
import { activeEnrollmentQuery } from '@/features/training/enroll';
import { isHomePreset, presetProgramCopy } from '@/features/training/programs';
import {
  focusVersions,
  isAnswered,
  planOf,
  programFit,
  readFitAnswers,
} from '@/features/training/programs/program-fit';
import { ownProgramsQuery, recommendedProgramsQuery } from '@/features/training/programs.repo';
import { useI18n, useT } from '@/i18n';
import { settings } from '@/lib/storage';
import { fold } from '@/lib/text';
import { useTheme } from '@/theme/theme-context';

/** From this many programs on the page a search field heads it: fewer read at a glance. */
const SEARCH_FROM = 8;

/**
 * Every program the lifter can start, off the Train tab (owner's request,
 * 2026-12-21: with many programs of their own the tab was a long scroll): the
 * ready-made plans and the ones for a home as cards, then the lifter's own as
 * compact rows of one card, with the ways to add one. The program running now
 * is the tab's, so it is not listed again. A search field heads the page once
 * it lists `SEARCH_FROM` programs; a program's page stays `/training/program/[id]`.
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
  const { data: enrollments } = useLiveQuery(activeEnrollmentQuery(userId), [userId]);
  const [query, setQuery] = useState('');
  // Read again on every return: the answers change on their own screen.
  const [answers, setAnswers] = useState(() => readFitAnswers(settings.getProgramFit()));
  useFocusEffect(useCallback(() => setAnswers(readFitAnswers(settings.getProgramFit())), []));

  if (!user) return <Redirect href="/" />;

  const fit = isAnswered(answers) ? programFit(answers) : null;
  // Whichever of a plan's focus versions runs, its one card is the tab's.
  const runningId = enrollments[0] ? planOf(enrollments[0].programId) : null;
  // A version is found by its own name, on its plan's card.
  const namesOf = (p: Program) => [
    presetProgramCopy(p.id, locale)?.name ?? p.name,
    ...focusVersions(p.id).map((v) => presetProgramCopy(v.programId, locale)?.name ?? ''),
  ];
  const needle = fold(query.trim());
  const shown = (p: Program) =>
    p.id !== runningId && (!needle || namesOf(p).some((name) => fold(name).includes(needle)));
  const ready = recommended.filter((p) => shown(p) && !isHomePreset(p.id));
  const atHome = recommended.filter((p) => shown(p) && isHomePreset(p.id));
  const mine = own.filter(shown);
  const listed = recommended.length + own.length - (runningId ? 1 : 0);
  const nothing = !!needle && !ready.length && !atHome.length && !mine.length;

  return (
    <Screen
      scroll
      edges={['top']}
      contentClassName="px-5 pb-10"
      header={<TopBar showBack title={t('programs.title')} />}
    >
      <ScreenLead text={t('programs.lead')} />
      {/* Before the plans: which one fits (owner). Once answered, it names the answer. */}
      {needle ? null : (
        <NavCard
          tone="brand"
          icon={<TrophyIcon color={brand} size={22} />}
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
          className="mb-6"
        />
      )}
      {listed >= SEARCH_FROM ? (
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

      <ProgramSection
        label={t('training.recommended')}
        icon={<SparksIcon color={brand} size={18} />}
        programs={ready}
        className={listed >= SEARCH_FROM ? undefined : 'mt-0'}
      />
      <ProgramSection
        label={t('training.atHome')}
        hint={t('training.atHomeHint')}
        programs={atHome}
      />

      {/* The lifter's own: compact rows of one card, a long list stays short (owner's request,
          2026-12-21); create and scan close it, so it shows even empty. */}
      {needle && !mine.length ? null : (
        <>
          <SectionLabel label={t('training.yourPrograms')} />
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
              tone="brand"
              icon={<PlusIcon color={brand} size={22} />}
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
      )}
    </Screen>
  );
};

export default Programs;
