import { Redirect, useRouter } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { TopBar } from '@/components/TopBar';
import {
  Card,
  Screen,
  ScreenLead,
  SectionLabel,
  SegmentedControl,
  TextLink,
} from '@/components/ui';
import { BODY_TEXT, CARD_TITLE, HINT_TEXT, ITEM_TITLE } from '@/components/ui/typography';
import { useLiveQuery } from '@/db/useLiveQuery';
import { useAuth } from '@/features/auth/auth-context';
import { quizUrl } from '@/features/beta/links';
import { ProgramCard } from '@/features/training/components/ProgramCard';
import {
  FIT_ORDER,
  FIT_QUESTIONS,
  focusVersions,
  isAnswered,
  programFit,
  readFitAnswers,
  type FitAnswers,
  type FitTip,
} from '@/features/training/programs/program-fit';
import { recommendedProgramsQuery } from '@/features/training/programs.repo';
import { useI18n } from '@/i18n';
import { announce } from '@/lib/announce';
import { openExternal } from '@/lib/open-external';
import { settings } from '@/lib/storage';

/** The guide that teaches each thing worth working on (`docId`: `app-links.test.ts` reads them). */
const TIP_GUIDE: Record<FitTip, { docId: string }> = {
  pause: { docId: 'choosing-your-program' },
  lifts: { docId: 'lifting-technique' },
  reserve: { docId: 'training-intensity' },
};

/**
 * "Find your plan" (owner): six questions about the training behind the lifter, then their level,
 * why, the ready-made plan that fits it and what to work on first (`program-fit.ts`). Every answer
 * is kept on the phone as it is given, so coming back shows the result, and changing one moves it.
 */
const FindPlan = () => {
  const router = useRouter();
  const { t, locale } = useI18n();
  const { user } = useAuth();
  const { data: presets } = useLiveQuery(recommendedProgramsQuery(), []);
  const [answers, setAnswers] = useState(() => readFitAnswers(settings.getProgramFit()));

  if (!user) return <Redirect href="/" />;

  const fit = isAnswered(answers) ? programFit(answers) : null;
  const program = fit ? presets.find((p) => p.id === fit.programId) : undefined;

  const answer = (patch: Partial<FitAnswers>) => {
    const next = { ...answers, ...patch };
    setAnswers(next);
    settings.setProgramFit(next);
    // The result lands under the questions, out of a screen reader's way: said once it is there.
    if (isAnswered(next) && !fit) {
      announce(t('fit.levelIs', { level: t(`fit.level.${programFit(next).level}`) }));
    }
  };

  return (
    <Screen
      scroll
      edges={['top']}
      contentClassName="px-5 pb-10"
      header={<TopBar showBack title={t('fit.title')} />}
    >
      <ScreenLead text={t('fit.lead')} />
      <View className="gap-6">
        {FIT_ORDER.map((q) => (
          <SegmentedControl<string>
            key={q}
            label={t(`fit.q.${q}`)}
            segments={FIT_QUESTIONS[q].map((v) => ({
              value: v as string,
              label: t(`fit.a.${q}.${v}` as Parameters<typeof t>[0]),
            }))}
            value={answers[q]}
            onChange={(v) => answer({ [q]: v } as Partial<FitAnswers>)}
          />
        ))}
      </View>

      {fit ? (
        <>
          <SectionLabel label={t('fit.yourLevel')} rule />
          <Text className="text-2xl font-sans-bold text-accent">{t(`fit.level.${fit.level}`)}</Text>
          <Text className={`mt-1 ${BODY_TEXT}`}>{t(`fit.why.${fit.levelReason}`)}</Text>

          <SectionLabel label={t('fit.yourPlan')} hint={t(`fit.plan.${fit.planReason}`)} rule />
          {program ? <ProgramCard program={program} /> : null}
          {/* The focus is the card's; where a newcomer starts is said here (owner, 2026-12-28). */}
          {focusVersions(fit.programId).length ? (
            <Text className={`mt-2 ${HINT_TEXT}`}>{t('focus.hint')}</Text>
          ) : null}
          {fit.needsDays ? (
            <Text className={`mt-3 ${BODY_TEXT}`}>{t('fit.needsDays', { n: fit.needsDays })}</Text>
          ) : null}

          {fit.tips.length ? (
            <>
              <SectionLabel label={t('fit.first')} hint={t('fit.firstHint')} />
              <Card className="py-1">
                {fit.tips.map((tip, i) => (
                  <View key={tip} className={`py-3 ${i ? 'border-t border-ink-700' : ''}`}>
                    <Text className={ITEM_TITLE}>{t(`fit.tip.${tip}`)}</Text>
                    <Text className={`mt-0.5 ${BODY_TEXT}`}>{t(`fit.tipBody.${tip}`)}</Text>
                    <TextLink
                      className="mt-1 min-h-11 justify-center"
                      label={t('fit.readGuide')}
                      onPress={() =>
                        router.push({
                          pathname: '/docs/[id]',
                          params: { id: TIP_GUIDE[tip].docId },
                        })
                      }
                    />
                  </View>
                ))}
              </Card>
            </>
          ) : null}

          <Text className={`mt-9 ${CARD_TITLE}`}>{t('fit.knowledge')}</Text>
          <Text className={`mt-1 ${BODY_TEXT}`}>{t('fit.knowledgeBody')}</Text>
          <TextLink
            className="mt-1 min-h-11 justify-center"
            label={t('fit.knowledgeOpen')}
            onPress={() => openExternal(quizUrl(locale))}
          />
        </>
      ) : null}
    </Screen>
  );
};

export default FindPlan;
