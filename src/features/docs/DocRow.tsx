import { useRouter } from 'expo-router';
import { memo } from 'react';
import { Pressable, Text, View } from 'react-native';

import { cardSlice } from '@/components/ui';
import { CARD_TITLE, LEAD_TEXT } from '@/components/ui/typography';
import { useT } from '@/i18n';
import { PRESS_RIPPLE } from '@/theme/tokens';

import { ReadMark } from './ReadMark';
import type { DocSection } from './types';

const RIPPLE = { color: PRESS_RIPPLE };

type Props = { doc: DocSection; index: number; count: number; read: boolean };

/**
 * One guide on the Guides & tools index, as a slice of its section's card
 * (metrifitness.com's docs index draws the same list): the title, its
 * description (two lines at most), and the read mark — a check where the guide was read to its
 * end, a chevron otherwise, so the state is a shape, never colour alone.
 */
export const DocRow = memo(({ doc, index, count, read }: Props) => {
  const t = useT();
  const router = useRouter();
  return (
    // A slice of the section's card (`cardSlice`, never a copy of its classes).
    <View className={cardSlice(index, count)}>
      <Pressable
        onPress={() => router.push({ pathname: '/docs/[id]', params: { id: doc.id } })}
        android_ripple={RIPPLE}
        accessibilityRole="button"
        accessibilityLabel={[doc.title, doc.description, read ? t('docs.read') : '']
          .filter(Boolean)
          .join('. ')}
        className={[
          'min-h-11 flex-row items-center gap-3 py-3.5',
          index > 0 ? 'border-t border-ink-700' : '',
        ].join(' ')}
      >
        <View className="flex-1">
          <Text className={CARD_TITLE}>{doc.title}</Text>
          <Text numberOfLines={2} className={`mt-0.5 ${LEAD_TEXT}`}>
            {doc.description}
          </Text>
        </View>
        <ReadMark read={read} />
      </Pressable>
    </View>
  );
});
DocRow.displayName = 'DocRow';
