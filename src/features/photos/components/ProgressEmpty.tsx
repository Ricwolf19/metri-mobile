import { Text, View } from 'react-native';

import { CameraIcon, GalleryIcon } from '@/components/icons';
import { Button } from '@/components/ui';
import { LEAD_TEXT } from '@/components/ui/typography';
import { HowItWorksLink } from '@/features/docs/HowItWorksLink';
import { useT } from '@/i18n';
import { useTheme } from '@/theme/theme-context';

/**
 * The timeline before the first check-in: what a check-in is, and the two ways
 * in — the camera, or the photos and clips already in the gallery. It is the
 * whole page then, so the page is its container: no card (owner's call, 2026-12-03).
 */
export const ProgressEmpty = ({
  onStart,
  onImport,
}: {
  onStart: () => void;
  onImport: () => void;
}) => {
  const t = useT();
  const { muted, brand } = useTheme();
  return (
    <View className="mt-2 items-center py-8">
      <CameraIcon color={muted} size={32} />
      <Text className="mt-3 text-center text-base font-sans-semibold text-ink-50">
        {t('photos.empty')}
      </Text>
      <Text className={`mt-2 text-center ${LEAD_TEXT}`}>{t('photos.emptyBody')}</Text>
      <View className="mt-5 w-full gap-2">
        <Button variant="brand" label={t('photos.startCheckin')} onPress={onStart} />
        <Button
          variant="secondary"
          label={t('photos.importFirst')}
          leftIcon={<GalleryIcon color={brand} size={18} />}
          onPress={onImport}
        />
      </View>
      <Text className={`mt-3 text-center ${LEAD_TEXT}`}>{t('photos.importFirstHint')}</Text>
      <HowItWorksLink docId="how-body-photos#taking-progress-photos" center className="mt-2" />
    </View>
  );
};
