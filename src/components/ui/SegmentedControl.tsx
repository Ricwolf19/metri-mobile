import { useState, type ComponentType } from 'react';
import { Pressable, Text, View } from 'react-native';

import type { IconProps } from '@/components/icons';
import { haptic } from '@/lib/haptics';
import { tokenHex } from '@/theme/tokens';

import { FieldLabel } from './FieldLabel';
import { ScrollRow } from './ScrollRow';
import { segmentsFit } from './segment-fit';
import { CONTROL_FONT_SCALE } from './typography';

export type Segment<T extends string> = {
  value: T;
  label: string;
  /** A glyph before the label, where it says faster what the option is (a meal's time of day). */
  icon?: ComponentType<IconProps>;
};

type Props<T extends string> = {
  label?: string;
  segments: readonly Segment<T>[];
  value: T | undefined;
  onChange: (value: T) => void;
  /** `sm` for a toggle that shares a line with other controls (the session's kg/lb). */
  size?: 'md' | 'sm';
  /** Shown but inert (a calculator input the chosen formula ignores). */
  disabled?: boolean;
};

/** The track's own padding (`p-1` / `p-0.5`: rem is 14) and its 1 dp border. */
const PAD = { md: 3.5, sm: 1.75 } as const;
const BORDER = 1;
const GLYPH_ON = tokenHex('--ink-900');
const GLYPH_OFF = tokenHex('--ink-300');

type Spot = { x: number; width: number };

/**
 * What a segment draws: its glyph, if any, and its label at the control's ONE
 * size. Shared by the segments and the hidden measure, so both lay out alike.
 */
const SegmentFace = ({
  segment,
  small,
  active,
  roomy,
}: {
  segment: Segment<string>;
  small: boolean;
  active: boolean;
  /** Scrolling: the room a chip keeps, since the segments no longer share the width. */
  roomy: boolean;
}) => {
  const Icon = segment.icon;
  return (
    <View
      className={[
        'flex-row items-center justify-center',
        small ? 'gap-1' : 'gap-1.5',
        roomy ? 'px-3.5' : small ? 'px-1' : 'px-2',
      ].join(' ')}
    >
      {Icon ? <Icon size={small ? 14 : 16} color={active ? GLYPH_ON : GLYPH_OFF} /> : null}
      <Text
        numberOfLines={1}
        maxFontSizeMultiplier={CONTROL_FONT_SCALE}
        className={['text-sm font-sans-semibold', active ? 'text-ink-900' : 'text-ink-300'].join(
          ' ',
        )}
      >
        {segment.label}
      </Text>
    </View>
  );
};

/**
 * A pill-group selector — used for sex, activity level, units, formula, etc.
 *
 * Every label is drawn at ONE size, never shrunk on its own to fit (owner's
 * report, 2026-12-02: "Breakfast" drawn smaller than its neighbours). The
 * segments share the track equally while the widest of them fits its share;
 * past that the track becomes a strip that scrolls sideways, each segment as
 * wide as its label, its edges fading wherever an option is still hidden
 * (`ScrollRow`), and it opens on the chosen one. Which of the two is decided
 * from the labels' own widths (`segmentsFit`), measured off screen, so a long
 * Spanish label or a large font scrolls where a short English one fits.
 */
