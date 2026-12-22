import { Text, View } from 'react-native';

import { Button, SectionLabel, TextLink } from '@/components/ui';
import { CARD_TITLE, ITEM_TITLE, LEAD_TEXT } from '@/components/ui/typography';
import { useAuth } from '@/features/auth/auth-context';
import { useOnlineFeature } from '@/features/online/features';
import { useI18n, useT } from '@/i18n';
import { useIsOffline } from '@/lib/useIsOffline';

import type { OnlineFood } from '../online/types';
import { MIN_ONLINE_QUERY, useOnlineFoodSearch } from '../online/useOnlineFoodSearch';
import { OffCredit } from './OffCredit';
import { OnlineSourceResults } from './OnlineSourceResults';
import { UsdaCredit } from './UsdaCredit';

type Props = {
  /** The list's settled query. */
  query: string;
  /** A result tapped: saved to the lifter's own foods and opened (`FoodLogger`). */
  onPick: (food: OnlineFood) => void;
  /** The result being saved (`source:ref`), if any. */
  saving: string | null;
  /** The feature's consent sheet. */
  onLearnMore: () => void;
  /** A local lifter's way to the account USDA's search (through metrifitness.com) needs. */
  onCreateAccount: () => void;
  /**
   * The Search tab's Online filter: the results stand alone, so every state says what it is —
   * off (by choice too) says how to turn it on, a short query how long a word it needs, offline
   * why nothing shows — where under the offline list (All) off by choice says nothing.
   */
  alone?: boolean;
};

/**
 * The opt-in online food search, under the offline results (owner's call, 2026-12-10;
 * `src/features/nutrition/AGENTS.md`, "Online food search"). Off and never decided: an invite to
 * its consent sheet. Off by choice: nothing. On: offline says so, else Open Food Facts' packaged
 * products and, for an account holder, USDA FoodData Central's generic and branded foods through
 * metrifitness.com — a local lifter is told an account adds them: local lifters never reach
 * metri's server (root AGENTS.md), even though the proxy's routes are public now (2026-12-21; the
 * owner's call on that is pending, `src/features/nutrition/AGENTS.md`). Each source answers on
 * its own and is credited under its results; a failure is a quiet line.
 */
export const OnlineFoodResults = ({
  query,
  onPick,
  saving,
  onLearnMore,
  onCreateAccount,
  alone = false,
}: Props) => {
  const t = useT();
  const { locale } = useI18n();
  const { on, decided } = useOnlineFeature('foodSearch');
  const offline = useIsOffline();
  const { hasServerAccount } = useAuth();
  const { asked, off, usda } = useOnlineFoodSearch({
    query,
    locale,
    active: on && !offline,
    withUsda: hasServerAccount,
  });

  if (!on) {
    // Off by choice: nothing under the offline list, but the Online filter says how to turn it on.
    if (decided && !alone) return null;
    return (
      <View
        className={`${alone ? 'mt-1' : 'mt-6'} rounded-card border border-ink-700 bg-ink-850 p-4`}
      >
        <Text className={CARD_TITLE}>
          {t(decided ? 'foodOnline.offTitle' : 'foodOnline.inviteTitle')}
        </Text>
        <Text className={`mt-1 ${LEAD_TEXT}`}>
          {t(decided ? 'foodOnline.offHint' : 'foodOnline.inviteHint')}
        </Text>
        <View className="mt-3">
          <Button
            label={t(decided ? 'foodOnline.turnOn' : 'foodOnline.inviteCta')}
            variant="secondary"
            onPress={onLearnMore}
          />
        </View>
      </View>
    );
  }
  if (query.trim().length < MIN_ONLINE_QUERY) {
    return alone ? (
      <Text className={`mt-1 ${LEAD_TEXT}`}>
        {t('foodOnline.shortQuery', { n: MIN_ONLINE_QUERY })}
      </Text>
    ) : null;
  }

  return (
    <View>
      {/* Alone, the filter chip already says Online: no heading over the first source. */}
      {alone ? null : <SectionLabel label={t('foodOnline.title')} />}
      {offline ? (
        <Text className={`${alone ? 'mt-1' : 'mt-2'} ${LEAD_TEXT}`}>
          {t(alone ? 'foodOnline.offlineAlone' : 'foodOnline.offline')}
        </Text>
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
            asked && usda ? (
              <OnlineSourceResults
                source="usda"
                title={t('foodOnline.usda')}
                result={usda}
                credit={<UsdaCredit className="mt-2" />}
                onPick={onPick}
                saving={saving}
              />
            ) : null
          ) : (
            <View className="mt-4">
              <Text className={ITEM_TITLE}>{t('foodOnline.usda')}</Text>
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
