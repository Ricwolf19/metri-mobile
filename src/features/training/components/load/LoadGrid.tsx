import { Pressable, Text, View } from 'react-native';

import { CONTROL_FONT_SCALE } from '@/components/ui/typography';
import { useT } from '@/i18n';
import type { Units } from '@/lib/storage';
import { useNumberFormat } from '@/lib/useNumberFormat';

import { GRID_COLUMNS } from './load-grid';

const PILL = 'min-h-11 flex-1 items-center justify-center rounded-full border px-1';

/** One row of the grid; `offset` is the index of its first load. Past the last load, spacers keep the columns. */
const GridRow = ({
  row,
  offset,
  unit,
  selected,
  onSelect,
}: {
  row: number[];
  offset: number;
  unit: Units;
  selected: number | null;
  onSelect: (index: number | null) => void;
}) => {
  const t = useT();
  const { num } = useNumberFormat();
  return (
    <View className="flex-row gap-2">
      {Array.from({ length: GRID_COLUMNS }, (_, column) => {
        const load = row[column];
        if (load == null) return <View key={column} className="flex-1" />;
        const index = offset + column;
        const active = selected === index;
        const label = (
          <Text
            maxFontSizeMultiplier={CONTROL_FONT_SCALE}
            numberOfLines={1}
            adjustsFontSizeToFit
            className={[
              'text-sm font-sans-semibold tabular-nums',
              active ? 'text-brand' : 'text-ink-300',
            ].join(' ')}
          >
            {num(load)}
          </Text>
        );
        const look = [
          PILL,
          active ? 'border-brand/40 bg-brand/15' : 'border-ink-700 bg-ink-800',
        ].join(' ');
        return (
          <Pressable
            key={column}
            // The pick tapped again is let go: the grid may be left empty.
            onPress={() => onSelect(active ? null : index)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            accessibilityLabel={`${num(load)} ${unit}`}
            accessibilityHint={active ? t('load.clearPickHint') : undefined}
            className={look}
          >
            {label}
          </Pressable>
        );
      })}
    </View>
  );
};

/**
 * The loads a picker offers — a stack's pins, a rack's dumbbells — one pill
 * each, selected in brand, in rows of `GRID_COLUMNS`. A single-select PICKER
 * for finding a close quantity at a glance (40 pins in a scrolling line hide
 * the one you want), not a badge strip, and it lives inside a sheet that
 * scrolls — the one strip in the app that takes several lines. The pick
 * tapped again clears it (owner's call, 2026-12-01: "tapping it again
 * unselects it and leaves it empty"), so `onSelect` hands back null; the
 * picked pill tells a screen reader so in its hint. Unlike `ChipRow`, whose
 * choice is never empty, nothing here has to stay chosen.
 *
 * Every load, always (owner's call, 2026-12-10: "Show more" was one more tap
 * before the pick): the grid lays them all out in the weight sheet's own
 * scroll at its bottom, whose fades say there are more.
 */
export const LoadGrid = ({
  loads,
  unit,
  selected,
  onSelect,
}: {
  loads: number[];
  unit: Units;
  selected: number | null;
  /** A load's index, or null when the pick was tapped again. */
  onSelect: (index: number | null) => void;
}) => {
  if (!loads.length) return null;
  return (
    <View className="gap-2">
      {Array.from({ length: Math.ceil(loads.length / GRID_COLUMNS) }, (_, r) => (
        <GridRow
          key={r}
          row={loads.slice(r * GRID_COLUMNS, (r + 1) * GRID_COLUMNS)}
          offset={r * GRID_COLUMNS}
          unit={unit}
          selected={selected}
          onSelect={onSelect}
        />
      ))}
    </View>
  );
};
