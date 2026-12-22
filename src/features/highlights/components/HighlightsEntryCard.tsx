import { useRouter } from 'expo-router';
import { Text, View } from 'react-native';

import { ChevronRightIcon, SparksIcon } from '@/components/icons';
import { Card, PressableScale } from '@/components/ui';
import { CARD_TITLE, LEAD_TEXT } from '@/components/ui/typography';
import { useT } from '@/i18n';
import { useTheme } from '@/theme/theme-context';

/**
 * The way into Highlights (`/highlights`) from Metrics, under the timeline's
 * (owner's request, 2026-12-21): the month or the year on one page. An entry
 * only; the page reads its own period.
 */
export const HighlightsEntryCard = () => {
  const t = useT();
  const router = useRouter();
  const { brand, muted } = useTheme();
  const title = t('highlights.title');
  const body = t('metrics.highlightsBody');
  return (
    <PressableScale
      onPress={() => router.push('/highlights')}
      accessibilityLabel={`${title}. ${body}`}
      accessibilityHint={t('metrics.highlightsOpen')}
      className="mt-3"
    >
      <Card className="flex-row items-center">
        <View className="mr-4 h-11 w-11 items-center justify-center rounded-field bg-brand/15">
          <SparksIcon color={brand} size={22} />
        </View>
        <View className="min-w-0 flex-1 pr-2">
          <Text className={CARD_TITLE} numberOfLines={1}>
            {title}
          </Text>
          <Text className={`mt-0.5 ${LEAD_TEXT}`}>{body}</Text>
        </View>
        <ChevronRightIcon color={muted} />
      </Card>
    </PressableScale>
  );
};
