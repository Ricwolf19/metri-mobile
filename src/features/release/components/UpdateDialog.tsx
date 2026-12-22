import { Modal, ScrollView, Text, View } from 'react-native';

import { CheckIcon, DownloadIcon, SparksIcon } from '@/components/icons';
import { Button, Scrim } from '@/components/ui';
import { BODY_TEXT } from '@/components/ui/typography';
import { useT, type TranslationKey } from '@/i18n';
import { useTheme } from '@/theme/theme-context';

import type { UpdatePrompt } from '../update-prompt';

const FACTS: Record<UpdatePrompt['kind'], readonly TranslationKey[]> = {
  ota: ['release.factSeconds', 'release.factData'],
  apk: ['release.factOver', 'release.factData'],
};

type Props = {
  prompt: UpdatePrompt;
  visible: boolean;
  onAccept: () => void;
  onLater: () => void;
};

/**
 * An update, offered. Unlike the app's dialog it closes ONLY on its two buttons (owner): a lifter
 * browsing the app tapped beside it and the update was gone unread. So the scrim takes no press
 * and back does nothing, and "Later" is always one tap away.
 */
export const UpdateDialog = ({ prompt, visible, onAccept, onLater }: Props) => {
  const t = useT();
  const { brand, brandContrast } = useTheme();
  const ota = prompt.kind === 'ota';
  const Icon = ota ? SparksIcon : DownloadIcon;
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={() => {}}>
      <Scrim depth="medium">
        {/* Scrolls once a large font outgrows the screen: the buttons are the only way out. */}
        <ScrollView
          contentContainerClassName="grow justify-center px-6 py-10"
          overScrollMode="never"
          showsVerticalScrollIndicator={false}
        >
          <View
            accessibilityViewIsModal
            className="overflow-hidden rounded-card border border-brand/30 bg-ink-850"
          >
            <View className="items-center bg-brand/10 pb-6 pt-7">
              <View className="h-16 w-16 items-center justify-center rounded-full bg-brand">
                <Icon color={brandContrast} size={30} />
              </View>
            </View>
            <View className="px-5 pb-5 pt-5">
              <Text
                accessibilityRole="header"
                className="text-center text-2xl font-sans-bold text-ink-50"
              >
                {prompt.kind === 'ota'
                  ? t('release.readyTitle')
                  : t('release.promptApkTitle', { version: prompt.version })}
              </Text>
              <Text className={`mt-2 text-center ${BODY_TEXT}`}>
                {t(ota ? 'release.promptOtaBody' : 'release.promptApkBody')}
              </Text>
              <View className="mt-5 gap-3 rounded-field bg-ink-800 p-4">
                {FACTS[prompt.kind].map((key) => (
                  <View key={key} className="flex-row">
                    <View className="mr-3 pt-0.5">
                      <CheckIcon color={brand} size={18} />
                    </View>
                    <Text className={`min-w-0 flex-1 ${BODY_TEXT}`}>{t(key)}</Text>
                  </View>
                ))}
              </View>
              <View className="mt-6 gap-2">
                <Button
                  label={t(ota ? 'release.restartNow' : 'release.promptDownload')}
                  variant="brand"
                  size="xl"
                  onPress={onAccept}
                />
                <Button label={t('release.later')} variant="ghost" onPress={onLater} />
              </View>
            </View>
          </View>
        </ScrollView>
      </Scrim>
    </Modal>
  );
};
