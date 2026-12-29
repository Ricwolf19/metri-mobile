import { isUnannounced } from './release-notice';

/**
 * The popup an update earns when the app opens (owner's call, 2026-12-02): an
 * OTA update expo-updates has downloaded, for every install, or a release that
 * needs a new APK, for accounts (only they run the release check). Each is
 * offered ONCE — per update id, per version — and the Home card stays as the
 * reminder after a "Later".
 */
export type UpdatePrompt = { kind: 'ota'; updateId: string } | { kind: 'apk'; version: string };

export type UpdatePromptInput = {
  /** Home is the screen in front and the app is in the foreground. */
  inFront: boolean;
  /** A workout is open: nothing interrupts a session. */
  sessionOpen: boolean;
  /** Something else is up — a dialog, a sheet, the announcement, the Premium intro. A new
   * one-time notice on Home joins it, through the rule that opens the notice. */
  modalOpen: boolean;
  /** The id of an update downloaded and waiting for a restart, else null. */
  pendingUpdateId: string | null;
  /** A newer release this install needs a new APK for, else null. */
  apkVersion: string | null;
  /** The update id the OTA popup was last shown for. */
  promptedUpdateId: string | null;
  /** The version the APK popup was last shown for. */
  promptedApkVersion: string | null;
};

/**
 * What to offer now, if anything. A downloaded update goes first: a restart
 * takes seconds, a new install takes a browser, and the APK popup still comes
 * at the next arrival. Blocked moments offer nothing and record nothing, so
 * the same update waits for the next foreground or Home focus.
 */
export const updatePrompt = ({
  inFront,
  sessionOpen,
  modalOpen,
  pendingUpdateId,
  apkVersion,
  promptedUpdateId,
  promptedApkVersion,
}: UpdatePromptInput): UpdatePrompt | null => {
  if (!inFront || sessionOpen || modalOpen) return null;
  if (pendingUpdateId && pendingUpdateId !== promptedUpdateId) {
    return { kind: 'ota', updateId: pendingUpdateId };
  }
  if (apkVersion && isUnannounced(apkVersion, promptedApkVersion)) {
    return { kind: 'apk', version: apkVersion };
  }
  return null;
};
