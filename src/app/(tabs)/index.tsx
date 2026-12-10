import { useRouter } from 'expo-router';

import { ChevronRightIcon } from '@/components/icons';
import { TabScreen } from '@/components/TabScreen';
import { FadeInUp, SectionLabel } from '@/components/ui';
import { useLiveQuery } from '@/db/useLiveQuery';
import { AnnouncementModal } from '@/features/announcements/AnnouncementModal';
import { useAuth } from '@/features/auth/auth-context';
import { activeGoalQuery } from '@/features/body/body-goals.repo';
import { DiaryGapsCard } from '@/features/home/components/DiaryGapsCard';
import { DueBanner } from '@/features/home/components/DueBanner';
import { FoodTodayCard } from '@/features/home/components/FoodTodayCard';
import { HomeCarousel } from '@/features/home/components/HomeCarousel';
import { NextTrainingSection } from '@/features/home/components/NextTrainingSection';
import { PhotosSection } from '@/features/home/components/PhotosSection';
import { SectionAction } from '@/features/home/components/SectionAction';
import { useDiaryGaps } from '@/features/home/useDiaryGaps';
import { useHomeClock } from '@/features/home/useHomeClock';
import { useDayMarks, useDiary } from '@/features/nutrition/useDiary';
import { PremiumIntroModal } from '@/features/premium/PremiumIntroModal';
import { HomeUpdate } from '@/features/release/components/HomeUpdate';
import { useT } from '@/i18n';
import { dayNumber } from '@/lib/date';

/**
 * Home = today, in the order a day uses it: the training up next first — the
 * reason the app is opened (owner's call, 2026-12-03) — with the weigh-in and
 * the check-in under it while one is owed, the food diary's quick log and the
 * recent days whose food or water still wants filling in, the way back into
 * the history (the timeline, the progress photos), and a carousel of what is
 * worth a look. The calendar moved to the top of Metrics. An update
 * waiting to install sits above all of it, offered once as a popup when the
 * app opens (never during a workout); announcements and the Premium intro open
 * over it once. Every section is a way into its tab, never a copy of it, and an
 * in-progress session still auto-opens via the tabs layout's focus mode.
 */
const Home = () => {
  const { user } = useAuth();
  const router = useRouter();
  const t = useT();
  const userId = user?.id ?? '';
  const { today, hour } = useHomeClock();
  const diary = useDiary(userId, today);
  // Deps: the user resolves after mount; pinned to '' the target never arrived.
  const { data: goals } = useLiveQuery(activeGoalQuery(userId), [userId]);
  const goal = goals[0] ?? null;
  const marks = useDayMarks(userId, today);
  const gaps = useDiaryGaps(userId, today, hour);

  if (!user) return null;

  return (
    <TabScreen title={t('tab.home')}>
      <PremiumIntroModal />
      <AnnouncementModal />

      <HomeUpdate userId={user.id} />

      <FadeInUp>
        <NextTrainingSection userId={user.id} today={today} />
      </FadeInUp>

      {/* Only while a weigh-in or a check-in is owed; gone once it is logged. */}
      <FadeInUp delay={15}>
        <DueBanner userId={user.id} today={today} />
      </FadeInUp>

      <FadeInUp delay={30}>
        <SectionLabel
          label={t('home.food')}
          right={
            <SectionAction
              label={t('home.openDiary')}
              Icon={ChevronRightIcon}
              onPress={() => router.navigate('/nutrition')}
            />
          }
        />
        <FoodTodayCard
          meals={diary.meals}
          targetKcal={goal?.targetKcal ?? null}
          onAdd={(meal) => router.push({ pathname: '/food/add', params: { meal, date: today } })}
          onSetTarget={() => router.push('/body/goal')}
          mark={marks.food}
        />
      </FadeInUp>

      {/* Only while a recent day's food or water wants filling in; none, nothing drawn. */}
      <FadeInUp delay={45}>
        <DiaryGapsCard
          days={gaps}
          today={today}
          // A tab is switched to, never pushed; `at` lands the same day asked twice.
          onOpen={(date) =>
            router.navigate({ pathname: '/nutrition', params: { date, at: String(Date.now()) } })
          }
        />
      </FadeInUp>

      {/* An entry only, never a thumbnail: the photos sit behind the privacy lock. */}
      <FadeInUp delay={60}>
        <SectionLabel
          label={t('home.history')}
          right={
            <SectionAction
              label={t('home.timeline')}
              Icon={ChevronRightIcon}
              onPress={() => router.push('/timeline')}
            />
          }
        />
        <PhotosSection />
      </FadeInUp>

      {/* Draws its own heading, and none when it has nothing to show. */}
      <FadeInUp delay={90}>
        <HomeCarousel phase={goal?.phase ?? null} day={dayNumber(today)} />
      </FadeInUp>
    </TabScreen>
  );
};

export default Home;