export const SegmentedControl = <T extends string>({
  label,
  segments,
  value,
  onChange,
  size = 'md',
  disabled = false,
}: Props<T>) => {
  const small = size === 'sm';
  const pad = PAD[size];
  // The track's inner width, and the widest segment at its natural width.
  const [track, setTrack] = useState(0);
  const [widest, setWidest] = useState(0);
  // Each segment's place while scrolling, to open the strip on the chosen one.
  const [spots, setSpots] = useState<Partial<Record<string, Spot>>>({});
  // Fitted until both are known: the common case (two or three short options)
  // draws right on its first frame.
  const fits = segmentsFit(widest, segments.length, track);
  const chosen = !fits && value != null ? spots[value] : undefined;
  const centerX = chosen ? chosen.x + chosen.width / 2 : undefined;

  const place = (key: string, next: Spot) =>
    setSpots((prev) => {
      const seen = prev[key];
      return seen && seen.x === next.x && seen.width === next.width
        ? prev
        : { ...prev, [key]: next };
    });

  return (
    <View className="w-full">
      {label ? (
        // The control below speaks this as its own name: read once, not twice.
        <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          <FieldLabel label={label} disabled={disabled} />
        </View>
      ) : null}
      {/* `collapsable={false}`: the disabled state dims this track (opacity), and a
          view whose opacity flips between 1 and below 1 stops and starts being a
          stacking context, so Fabric re-hosts the segments between this track and
          its parent — a move Android's mount layer can get wrong when other views
          change in the same commit ("The specified child already has a parent",
          the progress camera's Retake/Use swap). A view that never collapses
          keeps its segments whatever the opacity. It clips, so the fades of a
          scrolling track stay inside its rounded border. */}
      <View
        collapsable={false}
        // One group, named by the label above: "Side, Left, selected", not a loose "Left".
        accessibilityRole="radiogroup"
        accessibilityLabel={label}
        onLayout={(e) => setTrack(e.nativeEvent.layout.width - 2 * (BORDER + pad))}
        style={{ padding: pad }}
        className={[
          'w-full overflow-hidden rounded-field border border-ink-600 bg-ink-800',
          disabled ? 'opacity-40' : '',
        ].join(' ')}
      >
        {/* The measure: every face at its natural width in one invisible column,
            as wide as the widest. Hidden from touch and from screen readers. */}
        <View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          onLayout={(e) => setWidest(e.nativeEvent.layout.width)}
          style={{ position: 'absolute', left: 0, top: 0, opacity: 0 }}
          className="items-start"
        >
          {segments.map((seg) => (
            <SegmentFace key={seg.value} segment={seg} small={small} active={false} roomy={false} />
          ))}
        </View>
        {/* The track's padding is the strip's bleed: scrolled, the segments pass
            under the border's edge, where the fades sit (in the track's ink-800). */}
        <ScrollRow fill bleed={pad} surface="raised" className="gap-0" centerX={centerX}>
          {segments.map((seg) => {
            const active = seg.value === value;
            return (
              <Pressable
                key={seg.value}
                onLayout={
                  fits
                    ? undefined
                    : (e) =>
                        place(seg.value, {
                          x: e.nativeEvent.layout.x,
                          width: e.nativeEvent.layout.width,
                        })
                }
                onPress={() => {
                  if (!active) haptic('tick');
                  onChange(seg.value);
                }}
                disabled={disabled}
                accessibilityRole="button"
                accessibilityLabel={seg.label}
                accessibilityState={{ selected: active, disabled }}
                // A 20 dp line (`text-sm`, pinned to px): `md` adds `py-2.5`
                // (8.75 dp each side, rem is 14), 37.5 dp; `sm` stays compact to
                // the eye (it shares a line with other controls) at `py-1`,
                // 27 dp. The slop brings them to 47.5 and 51.
                hitSlop={small ? { top: 12, bottom: 12 } : { top: 5, bottom: 5 }}
                // Fitted, the segments split the track equally (a basis of 0);
                // scrolling, each takes its label's width and they only share
                // what is left over.
                style={fits ? { flexGrow: 1, flexBasis: 0 } : { flexGrow: 1 }}
                className={[
                  'items-center justify-center rounded-[0.375rem]',
                  small ? 'py-1' : 'py-2.5',
                  active ? 'bg-ink-50' : 'active:bg-ink-700',
                ].join(' ')}
              >
                <SegmentFace segment={seg} small={small} active={active} roomy={!fits} />
              </Pressable>
            );
          })}
        </ScrollRow>
      </View>
    </View>
  );
};
