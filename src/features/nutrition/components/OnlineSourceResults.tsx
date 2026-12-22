import type { ReactNode } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

import { ITEM_TITLE, LEAD_TEXT } from '@/components/ui/typography';
import { useT } from '@/i18n';
import { useTheme } from '@/theme/theme-context';

import type { SourceResult } from '../online/search-cache';
import type { OnlineFood } from '../online/types';
import { OnlineFoodRow } from './OnlineFoodRow';

type Props = {
  /** Who answers, by its own name: the lines while it is asked, empty or down. */
  name: string;
  title: string;
  result: SourceResult;
  /** The source's credit, drawn under its results once it has any. */
  credit: ReactNode;
  /** A result tapped (`usePickOnlineFood`). */
  onPick: (food: OnlineFood) => void;
  /** The result being saved (`source:ref`), if any: one pick at a time. */
  saving: string | null;
};

/**
 * One source's answer in the online food search (`OnlineFoodResults`), under its title: a
 * spinner while it is asked, its results with its credit, "Nothing found", or a quiet line when
 * it cannot be searched right now.
 */
export const OnlineSourceResults = ({ name, title, result, credit, onPick, saving }: Props) => {
  const t = useT();
  const { brand } = useTheme();
  return (
    <View className="mt-4">
      <Text className={ITEM_TITLE}>{title}</Text>
      {result.status === 'loading' ? (
        <View className="mt-2 min-h-11 flex-row items-center gap-3">
          <ActivityIndicator color={brand} size="small" />
          <Text className={LEAD_TEXT}>{t('foodOnline.searching', { source: name })}</Text>
        </View>
      ) : result.status === 'failed' ? (
        <Text className={`mt-2 ${LEAD_TEXT}`}>{t('foodOnline.unavailable', { source: name })}</Text>
      ) : result.foods.length === 0 ? (
        <Text className={`mt-2 ${LEAD_TEXT}`}>{t('foodOnline.none', { source: name })}</Text>
      ) : (
        <View className="mt-2">
          {result.foods.map((food, index) => {
            const key = `${food.source}:${food.ref}`;
            return (
              <OnlineFoodRow
                key={key}
                food={food}
                onPick={() => onPick(food)}
                saving={saving === key}
                disabled={saving != null}
                index={index}
                count={result.foods.length}
              />
            );
          })}
        </View>
      )}
      {result.status === 'done' && result.foods.length ? credit : null}
    </View>
  );
};
