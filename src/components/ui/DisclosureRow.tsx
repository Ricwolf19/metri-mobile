import { Pressable, Text, View } from 'react-native';

import { ChevronDownIcon, ChevronUpIcon } from '@/components/icons';
import { useTheme } from '@/theme/theme-context';

import { CARD_TITLE, CONTROL_FONT_SCALE, LEAD_TEXT } from './typography';

type Props = {
  /** What the value is ("Date"). */
  label: string;
  /** The value as written ("Dec 21, 2026"). */
  value: string;
  /** Whether the control it discloses (a date wheel) shows under it. */
  expanded: boolean;
  onPress: () => void;
  className?: string;
};

/**
 * A value that opens its own editor under it: the name on the left, the value
 * and a chevron on the right, between two hairlines. The chevron and
 * `accessibilityState.expanded` say whether the editor is open, so a screen
 * reader hears "Date, Dec 21, 2026, collapsed".
 */
export const DisclosureRow = ({ label, value, expanded, onPress, className }: Props) => {
  const { muted } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${value}`}
      accessibilityState={{ expanded }}
      className={[
        'min-h-12 flex-row items-center justify-between gap-3 border-y border-ink-700 py-3',
        className ?? '',
      ].join(' ')}
    >
      <Text maxFontSizeMultiplier={CONTROL_FONT_SCALE} className={`shrink-0 ${LEAD_TEXT}`}>
        {label}
      </Text>
      <View className="min-w-0 shrink flex-row items-center gap-1">
        <Text
          numberOfLines={1}
          maxFontSizeMultiplier={CONTROL_FONT_SCALE}
          className={`shrink ${CARD_TITLE}`}
        >
          {value}
        </Text>
        {expanded ? (
          <ChevronUpIcon color={muted} size={18} />
        ) : (
          <ChevronDownIcon color={muted} size={18} />
        )}
      </View>
    </Pressable>
  );
};
