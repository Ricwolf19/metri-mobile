import { useMMKVBoolean } from 'react-native-mmkv';

import type { TranslationKey } from '@/i18n';
import { SettingKeys, storage } from '@/lib/storage';

/**
 * The OPT-IN online features (`src/features/AGENTS.md`, "Online features"; owner's call,
 * 2026-12-10). metri's core is offline; each of these reaches the internet only once the lifter
 * turns it on, and says beforehand exactly which services it reaches and what it sends. Its
 * switch is a device setting, in Settings and in its consent sheet.
 */
export type OnlineFeature = 'foodSearch';

type FeatureCopy = {
  title: TranslationKey;
  /** One line under the switch in Settings. */
  hint: TranslationKey;
  /** Why it is worth turning on: the consent sheet's first words. */
  lead: TranslationKey;
  /** The switch's name in the consent sheet. */
  switchLabel: TranslationKey;
  /** Each service it reaches, by its own name, and how. */
  reaches: readonly { name: string; line: TranslationKey }[];
  /** What leaves the phone, all of it. */
  sends: readonly TranslationKey[];
  /** What stays on the phone afterwards, when anything does. */
  keeps?: TranslationKey;
};

export const ONLINE_FEATURES: Record<OnlineFeature, { key: string } & FeatureCopy> = {
  foodSearch: {
    key: SettingKeys.onlineFoodSearch,
    title: 'online.foodSearch.title',
    hint: 'online.foodSearch.hint',
    lead: 'online.foodSearch.lead',
    switchLabel: 'online.foodSearch.switch',
    // PROVISIONAL: the owner has not reviewed this legal copy yet. This copy makes no claim
    // `legal/content.ts` does not (that page carries metrifitness.com's privacy text word for
    // word): Open Food Facts from the phone, and metrifitness.com on to USDA for every lifter,
    // with or without an account (owner's decision, 2026-12-21) — the words, and a picked
    // food's number.
    reaches: [
      { name: 'Open Food Facts', line: 'online.foodSearch.off' },
      { name: 'metrifitness.com', line: 'online.foodSearch.metri' },
      { name: 'USDA FoodData Central', line: 'online.foodSearch.usda' },
    ],
    sends: ['online.foodSearch.sendsWords', 'online.foodSearch.sendsUsda'],
    keeps: 'online.foodSearch.saves',
  },
};

/**
 * One online feature's switch, live wherever it is read (Settings and the food search can both
 * be mounted). `decided` is false until the lifter first chooses — the feature's invite shows
 * until then; `on` is false until they turn it on.
 */
export const useOnlineFeature = (feature: OnlineFeature) => {
  const [choice, setChoice] = useMMKVBoolean(ONLINE_FEATURES[feature].key, storage);
  return {
    on: choice === true,
    decided: choice !== undefined,
    set: (next: boolean) => setChoice(next),
  };
};
