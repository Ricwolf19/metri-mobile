import { Text, View } from 'react-native';

import { WarningIcon } from '@/components/icons';
import { useT } from '@/i18n';

import { LOCK_HEX, lockNames, type ExerciseLock } from '../locks';

/**
 * An exercise's lock in a list — the warning glyph and the words, never the
 * colour alone (owner's call, 2026-12-10): "Locked · Lower back". One line;
 * the words are read with the row they sit in.
 */
export const LockTag = ({ lock, className }: { lock: ExerciseLock; className?: string }) => {
  const t = useT();
  const words = t('injury.locked', { problems: lockNames(lock, t) });
  return (
    <View className={['flex-row items-center gap-1.5', className ?? ''].join(' ')}>
      <WarningIcon color={LOCK_HEX} size={13} />
      <Text numberOfLines={1} className="min-w-0 shrink text-xs font-sans-semibold text-red-400">
        {words}
      </Text>
    </View>
  );
};
