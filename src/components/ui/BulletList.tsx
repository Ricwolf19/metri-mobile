import { Text, View } from 'react-native';

import { BODY_TEXT, withInk } from './typography';

/** The bullet: the body's size and line, in the accent. */
const BULLET_TEXT = withInk(BODY_TEXT, 'text-accent');

/**
 * A short list read as sentences: each item in the body's size and ink after a
 * real bullet glyph, which a screen reader skips. The block is announced as a
 * list, so the items read as one set rather than as loose paragraphs.
 */
export const BulletList = ({ items }: { items: string[] }) => (
  <View accessibilityRole="list" className="gap-2">
    {items.map((item, i) => (
      <View key={`${i}-${item}`} className="flex-row items-start gap-2.5">
        <Text importantForAccessibility="no" accessibilityElementsHidden className={BULLET_TEXT}>
          {'•'}
        </Text>
        <Text className={`min-w-0 flex-1 ${BODY_TEXT}`}>{item}</Text>
      </View>
    ))}
  </View>
);
