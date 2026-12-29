import { downloadPageUrl } from '@/features/beta/links';
import type { Locale } from '@/i18n';
import { openExternal } from '@/lib/open-external';

import { applyOtaUpdate } from './ota';
import type { AppUpdate } from './useAppUpdate';

/**
 * The one primary action: restart into a staged OTA, or open the website's download page in
 * the app's language — never the APK's asset URL (docs/releases.md "The contract with metrifitness.com"): an OTA release
 * names an older tag's APK, and the page always serves the right one.
 */
export const startUpdate = ({ kind }: AppUpdate, locale: Locale): void => {
  if (kind === 'ota') void applyOtaUpdate();
  else openExternal(downloadPageUrl(locale));
};
