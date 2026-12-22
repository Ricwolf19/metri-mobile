import { Pressable, Text, View } from 'react-native';

import { MinusIcon } from '@/components/icons';
import { SHEET_GUTTER, ScrollRow } from '@/components/ui';
import { CONTROL_FONT_SCALE } from '@/components/ui/typography';
import { useT } from '@/i18n';
import type { Units } from '@/lib/storage';
import { useNumberFormat } from '@/lib/useNumberFormat';
import { useTheme } from '@/theme/theme-context';

/**
 * Around the − (a 28 dp disc, `h-8`): 44 dp to aim at. The disc sits 8.75 dp
 * (`mt-2.5`) under its plate and the row keeps as much under it (`pb-2.5`),
 * so the slop never reaches into the plate that adds, nor past the row's edge.
 */
export const MINUS_HIT_SLOP = 8;

/**
 * The rack as ONE row of plates, each a round token as wide as its own number
 * (44 dp at least): a tap on the number loads one plate on the side. A loaded
 * plate turns brand and carries its count in a bubble on its corner — the
 * plate-calculator convention, like a badge on an app icon — and a − under it
 * takes one off (owner's call, 2026-12-01: the 100 dp badges with a − slot
 * kept beside every number were "too big compared to the number size"). The
 * bubble floats over the corner and the −'s place under every plate is kept
 * empty, and inert, until a plate goes on, so nothing resizes or moves when
 * the first one does, and the − is never where the thumb was adding. The unit
 * is the section label's, not repeated on every plate. Nothing appears below
 * the row — a second "loaded" strip used to pop in and push every control down.
 */
export const PlateBadgeRow = ({
  options,
  counts,
  unit,
  onAdd,
  onRemove,
}: {
  /** Denominations in the display unit, largest first. */
  options: number[];
  /** Plates loaded on one side, per denomination. */
  counts: ReadonlyMap<number, number>;
  unit: Units;
  onAdd: (plate: number) => void;
  onRemove: (plate: number) => void;
}) => {
  const t = useT();
  const { num } = useNumberFormat();
  const { brand } = useTheme();
  return (
    // Straight in the weight sheet's form: it scrolls out to the sheet's edges.
    // The top padding is the count bubble's room, the bottom the −'s slop.
    <ScrollRow bleed={SHEET_GUTTER} className="gap-2 pb-2.5 pt-2">
      {options.map((plate) => {
        const count = counts.get(plate) ?? 0;
        const on = count > 0;
        return (
          <View key={plate} testID={`plate-badge-${plate}`} className="items-center">
            <Pressable
              onPress={() => onAdd(plate)}
              accessibilityRole="button"
              accessibilityLabel={t('load.stackAdd', { plate, unit })}
              accessibilityValue={on ? { text: t('load.platesLoaded', { n: count }) } : undefined}
              className={[
                'h-11 min-w-11 items-center justify-center rounded-full border px-3',
                on ? 'border-brand/50 bg-brand/15' : 'border-ink-700 bg-ink-800',
              ].join(' ')}
            >
              <Text
                numberOfLines={1}
                maxFontSizeMultiplier={CONTROL_FONT_SCALE}
                className={[
                  'text-sm font-sans-semibold tabular-nums',
                  on ? 'text-brand' : 'text-ink-200',
                ].join(' ')}
              >
                {num(plate)}
              </Text>
            </Pressable>
            {on ? (
              // Drawn over the corner, outside the layout: the plate keeps its size.
              <View
                pointerEvents="none"
                importantForAccessibility="no-hide-descendants"
                accessibilityElementsHidden
                className="absolute -right-1.5 -top-1.5 h-5 min-w-5 items-center justify-center rounded-full bg-brand px-1"
              >
                <Text
                  maxFontSizeMultiplier={CONTROL_FONT_SCALE}
                  className="text-xs font-sans-bold tabular-nums text-brandContrast"
                >
                  {num(count)}
                </Text>
              </View>
            ) : null}
            <View className="mt-2.5 h-8 w-8 items-center justify-center">
              {on ? (
                <Pressable
                  onPress={() => onRemove(plate)}
                  hitSlop={MINUS_HIT_SLOP}
                  accessibilityRole="button"
                  accessibilityLabel={t('load.stackRemove', { plate, unit })}
                  className="h-8 w-8 items-center justify-center rounded-full border border-brand/40 bg-ink-900 active:bg-ink-800"
                >
                  <MinusIcon color={brand} size={14} />
                </Pressable>
              ) : null}
            </View>
          </View>
        );
      })}
    </ScrollRow>
  );
};
