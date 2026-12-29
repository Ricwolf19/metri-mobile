import { useRouter } from 'expo-router';
import { Fragment } from 'react';
import { Pressable, Text, View } from 'react-native';

import { MapIcon } from '@/components/icons';
import { Card } from '@/components/ui';
import {
  CARD_TITLE,
  CONTROL_FONT_SCALE,
  ITEM_TITLE,
  LABEL_TEXT,
  LEAD_TEXT,
} from '@/components/ui/typography';
import { getDocById, type DocSection } from '@/features/docs';
import { ReadMark } from '@/features/docs/ReadMark';
import { useI18n, useT } from '@/i18n';
import { useTheme } from '@/theme/theme-context';
import { PRESS_RIPPLE } from '@/theme/tokens';

import { HOW_IT_WORKS } from './how-it-works';

const RIPPLE = { color: PRESS_RIPPLE };

/** One guide: its title, its description on one line, the read mark (a shape, never colour alone). */
const GuideLine = ({ doc, read, first }: { doc: DocSection; read: boolean; first: boolean }) => {
  const t = useT();
  const router = useRouter();
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/docs/[id]', params: { id: doc.id } })}
      android_ripple={RIPPLE}
      accessibilityRole="button"
      accessibilityLabel={[doc.title, doc.description, read ? t('docs.read') : '']
        .filter(Boolean)
        .join('. ')}
      className={[
        'min-h-11 flex-row items-center gap-3 py-3',
        first ? '' : 'border-t border-ink-700',
      ].join(' ')}
    >
      <View className="min-w-0 flex-1">
        <Text className={ITEM_TITLE}>{doc.title}</Text>
        <Text numberOfLines={1} className={`mt-0.5 ${LEAD_TEXT}`}>
          {doc.description}
        </Text>
      </View>
      <ReadMark read={read} />
    </Pressable>
  );
};

/**
 * "How metri works" on Guides & tools, under the quick answers
 * (docs/guides.md "Links into a guide"): the twelve guides that walk through each
 * module, grouped Training / Nutrition / Body & metrics / Your data, each with
 * its read mark like every other guide row. They stay listed under Getting
 * started too; this card is the door to them.
 */
export const HowItWorksCard = ({ read }: { read: ReadonlySet<string> }) => {
  const t = useT();
  const { locale } = useI18n();
  const { brand } = useTheme();
  return (
    <Card className="pb-1">
      <View className="flex-row items-center">
        <View className="mr-4 h-11 w-11 items-center justify-center rounded-field bg-brand/15">
          <MapIcon color={brand} size={20} />
        </View>
        <View className="min-w-0 flex-1">
          <Text accessibilityRole="header" className={CARD_TITLE}>
            {t('explore.howTitle')}
          </Text>
          <Text className={`mt-0.5 ${LEAD_TEXT}`}>{t('explore.howLead')}</Text>
        </View>
      </View>
      {HOW_IT_WORKS.map((group) => {
        const docs = group.ids.flatMap((id) => getDocById(locale, id) ?? []);
        if (!docs.length) return null;
        return (
          <Fragment key={group.label}>
            <Text
              accessibilityRole="header"
              maxFontSizeMultiplier={CONTROL_FONT_SCALE}
              className={`mt-5 mb-1 ${LABEL_TEXT}`}
            >
              {t(group.label)}
            </Text>
            {docs.map((doc, i) => (
              <GuideLine key={doc.id} doc={doc} read={read.has(doc.id)} first={i === 0} />
            ))}
          </Fragment>
        );
      })}
    </Card>
  );
};
