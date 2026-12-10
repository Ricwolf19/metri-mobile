import { useRouter } from 'expo-router';
import { Text, View } from 'react-native';

import { BookIcon, ChevronRightIcon } from '@/components/icons';
import { PICKER_STOPS, PressableScale, ScrollArea, Sheet } from '@/components/ui';
import { BODY_TEXT, HINT_TEXT, ITEM_TITLE } from '@/components/ui/typography';
import { getDocById } from '@/features/docs';
import { useI18n, useT } from '@/i18n';
import { useTheme } from '@/theme/theme-context';

import type { Manual } from './types';

type Props = {
  manual: Manual;
  visible: boolean;
  onClose: () => void;
};

/** One part of the manual under its heading. */
const Part = ({ heading, children }: { heading: string; children: React.ReactNode }) => (
  <View className="mt-5">
    <Text accessibilityRole="header" className={ITEM_TITLE}>
      {heading}
    </Text>
    <View className="mt-1.5">{children}</View>
  </View>
);

/**
 * A section's manual, a screen of its own once it runs past half (`openFull`, owner's call,
 * 2026-12-10: reading belongs on the full screen) and half from its chevron: metrifitness.com's
 * explainer dialog (what it shows, how it is worked out, how to read it) cut
 * for a phone, then what to do with it and the guide that goes deeper. Body
 * copy follows the OS font size; the reading is short bullets.
 */
export const ManualSheet = ({ manual, visible, onClose }: Props) => {
  const t = useT();
  const { locale } = useI18n();
  const router = useRouter();
  const { muted } = useTheme();
  const guide = manual.docId ? getDocById(locale, manual.docId) : null;

  // The sheet closes first: a Modal stays drawn over a pushed screen.
  const openGuide = (id: string) => {
    onClose();
    router.push({ pathname: '/docs/[id]', params: { id } });
  };

  return (
    <Sheet visible={visible} onClose={onClose} snapPoints={PICKER_STOPS} openFull>
      <ScrollArea inSheet>
        <View className="pb-6">
          <Text accessibilityRole="header" className="text-xl font-sans-bold text-ink-50">
            {t(manual.title)}
          </Text>
          <Part heading={t('manual.whatHeading')}>
            <Text className={BODY_TEXT}>{t(manual.what)}</Text>
          </Part>
          {manual.how ? (
            <Part heading={t('manual.howHeading')}>
              <Text className={BODY_TEXT}>{t(manual.how)}</Text>
            </Part>
          ) : null}
          <Part heading={t('manual.readHeading')}>
            <View className="gap-2">
              {manual.read.map((key) => (
                <View key={key} className="flex-row gap-2.5">
                  <Text importantForAccessibility="no" className="text-sm leading-6 text-ink-500">
                    •
                  </Text>
                  <Text className={`flex-1 ${BODY_TEXT}`}>{t(key)}</Text>
                </View>
              ))}
            </View>
          </Part>
          <Part heading={t('manual.actHeading')}>
            <Text className={BODY_TEXT}>{t(manual.act)}</Text>
          </Part>
          {guide ? (
            <PressableScale onPress={() => openGuide(guide.id)} accessibilityRole="link">
              <View className="mt-6 min-h-11 flex-row items-center rounded-field border border-ink-700 bg-ink-850 py-3 pl-4 pr-3">
                <BookIcon color={muted} size={18} />
                <View className="ml-3 flex-1">
                  <Text className="text-sm font-sans-semibold text-accent">
                    {t('manual.guide')}
                  </Text>
                  <Text className={`mt-0.5 ${HINT_TEXT}`}>{guide.title}</Text>
                </View>
                <ChevronRightIcon color={muted} size={18} />
              </View>
            </PressableScale>
          ) : null}
        </View>
      </ScrollArea>
    </Sheet>
  );
};
