import { Text, View } from 'react-native';

import { Button, HoldButton } from '@/components/ui';
import { META_TEXT } from '@/components/ui/typography';
import { useT } from '@/i18n';
import { useNumberFormat } from '@/lib/useNumberFormat';

import { bytesText } from '../format';

/**
 * The timeline's docked bar while check-ins are being picked: how many and
 * what they take, all or none, and the delete — a hold, as every irreversible
 * action is — with Done to stop picking.
 */
export const SelectionBar = ({
  count,
  total,
  bytes,
  onAll,
  onNone,
  onDone,
  onDelete,
}: {
  count: number;
  total: number;
  bytes: number;
  onAll: () => void;
  onNone: () => void;
  onDone: () => void;
  onDelete: () => void;
}) => {
  const t = useT();
  const { style } = useNumberFormat();
  return (
    <View className="gap-2">
      <Text numberOfLines={1} className={`text-center ${META_TEXT}`}>
        {count
          ? t('photos.selectedCount', { n: count, size: bytesText(bytes, style) })
          : t('photos.selectHint')}
      </Text>
      <View className="flex-row gap-2">
        <View className="flex-1">
          <Button
            variant="secondary"
            label={t(count === total ? 'photos.selectNone' : 'photos.selectAll')}
            onPress={count === total ? onNone : onAll}
          />
        </View>
        <View className="flex-1">
          <Button variant="secondary" label={t('capture.done')} onPress={onDone} />
        </View>
      </View>
      <HoldButton
        variant="danger"
        label={t('photos.deleteSelected', { n: count })}
        disabled={count === 0}
        onComplete={onDelete}
      />
    </View>
  );
};
