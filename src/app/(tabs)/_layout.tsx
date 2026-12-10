import { Redirect, Tabs, useRouter } from 'expo-router';
import { useLiveQuery } from '@/db/useLiveQuery';
import { useEffect, useRef } from 'react';

import { AppleIcon, DumbbellIcon, HomeIcon, MetriIcon } from '@/components/icons';
import { TabBar } from '@/components/TabBar';
import { tabIcon } from '@/components/TabBarIcon';
import { useDialog } from '@/components/ui';
import { useAuth } from '@/features/auth/auth-context';
import { useCalendarSync } from '@/features/calendar/useCalendarSync';
import { useInboxRefresh } from '@/features/inbox/useInboxRefresh';
import { useDiaryReminder } from '@/features/notifications/useDiaryReminder';
import { useQuickActions } from '@/features/quick-actions/useQuickActions';
import { closeSession } from '@/features/training/close-session';
import { isReopened } from '@/features/training/session-end';
import { activeWorkoutQuery } from '@/features/training/session.repo';
import { useAutoAdherence } from '@/features/training/useAutoAdherence';
import { useRetiredBadgeNotes } from '@/features/training/useRetiredBadgeNotes';
import { SpotlightProvider } from '@/features/spotlight/SpotlightProvider';
import { useAutoSync } from '@/features/sync/useAutoSync';
import { useWidgetSync } from '@/features/widget/useWidgetSync';
import { useT } from '@/i18n';

const TabsLayout = () => {
  const { isReady, isAuthenticated, user } = useAuth();
  const t = useT();

  const router = useRouter();
  const dialog = useDialog();

  // Premium: sync training data on foreground (no-op for free users).
  useAutoSync();
  // Fill the calendar from the schedule (passed planned days with nothing
  // logged are missed) before the widget reads it.
  useAutoAdherence(user?.id);
  // Keep the Android home-screen widget fed with fresh local data.
  useWidgetSync();
  // The app icon's long-press shortcuts, only for a lifter who has finished onboarding.
  useQuickActions(isReady && isAuthenticated && !!user?.onboardedAt);
  // The opt-in phone-calendar mirror of the plan's training days.
  useCalendarSync(user?.id);
  // Exercise-level badges are retired: what was typed there joins the exercise's note, once.
  useRetiredBadgeNotes(user?.id);
  // The inbox's notes, worked out from the lifter's own data at most once a day.
  useInboxRefresh(user?.id);
  // The evening food-and-water reminder, booked again on every write to the diary.
  useDiaryReminder(user?.id);

  // Focus mode: an in-progress session owns the app. Fresh (today, <8h) →
  // jump straight into it on launch; stale → ask whether to save or discard.
  const { data: actives } = useLiveQuery(activeWorkoutQuery(user?.id ?? ''), [user?.id]);
  const activeWorkout = actives[0] ?? null;
  const focusHandled = useRef(false);
  useEffect(() => {
    if (!activeWorkout || focusHandled.current) return;
    focusHandled.current = true;
    const ageHours = (Date.now() - activeWorkout.startedAt.getTime()) / 3_600_000;
    if (ageHours > 8) {
      const finish = {
        label: t('training.staleFinish'),
        onPress: () => void closeSession('finish', activeWorkout.id, activeWorkout.userId),
      };
      // Saved, it ends at its last set (`sessionEndAt`), not now. A session
      // reopened from its summary was complete once: it is saved again, never
      // discarded with its sets.
      dialog.show(
        isReopened(activeWorkout)
          ? {
              title: t('training.staleTitle'),
              message: t('training.staleReopenedBody'),
              actions: [{ ...finish, style: 'confirm' }],
            }
          : {
              title: t('training.staleTitle'),
              message: t('training.staleBody'),
              actions: [
                finish,
                {
                  label: t('training.cancelWorkout'),
                  style: 'destructive',
                  onPress: () =>
                    void closeSession('abandon', activeWorkout.id, activeWorkout.userId),
                },
              ],
            },
      );
      return;
    }
    router.push({ pathname: '/training/workout/[id]', params: { id: activeWorkout.id } });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeWorkout?.id]);

  if (isReady && !isAuthenticated) {
    return <Redirect href="/(auth)/sign-in" />;
  }

  // First-launch onboarding gate — bounce until the user has set things up.
  if (isReady && isAuthenticated && user && !user.onboardedAt) {
    return <Redirect href="/onboarding" />;
  }

  return (
    <SpotlightProvider>
      {/* Four tabs for the daily work (owner's call, 2026-12-01: five icons with
          five names read as clutter). The knowledge base left the bar for a
          nested screen, `/explore`, one tap from the book in every tab's header. */}
      <Tabs
        // Docked, in the layout under the screens (`TabBar`): never hides.
        tabBar={(props) => <TabBar {...props} />}
        screenOptions={{
          headerShown: false,
          animation: 'shift',
          // Lazy mounting made the user watch each section's first render — the
          // entrance animation plus live queries landing a frame late read as a
          // layout jump. Queries are local SQLite, so mounting all four up
          // front is cheap and every tab opens already settled.
          lazy: false,
          // Inactive tabs stop re-rendering (react-native-screens suspends
          // them) so a tab switch commits one tree, not four. Tried with the
          // global `enableFreeze(true)` on 2026-10-17 and reverted: a cold
          // launch painted nothing after the splash — the cause was every
          // section sitting in an effect-started fade (`FadeInUp`), which is
          // native now. Per-screen only; no `enableFreeze` at the root.
          freezeOnBlur: true,
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: t('tab.home'),
            tabBarIcon: tabIcon(HomeIcon),
          }}
        />
        <Tabs.Screen
          name="training"
          options={{
            title: t('tab.train'),
            tabBarIcon: tabIcon(DumbbellIcon),
          }}
        />
        <Tabs.Screen
          name="metrics"
          options={{
            title: t('tab.metrics'),
            tabBarIcon: tabIcon(MetriIcon),
          }}
        />
        <Tabs.Screen
          name="nutrition"
          options={{
            title: t('tab.nutrition'),
            tabBarIcon: tabIcon(AppleIcon),
          }}
        />
      </Tabs>
    </SpotlightProvider>
  );
};

export default TabsLayout;
