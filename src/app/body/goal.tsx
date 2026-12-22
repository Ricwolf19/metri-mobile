import { useRouter } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';

import { TopBar } from '@/components/TopBar';
import {
  Button,
  Notice,
  Screen,
  SectionLabel,
  Select,
  Stepper,
  TOP_BAR_GAP,
  useScrollEdge,
  type SelectItem,
} from '@/components/ui';
import {
  BODY_TEXT,
  CARD_TITLE,
  HINT_TEXT,
  LEAD_TEXT,
  VALUE_TEXT,
} from '@/components/ui/typography';
import type { BodyPhase, TrainingLevel } from '@/db/schema';
import { useAuth } from '@/features/auth/auth-context';
import { startGoal } from '@/features/body/body-goals.repo';
import { PhasePicker } from '@/features/body/components/PhasePicker';
import { PhaseSummary, type SummaryRow } from '@/features/body/components/PhaseSummary';
import { StepGuides } from '@/features/body/components/StepGuides';
import { StepProgress } from '@/features/body/components/StepProgress';
import { suggestPhase } from '@/features/body/phase';
import { paceStepKind, PHASE_STEPS, phaseMoves, stepGuides } from '@/features/body/phase-steps';
import {
  BREAK_WEEKS,
  BULK_END_PCT,
  CUT_BLOCK_WEEKS,
  cutDuration,
  cutGoal,
} from '@/features/body/plan';
import { clampRate, suggestRate } from '@/features/body/rate';
import { phaseTargets } from '@/features/body/targets';
import { bodyweightNow, useBodyLog } from '@/features/body/useBodyLog';
import { MacroStats } from '@/features/nutrition/components/MacroStats';
import { DAY_ORDER, WEEKDAY_KEY } from '@/features/training/labels';
import { fromKg } from '@/features/training/progression';
import { useT } from '@/i18n';
import { announce } from '@/lib/announce';
import { settings } from '@/lib/storage';
import { useNumberFormat } from '@/lib/useNumberFormat';

const LEVELS: TrainingLevel[] = ['beginner', 'intermediate', 'advanced'];
const RATE_STEP = 0.05;
/** The goal weight steps by half a kilo (≈1 lb). */
const GOAL_STEP = 0.5;
const LAST_STEP = PHASE_STEPS.length - 1;

const clamp = (n: number, min: number, max: number): number => Math.min(max, Math.max(min, n));
const roundHalf = (n: number): number => Math.round(n * 2) / 2;
const roundTo10 = (n: number): number => Math.round(n / 10) * 10;

/**
 * One choice inside a step: its name, what it means, then the control. On the page itself, never
 * in a card: the editor is one form, and the space between choices sets them apart (owner's
 * call, 2026-12-03: a container only where it delimits something).
 */
const Block = ({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: React.ReactNode;
}) => (
  <View className="gap-4">
    <View>
      <Text className={CARD_TITLE}>{title}</Text>
      {hint ? <Text className={`mt-1 ${LEAD_TEXT}`}>{hint}</Text> : null}
    </View>
    {children}
  </View>
);

/**
 * Start a nutrition phase, one step at a time (owner's call, 2026-12-02: `phase-steps.ts`):
 * 1 the phase, 2 how it moves, 3 the targets that follow, 4 a review with the check-in day.
 * Each later step shows what was chosen before it (a tap goes back there), and each ends on
 * the guides that answer its usual doubts. The phase is pre-selected from body fat when it is
 * known, with the reason shown — a suggestion to overrule, never a gate. A cut is planned
 * from its GOAL: metri recommends where to stop (`cutGoal`), the pace stays in the healthy
 * band for that body fat (`suggestRate`), and the length follows from both — in blocks with
 * maintenance breaks (`cutDuration`) — instead of a length picked first and a pace forced to
 * fit it. The maths and the row saved are unchanged by the steps.
 */
