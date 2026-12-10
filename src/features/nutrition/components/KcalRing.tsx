import { Text, View } from 'react-native';
import Svg, { Circle, G } from 'react-native-svg';

import { CONTROL_FONT_SCALE } from '@/components/ui/typography';
import { tokenHex } from '@/theme/tokens';
import { useTheme } from '@/theme/theme-context';

const SIZE = 120;
const STROKE = 10;
const R = (SIZE - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * R;

type Props = {
  /** 0–1 of the target reached; past the target the ring is simply full, in its status colour. */
  fraction: number;
  /** The arc's colour: the day's status (`status.ts`) once it is judged, else the brand. */
  color?: string;
  /** The big number in the middle ("1,640"). */
  value: string;
  /** Under it ("of 2,200 kcal", "kcal"). */
  caption: string;
  /** What a screen reader hears for the whole ring. */
  accessibilityLabel: string;
};

/**
 * The day's calories as a ring that fills toward the target — the one shape on Today that is
 * read at a glance, so its arc takes the day's status colour (owner's call, 2026-12-10; the
 * card says the status in words beside it). Drawn with SVG; every word is React Native text
 * inside it.
 */
export const KcalRing = ({ fraction, color, value, caption, accessibilityLabel }: Props) => {
  const { brand } = useTheme();
  const filled = Math.max(0, Math.min(1, fraction)) * CIRCUMFERENCE;
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
      style={{ width: SIZE, height: SIZE }}
    >
      <Svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`}>
        <G rotation={-90} origin={`${SIZE / 2}, ${SIZE / 2}`}>
          <Circle
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={R}
            fill="none"
            stroke={tokenHex('--ink-700')}
            strokeWidth={STROKE}
          />
          {filled > 0 ? (
            <Circle
              cx={SIZE / 2}
              cy={SIZE / 2}
              r={R}
              fill="none"
              stroke={color ?? brand}
              strokeWidth={STROKE}
              strokeLinecap="round"
              strokeDasharray={`${filled} ${CIRCUMFERENCE}`}
            />
          ) : null}
        </G>
      </Svg>
      <View className="absolute inset-0 items-center justify-center px-4">
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.6}
          maxFontSizeMultiplier={CONTROL_FONT_SCALE}
          className="text-2xl font-sans-bold text-ink-50"
        >
          {value}
        </Text>
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.7}
          maxFontSizeMultiplier={CONTROL_FONT_SCALE}
          className="text-[11px] text-ink-400"
        >
          {caption}
        </Text>
      </View>
    </View>
  );
};
