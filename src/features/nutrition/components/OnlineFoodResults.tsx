import { Text, View } from 'react-native';

import { Button, SectionLabel } from '@/components/ui';
import { CARD_TITLE, LEAD_TEXT } from '@/components/ui/typography';
import { useOnlineFeature } from '@/features/online/features';
import { useI18n, useT } from '@/i18n';
import { useIsOffline } from '@/lib/useIsOffline';

import { useBuiltInFoods } from '../built-in';
import type { OnlineFood } from '../online/types';
import { MIN_ONLINE_QUERY, useOnlineFoodSearch } from '../online/useOnlineFoodSearch';
import { OffCredit } from './OffCredit';
import { OnlineSourceResults } from './OnlineSourceResults';
import { UsdaCredit } from './UsdaCredit';

type Props = {
  /** The list's settled query. */
  query: string;
  /** A result tapped (`usePickOnlineFood`). */
  onPick: (food: OnlineFood) => void;
  /** The result being saved (`source:ref`), if any. */
  saving: string | null;
  /** The feature's consent sheet. */
  onLearnMore: () => void;
  /**
   * The Search tab's Online filter: the results stand alone, so every state says what it is —
   * off (by choice too) says how to turn it on, a short query how long a word it needs, offline
   * why nothing shows — where under the offline list (All) off by choice says nothing.
   */
  alone?: boolean;
};

const LIBRARY = 'metrifitness.com';
/** Most of the library's foods one search shows: past them, another word finds it sooner. */
const LIBRARY_SHOWN = 20;

/**
 * The opt-in online food search, under the phone's own results (`src/features/nutrition/AGENTS.md`,
 * "Online food search"). Off and never decided: an invite to its consent sheet. Off by choice:
 * nothing, or how to turn it on where it stands `alone`. On: metrifitness.com's food library — its
 * foods, unless the built-in list above already shows the same ones, then its packaged products —
 * and USDA FoodData Central's search, each credited under its results. A failure is a quiet line,
 * and USDA's says nothing while the library has answered: there is already something to pick.
 */
export const OnlineFoodResults = ({ query, onPick, saving, onLearnMore, alone = false }: Props) => {
  const t = useT();
  const { locale } = useI18n();
  const { on, decided } = useOnlineFeature('foodSearch');
  const offline = useIsOffline();
  const { on: builtIn } = useBuiltInFoods();
  const { library, usda } = useOnlineFoodSearch({
    query,
    locale,
    active: on && !offline,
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

  const answered = library?.status === 'done' ? library.foods : [];
  const products = answered.filter((f) => f.source === 'off');
  const foods = builtIn ? [] : answered.filter((f) => f.source === 'usda');
  const found = foods.length + products.length > 0;
  // The library did answer, with foods the built-in list above already shows: nothing to add, which
  // is not "nothing found".
  const onlyAbove = answered.length > 0 && !found;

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
          {!library || onlyAbove ? null : found ? (
            <>
              {foods.length ? (
                <OnlineSourceResults
                  name={LIBRARY}
                  title={t('foodOnline.library')}
                  result={{ status: 'done', foods: foods.slice(0, LIBRARY_SHOWN) }}
                  credit={<UsdaCredit className="mt-2" />}
                  onPick={onPick}
                  saving={saving}
                />
              ) : null}
              {products.length ? (
                <OnlineSourceResults
                  name={LIBRARY}
                  title={t('foodOnline.packaged')}
                  result={{ status: 'done', foods: products }}
                  credit={<OffCredit className="mt-2" />}
                  onPick={onPick}
                  saving={saving}
                />
              ) : null}
            </>
          ) : (
            <OnlineSourceResults
              name={LIBRARY}
              title={t('foodOnline.library')}
              result={library.status === 'done' ? { status: 'done', foods: [] } : library}
              credit={null}
              onPick={onPick}
              saving={saving}
            />
          )}
          {usda && !(usda.status === 'failed' && found) ? (
            <OnlineSourceResults
              name="USDA FoodData Central"
              title={t('foodOnline.usda')}
              result={usda}
              credit={<UsdaCredit className="mt-2" />}
              onPick={onPick}
              saving={saving}
            />
          ) : null}
        </>
      )}
    </View>
  );
};
