import type { ComponentType } from 'react';
import { Pressable, Text, View } from 'react-native';

import type { IconProps } from '@/components/icons';
import { haptic } from '@/lib/haptics';
import { useTheme } from '@/theme/theme-context';
import { tokenHex } from '@/theme/tokens';

import { ScrollRow } from './ScrollRow';
import { CONTROL_FONT_SCALE } from './typography';

export type ChipItem<T extends string> = {
  value: T;
  label: string;
  /** A glyph before the label, where it says faster what the option is (a meal's time of day). */
  icon?: ComponentType<IconProps>;
};

/** An unchosen chip's glyph, in its label's ink. */
const GLYPH_OFF = tokenHex('--ink-300');

type Props<T extends string> = {
  items: ChipItem<T>[];
  /** null renders every chip unselected — "you still have to choose". */
  value: T | null;
  onChange: (value: T) => void;
  /** The padding of the box the strip spans, to run through to its edge (`ScrollRow`). */
  bleed?: number;
  /** Shown but inert, like the field it serves (a calculator input the formula ignores). */
  disabled?: boolean;
  /** What the strip as a whole offers ("Quick values for Weight"), when nothing on screen
   * says it. */
  accessibilityLabel?: string;
};

/**
 * Single-select row of pill chips (the selected one in brand), scrolling
 * sideways behind the shared edge fade when the options overflow. The live
 * session's exercise strip has its own (`SessionChipStrip`): its chips carry
 * progress states this primitive does not, and it follows the page in view.
 */
export const ChipRow = <T extends string>({
  items,
  value,
  onChange,
  bleed,
  disabled = false,
  accessibilityLabel,
}: Props<T>) => {
  const { brand } = useTheme();
  return (
    <View accessibilityLabel={accessibilityLabel}>
      <ScrollRow bleed={bleed}>
        {items.map((item) => {
          const active = item.value === value;
          const Icon = item.icon;
          return (
            <Pressable
              key={item.value}
              // The chip already chosen is no change: a re-tap must not re-run what a pick does.
              onPress={() => {
                if (active || disabled) return;
                haptic('tick');
                onChange(item.value);
              }}
              disabled={disabled}
              accessibilityRole="button"
              accessibilityState={{ selected: active, disabled }}
              // A 36 dp pill (a 20 dp line, `py-2` 7 dp each side at rem 14, and a
              // 1 dp border); the slop brings the target to 48.
              hitSlop={{ top: 6, bottom: 6 }}
              // Each chip dims itself rather than a view around the strip: a Pressable is
              // always a stacking context, so its opacity flipping never re-hosts the label
              // (the `collapsable={false}` rule), and a wrapper's dimmed layer would clip the
              // chips the strip bleeds past it.
              className={[
                'shrink-0 flex-row items-center rounded-full border px-4 py-2',
                active ? 'border-brand/40 bg-brand/15' : 'border-ink-700 bg-ink-800',
                disabled ? 'opacity-40' : '',
              ].join(' ')}
            >
              {Icon ? (
                <View className="mr-1.5">
                  <Icon size={16} color={active ? brand : GLYPH_OFF} />
                </View>
              ) : null}
              <Text
                maxFontSizeMultiplier={CONTROL_FONT_SCALE}
                className={[
                  'text-sm font-sans-semibold',
                  active ? 'text-brand' : 'text-ink-300',
                ].join(' ')}
              >
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollRow>
    </View>
  );
};
