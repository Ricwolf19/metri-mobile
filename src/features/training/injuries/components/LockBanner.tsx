import { Text, View } from 'react-native';

import { WarningIcon } from '@/components/icons';
import { Button } from '@/components/ui';
import { BODY_TEXT, ITEM_TITLE } from '@/components/ui/typography';
import { useT } from '@/i18n';

import { LOCK_HEX, lockNames, type ExerciseLock } from '../locks';

type Props = {
  lock: ExerciseLock;
  /** "Do it anyway" was held for this exercise today: the banner says so instead of asking. */
  overridden: boolean;
  /** The page's swap, offered here too while it can run. */
  onSwap?: () => void;
};

/**
 * The session page's word on a locked exercise (owner's call, 2026-12-10): the
 * warning glyph and the problem it loads, what to do about it, and the swap.
 * A soft lock: the sets stay open, and the first one asks once.
 */
export const LockBanner = ({ lock, overridden, onSwap }: Props) => {
  const t = useT();
  return (
    <View className="mb-3 rounded-card border border-red-500/40 bg-red-500/10 p-4">
      <View className="flex-row items-start gap-2">
        <View className="pt-0.5">
          <WarningIcon color={LOCK_HEX} size={18} />
        </View>
        <Text className={`min-w-0 flex-1 ${ITEM_TITLE}`}>
          {t('injury.bannerTitle', { problems: lockNames(lock, t) })}
        </Text>
      </View>
      <Text className={`mt-1 ${BODY_TEXT}`}>
        {overridden ? t('injury.bannerOverridden') : t('injury.bannerBody')}
      </Text>
      {onSwap ? (
        <View className="mt-3 flex-row">
          <Button label={t('injury.warnSwap')} size="sm" variant="secondary" onPress={onSwap} />
        </View>
      ) : null}
    </View>
  );
};
