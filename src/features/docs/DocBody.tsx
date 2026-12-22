import { useEffect, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View, type LayoutChangeEvent, type ViewStyle } from 'react-native';
import Animated, { Keyframe, useReducedMotion } from 'react-native-reanimated';

import { Deferred, Skeleton } from '@/components/ui';
import { fillRgba } from '@/components/ui/edge-fade';
import { useFill } from '@/components/ui/surface';
import { useT } from '@/i18n';

import { DocMarkdown } from './DocMarkdown';
import { makeReveal, type Reveal } from './reveal';

/** Where a piece sits, from the body's top. */
export type PieceFrame = { y: number; height: number };

type Props = {
  /** The body cut at its `##` headings (`docSections`): each mounts a frame after the one before. */
  pieces: readonly string[];
  onLinkPress?: (href: string) => void;
  /** A piece laid out, or moved: its place from the body's top. */
  onPieceLayout?: (index: number, frame: PieceFrame) => void;
  /**
   * The body's own layout, reported only once it is SHOWN: until then its
   * pieces are measured out of the flow, not where they will be read.
   */
  onShownLayout?: (e: LayoutChangeEvent) => void;
  /** What ends the body and would move while it lays out (the guide's pager). */
  footer?: ReactNode;
};

/** The fade that shows the body: short, and none at all under reduced motion. */
const REVEAL_MS = 200;

/**
 * A cover in the colour under the body, lifted off it as it shows, so the
 * whole body fades in as one piece. Its RESTING state is clear (style opacity
 * 0, the keyframe only runs 1 → 0): a fade that never runs still shows the
 * body (root AGENTS, "Motion").
 */
const UNCOVER = new Keyframe({ 0: { opacity: 1 }, 100: { opacity: 0 } }).duration(REVEAL_MS);

/** Laid out and drawn, never seen: the pieces measure out of the flow, under the skeleton. */
const MEASURING: ViewStyle = { position: 'absolute', top: 0, left: 0, right: 0, opacity: 0 };

/** The body's rhythm (`markdownStyles.ts`): 23 dp lines, 12 between paragraphs, a `##` on 24. */
const LINE = 23;
const HEADING = 24;

const Lines = ({ widths }: { widths: readonly string[] }) => (
  <View className="mb-3">
    {widths.map((width, i) => (
      <View key={i} style={{ height: LINE }} className="justify-center">
        <Skeleton className={`h-3 ${width}`} />
      </View>
    ))}
  </View>
);

/**
 * The body's place while it lays out, drawn like the page it stands for: an
 * opening paragraph, a section heading, its text, a card (the guides' tables
 * and callouts), more text. The title and description above are already real.
 */
const BodySkeleton = ({ label }: { label: string }) => (
  <View accessible accessibilityLabel={label} testID="doc-body-skeleton">
    <Lines widths={['w-full', 'w-full', 'w-11/12', 'w-3/5']} />
    <View style={{ height: HEADING, marginTop: 14, marginBottom: 6 }} className="justify-center">
      <Skeleton className="h-4 w-1/2" />
    </View>
    <Lines widths={['w-full', 'w-11/12', 'w-4/5']} />
    <Skeleton className="mb-3 h-24 w-full" />
    <Lines widths={['w-full', 'w-2/3']} />
  </View>
);

/** Shown once every piece has laid out and held still (`makeReveal`), or at the cap. */
const useReveal = (count: number) => {
  const [shown, setShown] = useState(count === 0);
  const reveal = useRef<Reveal | null>(null);
  useEffect(() => {
    const next = makeReveal(count, () => setShown(true));
    reveal.current = next;
    return next.dispose;
  }, [count]);
  return { shown, laidOut: (index: number) => reveal.current?.laidOut(index) };
};

/**
 * A long markdown body that appears in ONE piece (owner's call, 2026-12-03:
 * the guides drew section by section and the page moved under the reader).
 * The native text lays out first and draws a beat later, and a block whose
 * drawn height differs lays out again, so every piece mounts (after the push,
 * a frame apart) into a layer laid out but unseen, out of the flow, while a
 * skeleton of the page holds the place; once none has moved for a beat
 * (`reveal.ts`; at most `REVEAL_CAP_MS` from mount) the layer takes the flow
 * in the same commit the skeleton leaves, and a short fade lifts off it. What
 * ends the body (`footer`) rides in the layer, so nothing under it jumps.
 */
export const DocBody = ({ pieces, onLinkPress, onPieceLayout, onShownLayout, footer }: Props) => {
  const t = useT();
  const reduced = useReducedMotion();
  const fill = useFill();
  const { shown, laidOut } = useReveal(pieces.length);

  return (
    <View
      testID="doc-body"
      collapsable={false}
      onLayout={(e) => {
        if (shown) onShownLayout?.(e);
      }}
    >
      {/* Its opacity flips, so it never collapses (root AGENTS.md, "Text and accessibility"). */}
      <View
        collapsable={false}
        style={shown ? undefined : MEASURING}
        pointerEvents={shown ? 'auto' : 'none'}
        accessibilityElementsHidden={!shown}
        importantForAccessibility={shown ? 'auto' : 'no-hide-descendants'}
      >
        {pieces.map((part, i) => (
          <Deferred key={i} order={i} fallback={null}>
            <View
              testID={`doc-piece-${i}`}
              onLayout={(e) => {
                laidOut(i);
                const { y, height } = e.nativeEvent.layout;
                onPieceLayout?.(i, { y, height });
              }}
            >
              <DocMarkdown onLinkPress={onLinkPress}>{part}</DocMarkdown>
            </View>
          </Deferred>
        ))}
        {footer}
      </View>
      {!shown ? (
        <BodySkeleton label={t('docs.loading')} />
      ) : reduced ? null : (
        <Animated.View
          testID="doc-body-uncover"
          entering={UNCOVER}
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[StyleSheet.absoluteFill, { opacity: 0, backgroundColor: fillRgba(fill, 1) }]}
        />
      )}
    </View>
  );
};
