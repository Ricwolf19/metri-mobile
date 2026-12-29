import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { TabScreen } from '@/components/TabScreen';
import {
  Button,
  Deferred,
  FadeInUp,
  SCREEN_GUTTER,
  SectionLabel,
  SectionSkeleton,
  SkeletonCard,
  SkeletonEntryRow,
} from '@/components/ui';
import { JumpAnchor } from '@/components/ui/SectionJump';
import { HINT_TEXT, ITEM_TITLE } from '@/components/ui/typography';
import { useAuth } from '@/features/auth/auth-context';
import { PhaseCard } from '@/features/body/components/PhaseCard';
import { StartPhaseCard } from '@/features/body/components/StartPhaseCard';
import { TargetsRefreshCard } from '@/features/body/components/TargetsRefreshCard';
import { WeightVsTargetCard } from '@/features/body/components/WeightVsTargetCard';
import { bodyweightNow, useBodyLog } from '@/features/body/useBodyLog';
import { addDays } from '@/features/body/weekly';
import { HowItWorksLink } from '@/features/docs/HowItWorksLink';
import { useBuiltInFoods } from '@/features/nutrition/built-in';
import { CopyEntriesSheet } from '@/features/nutrition/components/CopyDaysSheet';
import { DayMark } from '@/features/nutrition/components/DayMark';
import { DayTotalsCard } from '@/features/nutrition/components/DayTotalsCard';
import { EnergyCard } from '@/features/nutrition/components/EnergyCard';
import { FoodDataCard } from '@/features/nutrition/components/FoodDataCard';
import { FoodStreak } from '@/features/nutrition/components/FoodStreak';
import { MealBlock } from '@/features/nutrition/components/MealBlock';
import { NutritionReports } from '@/features/nutrition/components/NutritionReports';
import { StepArrows } from '@/features/nutrition/components/StepArrows';
import { WaterQuickAdd } from '@/features/nutrition/components/WaterQuickAdd';
import { copyBounds } from '@/features/nutrition/copy-days';
import { askedDay, foodDayState, isUnknownDay } from '@/features/nutrition/day-marks';
import { MEALS } from '@/features/nutrition/diary';
import { NUTRITION_JUMPS, NUTRITION_JUMPS_NO_PHASE } from '@/features/nutrition/jumps';
import { NUTRITION_MANUALS } from '@/features/nutrition/manuals';
import { DayShare } from '@/features/nutrition/share/DayShare';
import { tenseOf } from '@/features/nutrition/status';
import { useDayMarks, useDiary, usePhaseTargets } from '@/features/nutrition/useDiary';
import { ManualButton } from '@/features/manuals/ManualButton';
import { NearbyLinks } from '@/features/nearby/NearbyLinks';
import { useT } from '@/i18n';
import { useDateFormat } from '@/lib/useDateFormat';

/**
 * Nutrition, top to bottom (owner's call, 2026-12-02: the phase and its targets up, the
 * reports after the day). With no phase running, START YOUR PHASE leads, right under the
 * header: every target on the tab comes from one. TODAY is what gets used daily: the day's
 * totals against the phase, its water, its meals. PHASE & TARGETS hold what sets the targets:
 * the phase and the energy it starts from. The REPORTS read a week at a time, and YOUR FOOD DATA,
 * a tool kept out of the day's way, closes the tab as one row (owner's call, 2026-12-03). The
 * body log that judges all of it lives on the Progress tab.
 * A block added or moved here changes `nutrition/jumps.ts` with it.
 */
