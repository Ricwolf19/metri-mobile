import { Text, View } from 'react-native';

import { Button, ScrollArea, SectionLabel, Sheet, TextLink } from '@/components/ui';
import { BODY_TEXT } from '@/components/ui/typography';
import { DocMarkdown } from '@/features/docs/DocMarkdown';
import { useI18n, useT } from '@/i18n';
import { useDateFormat } from '@/lib/useDateFormat';
import { useNumberFormat } from '@/lib/useNumberFormat';
import { openExternal } from '@/lib/open-external';

import { startUpdate } from '../start-update';
import type { AppUpdate } from '../useAppUpdate';

type Props = {
  update: AppUpdate;
  visible: boolean;
  onClose: () => void;
};

const BYTES_PER_MB = 1_000_000;

/**
 * The release in full: version, date, download size and the changelog. The
 * action sits ABOVE the notes so a long changelog never pushes it off-screen.
 */
export const UpdateSheet = ({ update, visible, onClose }: Props) => {
  const t = useT();
  const { locale } = useI18n();
  const { date } = useDateFormat();
  const { num } = useNumberFormat();
  const { release, kind } = update;

  const published = new Date(release.publishedAt);
  const meta = [date(published)];
  // The APK size is what the browser downloads; an OTA bundle is far smaller.
  if (kind === 'apk' && release.sizeBytes > 0) {
    meta.push(t('release.size', { size: num(release.sizeBytes / BYTES_PER_MB, { decimals: 1 }) }));
  }

  return (
    <Sheet visible={visible} onClose={onClose}>
      <ScrollArea inSheet>
        <Text
          numberOfLines={2}
          accessibilityRole="header"
          className="text-lg font-sans-bold text-ink-50"
        >
          {t('release.sheetTitle', { version: release.version })}
        </Text>
        <Text className="mt-0.5 text-sm text-ink-400">{meta.join(' · ')}</Text>
        <Text className={`mt-3 ${BODY_TEXT}`}>
          {kind === 'ota' ? t('release.otaHint') : t('release.apkHint')}
        </Text>

        <View className="mt-4">
          <Button
            variant="brand"
            fullWidth
            label={kind === 'ota' ? t('release.restart') : t('release.download')}
            onPress={() => startUpdate(update, locale)}
          />
        </View>

        <SectionLabel label={t('release.whatsNew')} />
        {release.notes.trim() ? (
          <DocMarkdown>{release.notes}</DocMarkdown>
        ) : (
          <Text className="text-sm text-ink-300">{t('release.noNotes')}</Text>
        )}

        <TextLink
          label={t('release.releasePage')}
          className="mb-2 mt-4"
          onPress={() => openExternal(release.releaseUrl)}
        />
      </ScrollArea>
    </Sheet>
  );
};
