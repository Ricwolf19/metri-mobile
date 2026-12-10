import { Text, View } from 'react-native';

import { CheckIcon, ChevronDownIcon, ChevronUpIcon } from '@/components/icons';
import { CONTROL_FONT_SCALE } from '@/components/ui/typography';
import { useT } from '@/i18n';

import { statusColor } from '../colors';
import { statusText, type FoodStatus } from '../status';

type Props = {
  status: FoodStatus;
  /** "Well over · 25%": the ring's line; a macro's says the words alone. */
  percent?: boolean;
  /** Only the glyph, its words spoken (a macro's ✓ beside its name). */
  glyphOnly?: boolean;
};

/**
 * A status as a glyph and words in its colour (owner's call, 2026-12-10): a check on target, a
 * chevron up over it, down short of it. Never colour alone — the glyph carries the side and the
 * words the level, for the eye that cannot tell orange from red and for a screen reader.
 */
export const StatusTag = ({ status, percent, glyphOnly }: Props) => {
  const t = useT();
  const color = statusColor(status.level);
  const Glyph =
    status.level === 'good'
      ? CheckIcon
      : status.direction === 'over'
        ? ChevronUpIcon
        : ChevronDownIcon;
  const words = statusText(t, status, { percent });
  if (glyphOnly) {
    return (
      <View accessible accessibilityLabel={words}>
        <Glyph color={color} size={12} />
      </View>
    );
  }
  return (
    <View className="flex-row items-center gap-1">
      <Glyph color={color} size={12} />
      <Text
        maxFontSizeMultiplier={CONTROL_FONT_SCALE}
        className="shrink text-[11px] font-sans-semibold"
        style={{ color }}
      >
        {words}
      </Text>
    </View>
  );
};
