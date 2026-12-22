import type { ComponentType } from 'react';
import { Pressable, Text, View } from 'react-native';

import { BookIcon, ExternalLinkIcon, MapIcon, type IconProps } from '@/components/icons';
import { Card } from '@/components/ui';
import { CARD_TITLE, LEAD_TEXT, META_TEXT } from '@/components/ui/typography';
import { quizUrl, roadmapUrl } from '@/features/beta/links';
import { useI18n, useT } from '@/i18n';
import { openExternal } from '@/lib/open-external';
import { useTheme } from '@/theme/theme-context';

/** One way out to the website: a glyph, what it is, and the link-out mark. */
const WebLink = ({
  icon: Icon,
  title,
  body,
  onPress,
}: {
  icon: ComponentType<IconProps>;
  title: string;
  body: string;
  onPress: () => void;
}) => {
  const t = useT();
  const { brand, brandContrast } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="link"
      accessibilityHint={t('quiz.cardWeb')}
      className="min-h-11 flex-row items-center py-3 active:opacity-70"
    >
      <View className="mr-4 h-11 w-11 items-center justify-center rounded-field bg-brand">
        <Icon color={brandContrast} size={20} />
      </View>
      <View className="flex-1 pr-2">
        <Text className={CARD_TITLE}>{title}</Text>
        <Text className={`mt-0.5 ${LEAD_TEXT}`}>{body}</Text>
      </View>
      <ExternalLinkIcon color={brand} size={18} />
    </Pressable>
  );
};

/**
 * The knowledge base's ways out to what lives on metrifitness.com: the knowledge
 * check (the in-app quiz was removed on 2026-10-20 — one place to keep the
 * questions current) and, since 2026-12-01, the roadmap (owner's call: the
 * plan a lifter starts from sits one tap from the guides it links). Both open
 * in the browser in the app's language; the app fetches nothing.
 */
export const KnowledgeCheckCard = () => {
  const t = useT();
  const { locale } = useI18n();
  return (
    <Card className="py-2">
      <WebLink
        icon={BookIcon}
        title={t('quiz.cardTitle')}
        body={t('quiz.cardBody')}
        onPress={() => openExternal(quizUrl(locale))}
      />
      <View className="h-px bg-ink-700" />
      <WebLink
        icon={MapIcon}
        title={t('quiz.roadmapTitle')}
        body={t('quiz.roadmapBody')}
        onPress={() => openExternal(roadmapUrl(locale))}
      />
      <Text className={`pb-2 pt-1 ${META_TEXT}`}>{t('quiz.cardWeb')}</Text>
    </Card>
  );
};
