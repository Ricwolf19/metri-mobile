import { Text, View } from 'react-native';

import { Button, SectionLabel, TextLink } from '@/components/ui';
import { CARD_TITLE, ITEM_TITLE, LEAD_TEXT } from '@/components/ui/typography';
import { useAuth } from '@/features/auth/auth-context';
import { useOnlineFeature } from '@/features/online/features';
import { useI18n, useT } from '@/i18n';
import { useIsOffline } from '@/lib/useIsOffline';

import type { OnlineFood } from '../online/types';
import { MIN_ONLINE_QUERY, useOnlineFoodSearch } from '../online/useOnlineFoodSearch';
import { FatSecretCredit } from './FatSecretCredit';
import { OffCredit } from './OffCredit';
import { OnlineSourceResults } from './OnlineSourceResults';

type Props = {
  /** The list's settled query. */
  query: string;
  /** A result tapped: saved to the lifter's own foods and opened (`FoodLogger`). */
  onPick: (food: OnlineFood) => void;
  /** The result being saved (`source:ref`), if any. */
  saving: string | null;
  /** The feature's consent sheet. */
  onLearnMore: () => void;
  /** A local lifter's way to the account FatSecret's search needs. */
  onCreateAccount: () => void;
};

/**
 * The opt-in online food search, under the offline results (owner's call, 2026-12-10;
 * `src/features/nutrition/AGENTS.md`, "Online food search"). Off and never decided: an invite to
 * its consent sheet. Off by choice: nothing. On: offline says so, else Open Food Facts' packaged
 * products and, for an account holder, FatSecret's foods, brands and restaurants through
 * metrifitness.com — a local lifter is told an account adds them. Each source answers on its own
 * and is credited under its results; a failure is a quiet line.
 */
export const OnlineFoodResults = ({
  query,
  onPick,
  saving,
  onLearnMore,
  onCreateAccount,
}: Props) => {
  const t = useT();
  const { locale } = useI18n();
  const { on, decided } = useOnlineFeature('foodSearch');
  const offline = useIsOffline();
  const { hasServerAccount } = useAuth();
  const { asked, off, fatsecret } = useOnlineFoodSearch({
    query,
    locale,
    active: on && !offline,
    withFatSecret: hasServerAccount,
  });

  if (!on) {
    if (decided) return null;
    return (
      <View className="mt-6 rounded-card border border-ink-700 bg-ink-850 p-4">
        <Text className={CARD_TITLE}>{t('foodOnline.inviteTitle')}</Text>
        <Text className={`mt-1 ${LEAD_TEXT}`}>{t('foodOnline.inviteHint')}</Text>
        <View className="mt-3">
          <Button label={t('foodOnline.inviteCta')} variant="secondary" onPress={onLearnMore} />
        </View>
      </View>
    );
  }
  if (query.trim().length < MIN_ONLINE_QUERY) return null;

  return (
    <View>
      <SectionLabel label={t('foodOnline.title')} />
      {offline ? (
        <Text className={`mt-2 ${LEAD_TEXT}`}>{t('foodOnline.offline')}</Text>
      ) : (
        <>
          {asked && off ? (
            <OnlineSourceResults
              source="off"
              title={t('foodOnline.packaged')}
              result={off}
              credit={<OffCredit className="mt-2" />}
              onPick={onPick}
              saving={saving}
            />
          ) : null}
          {hasServerAccount ? (
            asked && fatsecret ? (
              <OnlineSourceResults
                source="fatsecret"
                title={t('foodOnline.restaurants')}
                result={fatsecret}
                credit={<FatSecretCredit className="mt-2" />}
                onPick={onPick}
                saving={saving}
              />
            ) : null
          ) : (
            <View className="mt-4">
              <Text className={ITEM_TITLE}>{t('foodOnline.restaurants')}</Text>
              <Text className={`mt-2 ${LEAD_TEXT}`}>{t('foodOnline.account')}</Text>
              <TextLink
                label={t('profile.createAccountCta')}
                onPress={onCreateAccount}
                className="min-h-11 justify-center"
              />
            </View>
          )}
        </>
      )}
    </View>
  );
};
