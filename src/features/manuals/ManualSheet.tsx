import { useRouter } from 'expo-router';
import { Text, View } from 'react-native';

import { BookIcon, ChevronRightIcon } from '@/components/icons';
import { PICKER_STOPS, PressableScale, ScrollArea, Sheet } from '@/components/ui';
import {
  BODY_TEXT,
  CARD_TITLE,
  HINT_TEXT,
  ITEM_TITLE,
  SECTION_TITLE,
} from '@/components/ui/typography';
import { getDocById } from '@/features/docs';
import { docRoute, parseDocLink } from '@/features/docs/doc-link';
import { useI18n, useT } from '@/i18n';
import { useTheme } from '@/theme/theme-context';

import type { Manual, ManualLine } from './types';

type Props = {
  manual: Manual;
  visible: boolean;
  onClose: () => void;
};

/** One part of the manual under its heading: more room above it than under, so it heads what follows. */
const Part = ({ heading, children }: { heading: string; children: React.ReactNode }) => (
  <View className="mt-6">
    <Text accessibilityRole="header" className={CARD_TITLE}>
      {heading}
    </Text>
    <View className="mt-2">{children}</View>
  </View>
);

/** A reading bullet: a sentence, or a term as its title with its meaning under it. */
const Line = ({ line }: { line: ManualLine }) => {
  const t = useT();
  return (
    <View className="flex-row gap-2.5">
      <Text
        importantForAccessibility="no"
        accessibilityElementsHidden
        className="text-[15px] leading-[23px] text-accent"
      >
        {'\u2022'}
      </Text>
      {typeof line === 'string' ? (
        <Text className={`min-w-0 flex-1 ${BODY_TEXT}`}>{t(line)}</Text>
      ) : (
        <View accessible className="min-w-0 flex-1">
          <Text className={ITEM_TITLE}>{t(line.term)}</Text>
          <Text className={BODY_TEXT}>{t(line.text)}</Text>
        </View>
      )}
    </View>
  );
};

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
  const link = manual.docId;
  const guide = link ? getDocById(locale, parseDocLink(link).id) : null;

  // The sheet closes first: a Modal stays drawn over a pushed screen. The guide
  // opens at the section the manual names, in the reader's language.
  const openGuide = () => {
    if (!link) return;
    onClose();
    router.push(docRoute(locale, link));
  };

  return (
    <Sheet visible={visible} onClose={onClose} snapPoints={PICKER_STOPS} openFull>
      <ScrollArea inSheet>
        <View className="pb-6">
          <Text accessibilityRole="header" className={SECTION_TITLE}>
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
            <View accessibilityRole="list" className="gap-2.5">
              {manual.read.map((line) => (
                <Line key={typeof line === 'string' ? line : line.term} line={line} />
              ))}
            </View>
          </Part>
          <Part heading={t('manual.actHeading')}>
            <Text className={BODY_TEXT}>{t(manual.act)}</Text>
          </Part>
          {guide ? (
            <PressableScale onPress={openGuide} accessibilityRole="link">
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
