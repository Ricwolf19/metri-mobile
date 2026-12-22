import type { ReactNode } from 'react';
import { Text, View } from 'react-native';

import { Card } from '@/components/ui';
import { BODY_TEXT, LABEL_TEXT, META_TEXT, VALUE_TEXT, withInk } from '@/components/ui/typography';

/** The hero's number: the value's weight in the accent, never both inks on one text. */
const ACCENT_VALUE = withInk(VALUE_TEXT, 'text-accent');

/**
 * One idea per card (owner's request, 2026-12-21: "Wrapped"-style, inside the
 * design system): what it is, ONE big number with its unit, and a sentence.
 * The number is the card's title in ink-50 — lime only where `accent` says so
 * (the page's hero), never as a state. It shrinks to fit its line rather than
 * clip at a large font scale, and the whole card is one stop for a screen
 * reader, read in the order it is drawn; a list under it (`children`) is
 * read row by row.
 */
export const HighlightCard = ({
  eyebrow,
  value,
  unit,
  body,
  accent = false,
  children,
}: {
  eyebrow: string;
  value?: string;
  unit?: string;
  body?: string | null;
  accent?: boolean;
  children?: ReactNode;
}) => (
  <Card className="mt-3">
    <View
      accessible
      accessibilityLabel={[eyebrow, [value, unit].filter(Boolean).join(' '), body]
        .filter(Boolean)
        .join('. ')}
    >
      <Text className={LABEL_TEXT}>{eyebrow}</Text>
      {value ? (
        <View className="mt-2 min-w-0 flex-row items-baseline gap-2">
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.5}
            className={`${accent ? ACCENT_VALUE : VALUE_TEXT} text-[44px] leading-[52px]`}
          >
            {value}
          </Text>
          {unit ? (
            <Text className={`min-w-0 flex-1 ${META_TEXT} text-sm`} numberOfLines={2}>
              {unit}
            </Text>
          ) : null}
        </View>
      ) : null}
      {body ? <Text className={`mt-1 ${BODY_TEXT}`}>{body}</Text> : null}
    </View>
    {children}
  </Card>
);
