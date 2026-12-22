import { TextLink } from '@/components/ui';
import { openExternal } from '@/lib/open-external';

/** FatSecret's attribution snippet as its terms word it: never translated. */
const FATSECRET_LABEL = 'Powered by fatsecret Platform API';
const FATSECRET_URL = 'https://platform.fatsecret.com';

/**
 * FatSecret's attribution, which its Platform API terms require wherever its data shows (its
 * online search results and a food saved from them), in its own words and linking to its page.
 * A link out, never a request from the app. FatSecret is no longer searched (2026-12-21, USDA
 * through metrifitness.com instead); this stays for the foods saved from it before.
 */
export const FatSecretCredit = ({ className }: { className?: string }) => (
  <TextLink
    label={FATSECRET_LABEL}
    onPress={() => openExternal(FATSECRET_URL)}
    center
    className={`min-h-11 justify-center ${className ?? ''}`}
  />
);
