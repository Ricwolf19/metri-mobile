import { Pressable, Text, View } from 'react-native';

import { ChevronDownIcon, ChevronUpIcon } from '@/components/icons';
import { FieldLabel } from '@/components/ui';
import { CONTROL_FONT_SCALE } from '@/components/ui/typography';
import { useTheme } from '@/theme/theme-context';

type Props = {
  label: string;
  /** The date as written. */
  value: string;
  /** Whether the wheel shows under it. */
  expanded: boolean;
  onPress: () => void;
};

/**
 * A date as a form field: its label above and the `Select` trigger's box, so it
 * reads like the fields around it, with a chevron saying the wheel under it is
 * open or shut. The trigger speaks the label and the date.
 */
export const DateTrigger = ({ label, value, expanded, onPress }: Props) => {
  const { muted } = useTheme();
  return (
    <View>
      {/* The trigger carries the name; read once, not twice. */}
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <FieldLabel label={label} />
      </View>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value}`}
        accessibilityState={{ expanded }}
        className="min-h-12 w-full flex-row items-center rounded-field border border-ink-500 bg-ink-900 px-4 py-2.5"
      >
        <Text
          numberOfLines={1}
          maxFontSizeMultiplier={CONTROL_FONT_SCALE}
          className="min-w-0 flex-1 text-base text-ink-50"
        >
          {value}
        </Text>
        <View className="ml-2 shrink-0">
          {expanded ? (
            <ChevronUpIcon color={muted} size={18} />
          ) : (
            <ChevronDownIcon color={muted} size={18} />
          )}
        </View>
      </Pressable>
    </View>
  );
};
