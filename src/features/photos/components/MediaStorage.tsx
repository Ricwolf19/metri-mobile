import { Platform, Text, View } from 'react-native';

import { DownloadIcon } from '@/components/icons';
import { Button, SectionLabel, Stat, StatRow } from '@/components/ui';
import { HINT_TEXT } from '@/components/ui/typography';
import { useT } from '@/i18n';
import { useNumberFormat } from '@/lib/useNumberFormat';
import { useTheme } from '@/theme/theme-context';

import type { CheckinEntry } from '../checkins';
import { bytesParts, totalBytes } from '../format';

/**
 * The timeline's last block: how many photos and clips there are and what they
 * take on this phone, the export of all of them to the lifter's own storage (a
 * folder they pick on Android, a zip to save in Files on iOS) and the way into
 * picking check-ins to delete many at once.
 */
export const MediaStorage = ({
  entries,
  onExport,
  onSelect,
}: {
  entries: readonly CheckinEntry[];
  onExport: () => void;
  onSelect: () => void;
}) => {
  const t = useT();
  const { num, style } = useNumberFormat();
  const { brand } = useTheme();
  const photos = entries.reduce((n, e) => n + e.photos.length, 0);
  const clips = entries.reduce((n, e) => n + e.videos.length, 0);
  // The number and its unit apart, as a stat draws them.
  const size = bytesParts(totalBytes(entries.flatMap((e) => [...e.photos, ...e.videos])), style);
  return (
    <View className="mt-6">
      <SectionLabel label={t('photos.storage')} hint={t('photos.storageHint')} />
      <StatRow>
        <Stat label={t('photos.statPhotos')} value={num(photos)} />
        <Stat label={t('photos.clips')} value={num(clips)} />
        <Stat label={t('photos.statOnPhone')} value={size.value} unit={size.unit} />
      </StatRow>
      <View className="mt-4 gap-2">
        <Button
          variant="brandSoft"
          label={t('photos.exportAll')}
          leftIcon={<DownloadIcon color={brand} size={18} />}
          onPress={onExport}
        />
        <Button variant="secondary" label={t('photos.selectCheckins')} onPress={onSelect} />
      </View>
      <Text className={`mt-3 ${HINT_TEXT}`}>
        {t(Platform.OS === 'android' ? 'photos.exportHintFolder' : 'photos.exportHintZip')}
      </Text>
    </View>
  );
};
