import { Text, View } from 'react-native';

import { ChevronRightIcon } from '@/components/icons';
import { useTheme } from '@/theme/theme-context';

import { PressableScale } from './PressableScale';
import { LABEL_TEXT, LEAD_TEXT, ITEM_TITLE, META_TEXT, CONTROL_FONT_SCALE } from './typography';

type Props = {
  /** The glyph, drawn in a 44 dp tile. Left out, the text starts at the row's edge. */
  icon?: React.ReactNode;
  /** The row's name, up to two lines. */
  title: string;
  /** A small mono line above the name (a date, a kind). */
  overline?: string;
  /** The line under the name. */
  line?: string;
  /** `lead` is a sentence on what the row is for; `meta` a fragment (a count, a date). */
  lineRole?: 'lead' | 'meta';
  /** `brand` tints the tile lime: the row the screen leads with. */
  tone?: 'default' | 'brand';
  /** The row sits on a card (ink-800): its tile steps up to ink-700 so it still shows. */
  onCard?: boolean;
  onPress: () => void;
  /** Spoken instead of the name and its lines when they do not say enough. */
  accessibilityLabel?: string;
  className?: string;
};

/**
 * The row that opens another page: a glyph in its 44 dp tile, the name, an
 * optional line above and one under it, a chevron. ONE geometry for every such
 * row, so the text of neighbouring rows starts at the same x (the hand-rolled
 * copies drew a bare icon in some and a tile in others). A screen reader hears
 * one button: the overline, the name and the line, in that order.
 */
export const NavRow = ({
  icon,
  title,
  overline,
  line,
  lineRole = 'lead',
  tone = 'default',
  onCard = false,
  onPress,
  accessibilityLabel,
  className,
}: Props) => {
  const { muted } = useTheme();
  const spoken = accessibilityLabel ?? [overline, title, line].filter(Boolean).join(', ');
  return (
    <PressableScale onPress={onPress} accessibilityRole="button" accessibilityLabel={spoken}>
      <View className={['min-h-11 flex-row items-center py-2', className ?? ''].join(' ')}>
        {icon ? (
          <View
            className={[
              'mr-4 h-11 w-11 items-center justify-center rounded-field',
              tone === 'brand' ? 'bg-brand/15' : onCard ? 'bg-ink-700' : 'bg-ink-800',
            ].join(' ')}
          >
            {icon}
          </View>
        ) : null}
        <View className="min-w-0 flex-1 pr-2">
          {overline ? (
            <Text
              numberOfLines={1}
              maxFontSizeMultiplier={CONTROL_FONT_SCALE}
              className={`mb-0.5 ${LABEL_TEXT}`}
            >
              {overline}
            </Text>
          ) : null}
          <Text numberOfLines={2} className={ITEM_TITLE}>
            {title}
          </Text>
          {line ? (
            <Text
              numberOfLines={2}
              className={`mt-0.5 ${lineRole === 'meta' ? META_TEXT : LEAD_TEXT}`}
            >
              {line}
            </Text>
          ) : null}
        </View>
        <ChevronRightIcon color={muted} size={18} />
      </View>
    </PressableScale>
  );
};
