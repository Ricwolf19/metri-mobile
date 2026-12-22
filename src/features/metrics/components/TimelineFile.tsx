import { useState } from 'react';
import { Text, View } from 'react-native';

import { Button, Card, ClampedText, SwitchRow } from '@/components/ui';
import { BODY_TEXT, HINT_TEXT } from '@/components/ui/typography';
import { bytesText } from '@/features/photos/format';
import { useSheetJob } from '@/features/plan/DataEntryRow';
import { usePhotosLocked } from '@/features/timeline/usePhotosLocked';
import { useT } from '@/i18n';
import { useNumberFormat } from '@/lib/useNumberFormat';

import type { MediaTotals } from '../useTimelineExport';

type FileProps = {
  totals: MediaTotals;
  onJson: () => void;
  onZip: (clips: boolean) => void;
};

/**
 * The sheet's card: what the file holds, the photos (OFF each time the sheet opens) and the
 * clips under them, what they take, and the one button, which says the file it makes.
 */
export const TimelineFile = ({ totals, onJson, onZip }: FileProps) => {
  const t = useT();
  const run = useSheetJob();
  const { style } = useNumberFormat();
  const locked = usePhotosLocked();
  const [photos, setPhotos] = useState(false);
  const [clips, setClips] = useState(false);
  const hasPhotos = totals.photos.n + totals.clips.n > 0;
  const withMedia = photos && hasPhotos;

  // Counts and sizes are the photos' too: while they are locked the sheet says only that.
  const photosBody = !hasPhotos
    ? t('metricsData.photosNone')
    : locked
      ? t('metricsData.photosLocked')
      : t('metricsData.photosSize', {
          n: totals.photos.n,
          size: bytesText(totals.photos.bytes, style),
        });

  return (
    <Card>
      <ClampedText lines={3} className={BODY_TEXT}>
        {t('metricsData.body')}
      </ClampedText>
      <View className="mt-4 gap-4">
        <SwitchRow
          title={t('metricsData.photos')}
          body={photosBody}
          value={withMedia}
          onValueChange={setPhotos}
          disabled={!hasPhotos}
        />
        {withMedia && totals.clips.n > 0 ? (
          <SwitchRow
            title={t('metricsData.clips')}
            body={
              locked
                ? t('metricsData.clipsLocked')
                : t('metricsData.clipsSize', {
                    n: totals.clips.n,
                    size: bytesText(totals.clips.bytes, style),
                  })
            }
            value={clips}
            onValueChange={setClips}
          />
        ) : null}
      </View>
      <View className="mt-4">
        <Button
          label={withMedia ? t('metricsData.exportZip') : t('metricsData.exportJson')}
          variant="secondary"
          onPress={() => (withMedia ? run(() => onZip(clips)) : run(onJson))}
        />
        {withMedia ? (
          <Text className={`mt-2 ${HINT_TEXT}`}>{t('metricsData.photosWarning')}</Text>
        ) : null}
      </View>
    </Card>
  );
};