const BodyGoalEditor = () => {
  const t = useT();
  const { num } = useNumberFormat();
  const router = useRouter();
  const { user } = useAuth();
  const units = settings.getUnits();
  const log = useBodyLog(user?.id ?? '', user?.sex ?? null);
  const edge = useScrollEdge();
  const scrollRef = useRef<ScrollView>(null);

  const weightKg = bodyweightNow(log, user?.weightKg ?? null);
  const suggestion = useMemo(
    () => suggestPhase({ sex: user?.sex ?? null, bodyFatPct: user?.bodyFatPct ?? null }),
    [user?.sex, user?.bodyFatPct],
  );

  const [phase, setPhase] = useState<BodyPhase>(suggestion?.phase ?? 'maintain');
  const [level, setLevel] = useState<TrainingLevel>('intermediate');
  const [rate, setRate] = useState<number | null>(null);
  const [weeks, setWeeks] = useState(12);
  const [goalKg, setGoalKg] = useState<number | null>(null);
  const [weekday, setWeekday] = useState('2');
  const [stepIndex, setStepIndex] = useState(0);
  // The furthest step reached: the progress bar opens any step up to it.
  const [reached, setReached] = useState(0);

  if (!user) return null;

  const sex = user.sex ?? null;
  const band = suggestRate({
    phase,
    weightKg: weightKg ?? 0,
    level,
    sex,
    bodyFatPct: user.bodyFatPct,
  });
  const moves = phaseMoves(phase);
  // The stepper edits a magnitude; the sign comes from the phase. A remembered
  // pace never leaves the band (a new body-fat reading can move it).
  const magnitude = clamp(rate ?? Math.abs(band.kgPerWeek), band.minKg, band.maxKg);
  const signedRate = moves ? clampRate(phase === 'cut' ? -magnitude : magnitude, weightKg ?? 0) : 0;

  // A cut runs to a goal weight: the lifter's, else the recommended end, never
  // under the lean floor and always at least one step below today.
  const goal =
    phase === 'cut' && weightKg != null
      ? cutGoal({ sex, weightKg, bodyFatPct: user.bodyFatPct, heightCm: user.heightCm })
      : null;
  const goalMax = weightKg != null ? roundHalf(weightKg - GOAL_STEP) : 0;
  const goalMin = Math.min(goalMax, roundHalf(goal?.floorKg ?? (weightKg ?? 0) * 0.8));
  const goalWeight =
    phase === 'cut' && weightKg != null
      ? clamp(
          goalKg ?? roundHalf(goal && !goal.alreadyLean ? goal.pickKg : weightKg * 0.95),
          goalMin,
          goalMax,
        )
      : null;
  const plan =
    goalWeight != null && weightKg != null ? cutDuration(weightKg - goalWeight, magnitude) : null;
  const durationWeeks = phase === 'cut' && plan ? plan.firstBlockWeeks : weeks;
  const inUnits = (kg: number) => num(fromKg(kg, units));

  const ready = weightKg != null && user.tdee != null;
  // The same computation a running phase refreshes through (`phaseTargets`).
  const macros =
    ready && weightKg != null
      ? phaseTargets({
          phase,
          rateKgPerWeek: signedRate,
          tdee: user.tdee!,
          bmr: user.bmr,
          sex: user.sex,
          weightKg,
          bodyFatPct: user.bodyFatPct,
        })
      : null;

  // Targets are whole tens (`energyTarget`): a hold reads as at maintenance, not "4 kcal below".
  const kcalGap = macros && user.tdee != null ? macros.kcal - roundTo10(user.tdee) : 0;

  const step = PHASE_STEPS[stepIndex];
  const kind = paceStepKind(phase);
  const stepLabels = [
    t('goal.step.phase'),
    t(kind === 'hold' ? 'goal.step.length' : 'goal.step.pace'),
    t('goal.step.targets'),
    t('goal.step.review'),
  ];
  const guides = stepGuides(step, {
    phase,
    hasBodyFat: user.bodyFatPct != null,
    hasTdee: user.tdee != null,
  });

  const levelItems: SelectItem<TrainingLevel>[] = LEVELS.map((l) => ({
    value: l,
    label: t(`goal.level.${l}`),
  }));
  const weekdayItems: SelectItem<string>[] = DAY_ORDER.map((w) => ({
    value: String(w),
    label: t(WEEKDAY_KEY[w]),
  }));

  /** Every step opens at its top, and a screen reader hears which one it is. */
  const go = (index: number) => {
    const next = clamp(index, 0, LAST_STEP);
    setStepIndex(next);
    setReached((r) => Math.max(r, next));
    scrollRef.current?.scrollTo({ y: 0, animated: false });
    announce(
      t('goal.stepName', { n: next + 1, total: PHASE_STEPS.length, name: stepLabels[next] }),
    );
  };

  // What each step settled, a line each: the later steps show the ones before them.
  const paceValue = [
    goalWeight != null ? t('goal.summaryGoal', { n: inUnits(goalWeight), unit: units }) : null,
    moves
      ? t(phase === 'cut' ? 'goal.losing' : 'goal.gaining', { n: inUnits(magnitude), unit: units })
      : null,
    t('goal.weeks', { n: durationWeeks }),
  ]
    .filter(Boolean)
    .join(' · ');
  const summary: SummaryRow[] = [
    { step: 0, label: stepLabels[0], value: t(`goal.phase.${phase}`) },
    { step: 1, label: stepLabels[1], value: paceValue },
    ...(macros
      ? [
          {
            step: 2,
            label: stepLabels[2],
            value: `${num(macros.kcal)} kcal · ${t('diary.macroLine', {
              p: Math.round(macros.proteinG),
              c: Math.round(macros.carbsG),
              f: Math.round(macros.fatG),
            })}`,
          },
        ]
      : []),
  ];

  const onStart = () => {
    if (!macros || weightKg == null) return;
    const checkinWeekday = Number(weekday);
    startGoal(user.id, {
      phase,
      startDate: log.today,
      startWeightKg: weightKg,
      rateKgPerWeek: signedRate,
      durationWeeks,
      checkinWeekday,
      trainingLevel: phase === 'bulk' ? level : null,
      bodyFatPctAtStart: user.bodyFatPct,
      tdeeAtStart: user.tdee,
      targetKcal: macros.kcal,
      proteinG: macros.proteinG,
      fatG: macros.fatG,
      carbsG: macros.carbsG,
    });
    announce(t('goal.started'));
    router.back();
  };

  const needsTdee = (
    <View>
      <Text className={BODY_TEXT}>{t('goal.needsTdee')}</Text>
      <View className="mt-4">
        <Button
          label={t('home.openBmr')}
          variant="secondary"
          onPress={() => router.push('/calculators/tdee')}
        />
      </View>
    </View>
  );

  const titleKey =
    step === 'pace' ? (`goal.stepTitle.${kind}` as const) : (`goal.stepTitle.${step}` as const);
  const hintKey =
    step === 'pace' ? (`goal.stepHint.${kind}` as const) : (`goal.stepHint.${step}` as const);

  return (
    <Screen
      scrollEdge={edge}
      header={<TopBar showBack title={t('goal.title')} subtitle={t('goal.subtitle')} />}
      footer={
        <View className="flex-row gap-2">
          {stepIndex > 0 ? (
            <View className="flex-1">
              <Button
                label={t('goal.prevStep')}
                variant="secondary"
                fullWidth
                onPress={() => go(stepIndex - 1)}
              />
            </View>
          ) : null}
          <View className="flex-1">
            {stepIndex === LAST_STEP ? (
              <Button
                label={t('goal.start')}
                variant="brand"
                fullWidth
                disabled={!macros}
                onPress={onStart}
              />
            ) : (
              <Button
                label={t('goal.nextStep')}
                variant="brand"
                fullWidth
                // The review needs targets, and targets need maintenance calories.
                disabled={step === 'targets' && !macros}
                onPress={() => go(stepIndex + 1)}
              />
            )}
          </View>
        </View>
      }
    >
      <ScrollView
        ref={scrollRef}
        onScroll={edge.onScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        // Android 12+'s stretch overscroll takes the next touch while it relaxes
        // (AGENTS "No overscroll stretch").
        overScrollMode="never"
        contentContainerClassName="px-5 pb-10"
      >
        <View style={{ height: TOP_BAR_GAP }} />
        <StepProgress labels={stepLabels} current={stepIndex} reached={reached} onJump={go} />

        {/* The choices this step follows from; the review lists them all below instead. */}
        {step === 'pace' || step === 'targets' ? (
          <PhaseSummary
            className="mt-5"
            rows={summary.filter((row) => row.step < stepIndex)}
            onJump={go}
          />
        ) : null}

        <SectionLabel className="mt-7" label={t(titleKey)} hint={t(hintKey)} />

        {step === 'phase' ? (
          <View className="gap-3">
            {/* Off a card, the notice keeps a step of room before the options under it. */}
            {!ready ? <View className="mb-3">{needsTdee}</View> : null}
            <PhasePicker
              value={phase}
              suggested={suggestion?.phase ?? null}
              onChange={(p) => {
                setPhase(p);
                setRate(null);
                setGoalKg(null);
              }}
            />
            <Text className={HINT_TEXT}>
              {suggestion ? t(suggestion.reasonKey) : t('goal.noSuggestion')}
            </Text>
          </View>
        ) : null}

        {step === 'pace' ? (
          <View className="gap-8">
            {goalWeight != null ? (
              <Block title={t('goal.goalLabel')} hint={t('goal.goalHint')}>
                <Stepper
                  label={t('goal.goalWeight', { unit: units })}
                  value={goalWeight}
                  onChange={setGoalKg}
                  min={goalMin}
                  max={goalMax}
                  step={GOAL_STEP}
                  format={inUnits}
                />
                <Text className={HINT_TEXT}>
                  {!goal
                    ? t('goal.goalNoData')
                    : goal.alreadyLean
                      ? t(goal.basis === 'bodyFat' ? 'goal.alreadyLeanFat' : 'goal.alreadyLeanBmi')
                      : goal.basis === 'bodyFat'
                        ? t('goal.recommendFat', {
                            min: inUnits(goal.minKg),
                            max: inUnits(goal.maxKg),
                            unit: units,
                          })
                        : t('goal.recommendBmi', { max: inUnits(goal.maxKg), unit: units })}
                </Text>
                {goal && goalWeight <= goalMin ? (
                  <Notice tone="warn" text={t('goal.atFloor')} />
                ) : null}
              </Block>
            ) : null}

            {moves ? (
              <Block
                title={t('goal.rateLabel')}
                hint={t(`goal.rateHint.${phase as 'cut' | 'bulk'}`)}
              >
                {phase === 'bulk' ? (
                  <Select
                    label={t('goal.levelLabel')}
                    items={levelItems}
                    value={level}
                    onChange={(l) => {
                      setLevel(l);
                      setRate(null);
                    }}
                  />
                ) : null}
                <Stepper
                  label={t('goal.perWeek', { unit: units })}
                  value={magnitude}
                  onChange={setRate}
                  min={band.minKg}
                  max={band.maxKg}
                  step={RATE_STEP}
                  format={inUnits}
                />
                <Text className={HINT_TEXT}>
                  {t('goal.rateRange', {
                    min: inUnits(band.minKg),
                    max: inUnits(band.maxKg),
                    unit: units,
                  })}
                  {phase === 'bulk' && sex
                    ? ` ${t('goal.bulkEnd', { pct: BULK_END_PCT[sex] })}`
                    : ''}
                </Text>
              </Block>
            ) : null}

            {phase === 'cut' && plan ? (
              // Derived, never picked: the goal and the pace decide the length.
              <Block title={t('goal.duration')}>
                <View>
                  <Text className={`text-xl ${VALUE_TEXT}`}>
                    {t('goal.weeks', { n: plan.firstBlockWeeks })}
                  </Text>
                  <Text className={`mt-1 ${HINT_TEXT}`}>
                    {plan.blocks > 1
                      ? t('goal.blocks', {
                          total: plan.totalWeeks,
                          blocks: plan.blocks,
                          block: CUT_BLOCK_WEEKS,
                          rest: BREAK_WEEKS,
                          calendar: plan.calendarWeeks,
                        })
                      : t('goal.toGoal', { n: plan.totalWeeks })}
                  </Text>
                </View>
              </Block>
            ) : (
              <Block title={t('goal.duration')}>
                {/* The block's title names it on screen; the buttons still say what they move. */}
                <Stepper
                  value={weeks}
                  onChange={setWeeks}
                  min={4}
                  max={24}
                  format={(n) => t('goal.weeks', { n })}
                  decLabel={t('common.decreaseNamed', { label: t('goal.duration') })}
                  incLabel={t('common.increaseNamed', { label: t('goal.duration') })}
                />
              </Block>
            )}
          </View>
        ) : null}

        {step === 'targets' ? (
          macros && user.tdee != null ? (
            <View>
              <MacroStats macros={macros} wholeGrams />
              {/* Where the number comes from: maintenance, moved by what the pace costs. */}
              <Text className={`mt-4 ${LEAD_TEXT}`}>
                {kcalGap === 0
                  ? t('goal.atMaintenance', { kcal: num(macros.kcal) })
                  : t('goal.fromMaintenance', {
                      tdee: num(roundTo10(user.tdee)),
                      diff: num(Math.abs(kcalGap)),
                      direction: t(kcalGap < 0 ? 'goal.below' : 'goal.above'),
                    })}
              </Text>
              <Text className={`mt-2 ${HINT_TEXT}`}>
                {t(macros.basis === 'lean' ? 'goal.basisLean' : 'goal.basisBodyweight')}
              </Text>
              <Text className={`mt-2 ${HINT_TEXT}`}>{t('goal.carbsLever')}</Text>
              {macros.floored ? (
                <View className="mt-3">
                  <Notice tone="warn" text={t('goal.floored')} />
                </View>
              ) : macros.outsideBand ? (
                <View className="mt-3">
                  <Notice tone="warn" text={t('goal.outsideBand')} />
                </View>
              ) : null}
            </View>
          ) : (
            needsTdee
          )
        ) : null}

        {step === 'review' ? (
          <View>
            <PhaseSummary rows={summary} onJump={go} />
            <View className="mt-8">
              <Block title={t('goal.scheduleLabel')} hint={t('goal.scheduleHint')}>
                <Select
                  label={t('goal.checkinDay')}
                  items={weekdayItems}
                  value={weekday}
                  onChange={setWeekday}
                />
              </Block>
            </View>
            {log.goal ? (
              <Text className={`mt-3 ${HINT_TEXT}`}>
                {t('goal.replaces', { phase: t(`goal.phase.${log.goal.phase}`) })}
              </Text>
            ) : null}
          </View>
        ) : null}

        <StepGuides ids={guides} />
      </ScrollView>
    </Screen>
  );
};

export default BodyGoalEditor;