const Nutrition = () => {
  const t = useT();
  const router = useRouter();
  const { user } = useAuth();
  const { dateKeyForms } = useDateFormat();
  const userId = user?.id ?? '';
  const log = useBodyLog(userId, user?.sex ?? null);
  // Null follows today; set only once the user steps to another day.
  const [picked, setPicked] = useState<string | null>(null);
  // A link may ask for a day (Home's "to fill" card, the evening reminder): it lands as a step
  // would. Each tap carries its own `at`, so the same day asked twice lands twice.
  const params = useLocalSearchParams<{ date?: string; at?: string }>();
  const ask = `${params.date ?? ''}|${params.at ?? ''}`;
  const [seen, setSeen] = useState<string | null>(null);
  if (ask !== seen) {
    setSeen(ask);
    const day = askedDay(params.date, log.today);
    if (day) setPicked(day === log.today ? null : day);
  }
  const date = picked ?? log.today;
  const diary = useDiary(userId, date);
  const marks = useDayMarks(userId, date);
  // The day before, for an empty meal's "Same as yesterday".
  const before = useDiary(userId, addDays(date, -1));
  const targets = usePhaseTargets(userId);
  const { on: builtIn } = useBuiltInFoods();
  const [copyingDay, setCopyingDay] = useState(false);

  if (!user) return null;

  const goal = log.goal;
  const isToday = date === log.today;
  // An unknown day is never judged against the phase: its totals show, its targets do not.
  const foodState = foodDayState({
    date,
    today: log.today,
    entries: diary.entries.length,
    mark: marks.food,
  });
  const dayTargets = isUnknownDay(foodState) ? null : targets;
  // A copy may land up to a month ahead (`copy-days.ts`), so the stepper walks that far too: a
  // day ahead is planned, titled by its date like a day back. Today stays the reset.
  const lastDay = copyBounds(log.today).to;
  const thisWeekRow = log.calendar.find((r) => r.week === log.currentWeek) ?? null;
  const weightKg = bodyweightNow(log, user.weightKg);
  // The day's title on ONE line beside its stepper (2026-12-10): a long date shrinks, then steps
  // down to a shorter form of the same day, never wraps under the arrows or ends in "…".
  const [dayTitle, ...shorterTitles] = isToday ? [t('diary.today')] : dateKeyForms(date);
  const step = (days: number) => {
    const next = addDays(date, days);
    setPicked(next === log.today ? null : next > lastDay ? lastDay : next);
  };

  return (
    <TabScreen
      title={t('nutrition.title')}
      subtitle={t('nutrition.subtitle')}
      jump={goal ? NUTRITION_JUMPS : NUTRITION_JUMPS_NO_PHASE}
    >
      {/* No phase yet: the way into one leads, since every target below comes from it, and it
          is all the tab says about phases until one runs (owner's call, 2026-12-02). */}
      {goal ? null : (
        <FadeInUp>
          <StartPhaseCard weightKg={weightKg} />
          {/* A dietitian near you: a Maps search, nothing sent. */}
          <NearbyLinks places={['nutritionist']} bleed={SCREEN_GUTTER} className="mt-4" />
        </FadeInUp>
      )}

      <FadeInUp>
        {/* The section's title IS the day it shows: "Today", or the day stepped to. */}
        <SectionLabel
          className={goal ? 'mt-2' : undefined}
          label={dayTitle}
          fit={shorterTitles}
          anchor="today"
          info={<ManualButton manual={NUTRITION_MANUALS.today} />}
          right={
            <StepArrows
              onPrev={() => step(-1)}
              onNext={() => step(1)}
              nextDisabled={date >= lastDay}
              prevLabel={t('diary.prevDay')}
              nextLabel={t('diary.nextDay')}
              reset={isToday ? null : { label: t('diary.today'), onPress: () => setPicked(null) }}
            />
          }
        />
        {/* The calories FIRST, the water right under them (owner): food is what the day is read
            by. An unknown day passes no targets, so nothing on it is judged or coloured; a fast
            has nothing eaten, so it is not judged either. */}
        <View className="gap-3">
          {/* Each card carries its own day mark, beside what it marks (owner). */}
          <JumpAnchor anchor="dayTotals">
            <DayTotalsCard
              totals={diary.totals}
              targets={dayTargets}
              tense={tenseOf(date, log.today)}
              logged={diary.entries.length > 0}
              mark={
                <DayMark
                  kind="food"
                  className="mt-4 border-t border-ink-700 pt-3"
                  userId={user.id}
                  date={date}
                  today={log.today}
                  entries={diary.entries.length}
                />
              }
            />
          </JumpAnchor>
          <JumpAnchor anchor="water">
            <WaterQuickAdd
              userId={user.id}
              date={date}
              weightKg={weightKg}
              mark={
                <DayMark
                  kind="water"
                  className="mt-3"
                  userId={user.id}
                  date={date}
                  today={log.today}
                />
              }
            />
          </JumpAnchor>
        </View>
        <FoodStreak userId={user.id} today={log.today} />
      </FadeInUp>

      <FadeInUp delay={60}>
        <View className="mt-3 gap-3">
          <JumpAnchor anchor="meals" className="gap-3">
            {MEALS.map((meal) => (
              <MealBlock
                key={meal}
                meal={meal}
                entries={diary.meals[meal]}
                previous={before.meals[meal]}
                userId={user.id}
                date={date}
              />
            ))}
          </JumpAnchor>
          {/* metri's own content, listed only once the lifter asks for it (`built-in.ts`). */}
          {builtIn ? (
            <Button
              label={t('food.openIdeas')}
              variant="secondary"
              onPress={() => router.push('/food/ideas')}
            />
          ) : null}
          {diary.entries.length ? (
            <Button label={t('foodCopy.day')} variant="ghost" onPress={() => setCopyingDay(true)} />
          ) : (
            // An empty day: the guide to logging food, under the meals' own +.
            <HowItWorksLink docId="how-logging-food#opening-the-food-search" center />
          )}
          <DayShare
            userId={user.id}
            date={date}
            today={log.today}
            weightKg={weightKg}
            diary={diary}
            targets={dayTargets}
            marks={marks}
          />
        </View>
        <CopyEntriesSheet
          visible={copyingDay}
          onClose={() => setCopyingDay(false)}
          userId={user.id}
          entries={diary.entries}
          from={date}
          lead={t('foodCopy.leadDay')}
        />
      </FadeInUp>

      {/* Below the fold: mounted once the tab has painted, a frame apart. The phase's own
          section exists only while one runs; before that the start card above holds it. */}
      {goal ? (
        <Deferred
          id="nutrition.phase"
          order={0}
          fallback={
            <SectionSkeleton lead={1} rule>
              <SkeletonCard stats={3} lines={2} />
              <SkeletonCard stats={2} chart={120} />
            </SectionSkeleton>
          }
        >
          <SectionLabel
            label={t('nutrition.phaseSection')}
            hint={t('nutrition.phaseSectionHint')}
            anchor="phase"
            info={<ManualButton manual={NUTRITION_MANUALS.phase} />}
            // The day ends on its buttons on the bare page: a line parts the phase from it.
            rule
          />
          <View className="gap-3">
            <PhaseCard goal={goal} currentWeek={log.currentWeek} />
            {/* A re-run TDEE never rewrites a running phase silently: it is offered here. */}
            <TargetsRefreshCard goal={goal} weightKg={weightKg} />
            <JumpAnchor anchor="phaseWeek" className="mt-2">
              <Text className={ITEM_TITLE}>{t('goal.thisWeek')}</Text>
              <Text className={`mb-2 mt-0.5 ${HINT_TEXT}`}>{t('goal.thisWeekHint')}</Text>
              <WeightVsTargetCard row={thisWeekRow} />
            </JumpAnchor>
            <JumpAnchor anchor="energy">
              <EnergyCard />
            </JumpAnchor>
          </View>
          {/* A dietitian near you: a Maps search, nothing sent. */}
          <NearbyLinks places={['nutritionist']} bleed={SCREEN_GUTTER} className="mt-4" />
        </Deferred>
      ) : null}

      {/* The week read back, after the day (owner's call, 2026-12-02). */}
      <Deferred
        id="nutrition.reports"
        order={2}
        fallback={
          <SectionSkeleton lead={1} rule>
            <SkeletonCard chart={200} />
            <SkeletonCard chart={120} lines={1} />
          </SectionSkeleton>
        }
      >
        <NutritionReports userId={user.id} today={log.today} targets={targets} />
      </Deferred>

      {/* The diary in and out, LAST and one row (owner's call, 2026-12-03): its imports,
          exports and AI prompts open in a sheet, kept out of the day's way. */}
      <Deferred
        id="nutrition.foodData"
        order={3}
        fallback={
          <View className="mt-9">
            <SkeletonEntryRow />
          </View>
        }
      >
        <FoodDataCard userId={user.id} anchor="foodData" />
      </Deferred>
    </TabScreen>
  );
};

export default Nutrition;
