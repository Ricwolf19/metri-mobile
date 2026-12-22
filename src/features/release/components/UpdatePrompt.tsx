import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useEffectEvent, useState } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

import { anySheetOpen, BlockingOverlay, useDialog, useToast } from '@/components/ui';
import { useLiveQuery } from '@/db/useLiveQuery';
import { nextAnnouncement } from '@/features/announcements/AnnouncementModal';
import { useAuth } from '@/features/auth/auth-context';
import { downloadPageUrl } from '@/features/beta/links';
import { premiumIntroDue } from '@/features/premium/PremiumIntroModal';
import { activeWorkoutQuery } from '@/features/training/session.repo';
import { useI18n } from '@/i18n';
import { openExternal } from '@/lib/open-external';
import { settings } from '@/lib/storage';
import { useBlockingTask } from '@/lib/useBlockingTask';

import { applyOtaUpdate, usePendingUpdateId } from '../ota';
import {
  updatePrompt,
  type UpdatePrompt as Prompt,
  type UpdatePromptInput,
} from '../update-prompt';
import { UpdateDialog } from './UpdateDialog';

type Props = {
  userId: string;
  /** The version a new APK brings (an account's release check saw the runtime change), else null. */
  apkVersion: string | null;
};

// Anything but the background is the foreground: the state a launch reads may
// still be 'unknown' (iOS), and no change event follows to correct it.
const inForeground = (state: AppStateStatus | null): boolean => state !== 'background';

/**
 * Home in front of the lifter: its screen focused (no other tab, no nested
 * screen pushed over it) and the app in the foreground. Each return to either
 * is an arrival, and an arrival is when an update is offered.
 */
const useInFront = (): boolean => {
  const [focused, setFocused] = useState(false);
  const [active, setActive] = useState(() => inForeground(AppState.currentState));
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => setActive(inForeground(state)));
    return () => sub.remove();
  }, []);
  return focused && active;
};

/**
 * The one-time popup that offers an update when the app opens (owner), mounted on Home beside the
 * announcement and the Premium intro. A downloaded OTA update offers a restart to every install, a
 * release that needs a new APK the download page to accounts (only they run the release check). It
 * speaks only on a calm Home, and each update is offered once (`update-prompt.ts`): recorded when it
 * is ANSWERED, never as it shows, so an app closed under it offers it again. Leaving Home (a
 * notification's tap) hides it until Home is back. "Later" leaves the Home card as the reminder.
 */
export const UpdatePrompt = ({ userId, apkVersion }: Props) => {
  const { t, locale } = useI18n();
  const dialog = useDialog();
  const toast = useToast();
  const { user, hasServerAccount, isPremium } = useAuth();
  const blocking = useBlockingTask<'restart'>();
  const inFront = useInFront();
  const pendingUpdateId = usePendingUpdateId();
  // Deps: the user resolves after mount (`useLiveQuery`'s rule). An open log is
  // a session under way, stale or not: the tabs layout owns that moment.
  const { data: openSessions } = useLiveQuery(activeWorkoutQuery(userId), [userId]);
  const sessionOpen = openSessions.length > 0;
  const [prompt, setPrompt] = useState<Prompt | null>(null);

  const restart = async () => {
    if (!(await applyOtaUpdate())) toast.error(t('release.restartFailed'));
  };

  // What else is up is read as the moment comes, not re-rendered on: a dialog
  // or a sheet opened since is reason enough to wait for the next arrival.
  const offer = useEffectEvent(
    (
      moment: Pick<UpdatePromptInput, 'inFront' | 'sessionOpen' | 'pendingUpdateId' | 'apkVersion'>,
    ) => {
      if (prompt) return;
      const next = updatePrompt({
        ...moment,
        modalOpen:
          dialog.isOpen() ||
          anySheetOpen() ||
          nextAnnouncement() !== null ||
          premiumIntroDue({ signedIn: !!user, hasServerAccount, isPremium }),
        promptedUpdateId: settings.getUpdatePrompted(),
        promptedApkVersion: settings.getApkPrompted(),
      });
      if (next) setPrompt(next);
    },
  );

  // Once the commit has settled: a notice mounting in the same one is up by then.
  useEffect(() => {
    let current = true;
    queueMicrotask(() => {
      if (current) offer({ inFront, sessionOpen, pendingUpdateId, apkVersion });
    });
    return () => {
      current = false;
    };
  }, [inFront, sessionOpen, pendingUpdateId, apkVersion]);

  const answer = (accepted: boolean) => {
    if (!prompt) return;
    setPrompt(null);
    if (prompt.kind === 'ota') settings.setUpdatePrompted(prompt.updateId);
    else settings.setApkPrompted(prompt.version);
    if (!accepted) return;
    if (prompt.kind === 'ota') blocking.start('restart', restart);
    else openExternal(downloadPageUrl(locale));
  };

  return (
    <>
      {prompt ? (
        <UpdateDialog
          prompt={prompt}
          visible={inFront && !sessionOpen}
          onAccept={() => answer(true)}
          onLater={() => answer(false)}
        />
      ) : null}
      <BlockingOverlay
        visible={blocking.busy !== null}
        label={t('release.restarting')}
        onShow={blocking.onShow}
      />
    </>
  );
};
