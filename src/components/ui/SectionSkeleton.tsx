import type { ReactNode } from 'react';
import { Text, View } from 'react-native';

import { SECTION_RULE, sectionRoom } from './section-room';
import { Skeleton } from './Skeleton';
import {
  CONTROL_FONT_SCALE,
  HINT_TEXT,
  ITEM_TITLE,
  LABEL_TEXT,
  LEAD_TEXT,
  META_TEXT,
  SECTION_TITLE,
  VALUE_TEXT,
} from './typography';

type LineProps = {
  /** The text role this bar stands for: the line takes that role's own height, at any font scale. */
  text: string;
  /** Its width, a Tailwind class (`w-2/5`). */
  width?: string;
  /** Capped like a control (a title, a label, a value); body copy never is. */
  capped?: boolean;
  onCard?: boolean;
};

/**
 * One line of text, as a bar: an unseen line of the role it stands for sets the height (so a
 * larger font grows the skeleton as it grows the content), and the bar fills its middle.
 */
const SkeletonLine = ({ text, width = 'w-full', capped, onCard }: LineProps) => (
  <View className={`justify-center ${width}`}>
    <Text
      className={text}
      style={{ opacity: 0 }}
      maxFontSizeMultiplier={capped ? CONTROL_FONT_SCALE : undefined}
    >
      {' '}
    </Text>
    <Skeleton
      onCard={onCard}
      style={{ position: 'absolute', left: 0, right: 0, top: '22%', bottom: '22%' }}
    />
  </View>
);

/** Bars for a lead's lines: full width, the last one short. */
const LEAD_WIDTHS = ['w-full', 'w-11/12', 'w-3/5'] as const;

type SectionProps = {
  /** Lines of the hint under the title (`SectionLabel`'s, three at most). */
  lead?: number;
  /** Replaces the room above (`mt-9`, `SectionLabel`'s), as `SectionLabel`'s own `className` does. */
  className?: string;
  /** The hairline over the title, as `SectionLabel`'s `rule` draws it (the room split around it). */
  rule?: boolean;
  /** What the section holds under its heading (`SkeletonCard`, `SkeletonEntryRow`), `gap-3` apart. */
  children?: ReactNode;
};

/**
 * A section while it loads, drawn like the section (owner's request, 2026-12-21: a skeleton
 * the size of what lands, with a section's separation): `SectionLabel`'s room above, its title
 * and hint at their line heights, then the blocks under it — so skeletons stacked down a tab
 * read as the sections they stand for, never one grey slab.
 */
export const SectionSkeleton = ({ lead = 0, className, rule, children }: SectionProps) => (
  <View
    className={sectionRoom(rule, className)}
    accessibilityElementsHidden
    importantForAccessibility="no-hide-descendants"
  >
    {rule ? <View className={SECTION_RULE} /> : null}
    <View className="mb-3">
      <SkeletonLine text={SECTION_TITLE} width="w-2/5" capped />
      {lead > 0 ? (
        <View className="mt-1.5">
          {Array.from({ length: Math.min(lead, 3) }, (_, i) => (
            <SkeletonLine
              key={i}
              text={LEAD_TEXT}
              width={i === lead - 1 && lead > 1 ? 'w-3/5' : LEAD_WIDTHS[i]}
            />
          ))}
        </View>
      ) : null}
    </View>
    {children ? <View className="gap-3">{children}</View> : null}
  </View>
);

type CardProps = {
  /** A `StatRow` of this many stats (three at most), first. */
  stats?: number;
  /** A chart or a picture this many dp tall, under the stats. */
  chart?: number;
  /** Lines of copy (`HINT_TEXT`), under the chart. */
  lines?: number;
  /** `NavRow`-tall rows (`min-h-11`, a name over a data line) between hairlines, last. */
  rows?: number;
};

/**
 * A `Card` while it loads: the card's edge, fill and padding, holding the shapes it will hold.
 * A card of rows only takes the row list's `py-1`, as `cardSlice` and the lists' cards do.
 */
export const SkeletonCard = ({ stats = 0, chart = 0, lines = 0, rows = 0 }: CardProps) => {
  const onlyRows = rows > 0 && !stats && !chart && !lines;
  return (
    <View
      className={`w-full rounded-card border border-ink-600 bg-ink-800 ${onlyRows ? 'px-5 py-1' : 'p-5'}`}
    >
      {stats > 0 ? (
        <View className="flex-row gap-3">
          {Array.from({ length: Math.min(stats, 3) }, (_, i) => (
            <View key={i} className="min-w-0 flex-1">
              <SkeletonLine text={LABEL_TEXT} width="w-2/3" capped onCard />
              <View className="mt-1">
                <SkeletonLine text={`text-2xl ${VALUE_TEXT}`} width="w-1/2" capped onCard />
              </View>
            </View>
          ))}
        </View>
      ) : null}
      {chart > 0 ? (
        <Skeleton onCard style={{ height: chart }} className={stats > 0 ? 'mt-4' : ''} />
      ) : null}
      {lines > 0 ? (
        <View className={stats > 0 || chart > 0 ? 'mt-3' : ''}>
          {Array.from({ length: lines }, (_, i) => (
            <SkeletonLine
              key={i}
              text={HINT_TEXT}
              width={i === lines - 1 && lines > 1 ? 'w-3/5' : 'w-full'}
              onCard
            />
          ))}
        </View>
      ) : null}
      {Array.from({ length: rows }, (_, i) => (
        <View
          key={i}
          className={[
            'min-h-11 justify-center py-2',
            i > 0 || !onlyRows ? 'border-t border-ink-700' : '',
            !onlyRows && i === 0 ? 'mt-3' : '',
          ].join(' ')}
        >
          <SkeletonLine text={ITEM_TITLE} width="w-3/5" onCard />
          <View className="mt-0.5">
            <SkeletonLine text={META_TEXT} width="w-2/5" onCard />
          </View>
        </View>
      ))}
    </View>
  );
};

/** `DataEntryRow`'s row while it loads: the bordered row, its title over its line. */
export const SkeletonEntryRow = () => (
  <View className="min-h-11 rounded-field border border-ink-700 bg-ink-850 py-3 pl-4 pr-3">
    <SkeletonLine text={ITEM_TITLE} width="w-1/2" />
    <View className="mt-0.5">
      <SkeletonLine text={LEAD_TEXT} width="w-4/5" />
    </View>
  </View>
);
