import '@/global.css';

// Per-weight subpath imports so Metro only bundles the 6 Geist files we use
// (the package barrel pulls in all 36 weights + italics).
import { useFonts } from '@expo-google-fonts/geist/useFonts';
import { Geist_400Regular } from '@expo-google-fonts/geist/400Regular';
import { Geist_500Medium } from '@expo-google-fonts/geist/500Medium';
import { Geist_600SemiBold } from '@expo-google-fonts/geist/600SemiBold';
import { Geist_700Bold } from '@expo-google-fonts/geist/700Bold';
import { GeistMono_400Regular } from '@expo-google-fonts/geist-mono/400Regular';
import { GeistMono_500Medium } from '@expo-google-fonts/geist-mono/500Medium';
import { Stack, ThemeProvider as NavThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useMigrations } from 'drizzle-orm/expo-sqlite/migrator';
import { useEffect, useState } from 'react';
import { AppState, LogBox, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { initialWindowMetrics, SafeAreaProvider } from 'react-native-safe-area-context';

import {
  AppLoader,
  BlockingOverlay,
  DialogProvider,
  KeyboardTapAway,
  ToastProvider,
} from '@/components/ui';
import { db } from '@/db/client';
import migrations from '@/db/migrations/migrations';
import { AuthProvider } from '@/features/auth/auth-context';
import { syncNotificationEvents, topUpNotificationEvents } from '@/features/notifications/policies';
import {
  initRestNotifications,
  openInitialRestNotification,
  reconcileSession,
  subscribeRestEvents,
} from '@/features/notifications/rest-notification';
import { initNotifications, subscribeNotificationTaps } from '@/features/notifications/service';
import { seedTraining } from '@/features/training/seed';
import { getWorkout } from '@/features/training/session.repo';
import { workoutScreenId } from '@/features/training/workout-route';
import { preloadSounds } from '@/lib/sounds';
import { I18nProvider, useI18n } from '@/i18n';
import { initTelemetry, wrapRoot } from '@/lib/telemetry';
import { ThemeProvider, useTheme } from '@/theme/theme-context';

// expo-router 57's useLinking fork resolves the initial-URL promise before the
// navigation container mounts (visible on scheme/widget launches), firing a
// dev-only "state update on a component that hasn't mounted yet" warning from
// inside the library. Fixed upstream in router 58 — drop this on the SDK 58
// upgrade. Dev-only: LogBox does not exist in release builds.
LogBox.ignoreLogs([/state update on a component that hasn't mounted yet/]);

// Before anything renders, so startup crashes are captured too.
initTelemetry();

// Hold the native splash, then hand off to the in-app animated AppLoader so the
// branded logo stays continuous from launch into the migration/seed phase.
void SplashScreen.preventAutoHideAsync();

/**
 * How long a push takes on iOS; Android's `fade_from_bottom` runs its own fixed
 * 350 ms (react-native-screens' resource, Android 7's activity open), so both
 * platforms move alike.
 */
const PUSH_MS = 350;

/** The navigation shell — themed once the providers are mounted. */
const ThemedStack = () => {
  const { navTheme, statusBarStyle } = useTheme();
  const { pending, t } = useI18n();
  return (
    <NavThemeProvider value={navTheme}>
      <StatusBar style={statusBarStyle} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: navTheme.colors.background },
          // A push rises 8 % and fades in OVER the screen it leaves, which stays
          // solid underneath (a back drops it the same way). `fade` cross-faded
          // the two pages in 150 ms on Android: halfway both stood at half
          // opacity, so the frame dimmed and each page ghosted through the
          // other, and a heavy first render ate frames of an animation nine
          // frames long, so it jumped. Here the incoming page fades up from
          // nothing as it rises, so the frames it mounts in are its faintest.
          animation: 'fade_from_bottom',
          animationDuration: PUSH_MS,
        }}
      >
        <Stack.Screen
          name="training/workout/[id]"
          dangerouslySingular={(_name, params) => workoutScreenId(params)}
        />
      </Stack>
      <BlockingOverlay visible={pending} label={t('common.applying')} />
    </NavThemeProvider>
  );
};

const RootLayout = () => {
  const { success, error } = useMigrations(db, migrations);
  const [seeded, setSeeded] = useState(false);
  const [fontsLoaded] = useFonts({
    Geist_400Regular,
    Geist_500Medium,
    Geist_600SemiBold,
    Geist_700Bold,
    GeistMono_400Regular,
    GeistMono_500Medium,
  });

  // Reveal our animated AppLoader as soon as JS mounts (native splash → AppLoader).
  useEffect(() => {
    void SplashScreen.hideAsync();
    // Channels/handler, then reconcile the notifications with current settings.
    const notificationsReady = initNotifications()
      .then(() => syncNotificationEvents())
      .catch(() => {});
    // The tips are booked a fortnight ahead: each day's first return rolls the run on.
    const appSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void notificationsReady.then(topUpNotificationEvents).catch(() => {});
    });
    void initRestNotifications()
      .then(() => openInitialRestNotification())
      .catch(() => {});
    const unsubscribeTaps = subscribeNotificationTaps();
    const unsubscribeRest = subscribeRestEvents();
    return () => {
      appSub.remove();
      unsubscribeTaps();
      unsubscribeRest();
    };
  }, []);

  // Seed the built-in training catalog (exercise library + suggested programs)
  // once migrations created the tables. This is shared app content, not user
  // data. Accounts now live on the metrifitness.com backend, so no admin is seeded.
  useEffect(() => {
    if (!success) return;
    preloadSounds();
    // Needs the tables: a session record is stale unless its log is still open.
    void reconcileSession((id) => getWorkout(id)?.status === 'in_progress');
    seedTraining()
      .catch((e) => console.warn('[seed] training failed:', e))
      .finally(() => setSeeded(true));
  }, [success]);

  if (error) {
    return (
      <View className="flex-1 items-center justify-center bg-ink-900 px-8">
        <Text className="text-center text-base text-red-400">
          Database failed to initialize:{'\n'}
          {error.message}
        </Text>
      </View>
    );
  }

  if (!success || !seeded || !fontsLoaded) {
    return <AppLoader />;
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <KeyboardProvider>
        {/* A tap outside a field dismisses the keyboard as it does its job. */}
        <KeyboardTapAway>
          {/* Synchronous first-frame insets: without initialMetrics every screen's
            first render used inset 0 and the header visibly jumped into place. */}
          <SafeAreaProvider initialMetrics={initialWindowMetrics}>
            <I18nProvider>
              <ThemeProvider>
                <AuthProvider>
                  <ToastProvider>
                    <DialogProvider>
                      <ThemedStack />
                    </DialogProvider>
                  </ToastProvider>
                </AuthProvider>
              </ThemeProvider>
            </I18nProvider>
          </SafeAreaProvider>
        </KeyboardTapAway>
      </KeyboardProvider>
    </GestureHandlerRootView>
  );
};

export default wrapRoot(RootLayout);
