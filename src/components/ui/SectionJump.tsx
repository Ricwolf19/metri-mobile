import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import type { KeyboardAwareScrollViewRef } from 'react-native-keyboard-controller';
import Animated, {
  useAnimatedRef,
  useAnimatedStyle,
  useReducedMotion,
  useScrollOffset,
  useSharedValue,
} from 'react-native-reanimated';

import { CheckIcon, ChevronDownIcon } from '@/components/icons';
import { useT } from '@/i18n';
import { useTheme } from '@/theme/theme-context';
import { tokenHex } from '@/theme/tokens';

import { SCREEN_GUTTER } from './gutter';
import { ScrollArea } from './ScrollArea';
import { ScrollRow } from './ScrollRow';
import {
  isPinned,
  makeSectionJump,
  sectionOf,
  type JumpItem,
  type JumpScroll,
  type JumpStrip,
  type SectionJump,
} from './section-jump';
import { PICKER_STOPS, Sheet } from './Sheet';
import { CONTROL_FONT_SCALE } from './typography';

const JumpContext = createContext<SectionJump | null>(null);

/** The tab's jump controller, for the section headings under it (`SectionLabel`'s `anchor`). */
export const JumpScope = ({ jump, children }: { jump: SectionJump; children: React.ReactNode }) => (
  <JumpContext.Provider value={jump}>{children}</JumpContext.Provider>
);

/**
 * A ref for a section heading's view that makes it the jump row's stop `id`
 * while it is mounted. Nothing outside a tab's `JumpScope`, or with no id.
 */
export const useJumpAnchor = (id: string | undefined) => {
  const jump = useContext(JumpContext);
  const attach = useCallback(
    (node: View | null) => {
      if (!jump || !id || !node) return;
      jump.register(id, node);
      return () => jump.unregister(id, node);
    },
    [jump, id],
  );
  return jump && id ? attach : undefined;
};

/**
 * A stop for a block that is not headed by a `SectionLabel` — a subsection,
 * whose heading is its card's own title (Nutrition's water, a week's report).
 * Lays out like a plain `View`; its top is where the jump lands.
 */
export const JumpAnchor = ({
  anchor,
  className,
  children,
}: {
  /** The stop's id, as its tab's jump list names it. */
  anchor: string;
  className?: string;
  children: React.ReactNode;
}) => {
  const attach = useJumpAnchor(anchor);
  // An anchor is measured, so its view must never be flattened away.
  return (
    <View ref={attach} collapsable={false} className={className}>
      {children}
    </View>
  );
};

/**
 * The pinned copy's frame: over the top of the page, its whole width, on the
 * page's own surface so nothing scrolling under it shows through.
 */
const PINNED_FRAME = {
  position: 'absolute',
  top: 0,
  left: 0,
  right: 0,
  backgroundColor: tokenHex('--ink-900'),
} as const;

type Strip = { attach: (node: JumpStrip | null) => void; onScrollX: (x: number) => void };

type RowProps = {
  items: readonly JumpItem[];
  /** The section being read, lit; null while the row rests in place. */
  active: string | null;
  /** This copy is the one on screen: it keeps the lit chip in view, and its
   * twin follows it sideways (`strip`). */
  leads: boolean;
  onJump: (id: string) => void;
  /** The lit chip, tapped: every section in a sheet. */
  onList: () => void;
  strip: Strip;
};

type SheetProps = {
  visible: boolean;
  onClose: () => void;
  items: readonly JumpItem[];
  /** Where the page is: checked, and picking it again only closes. */
  current: string | null;
  onJump: (id: string) => void;
};

/** One entry of the sheet: a section, or a subsection indented under it. */
const SheetEntry = ({
  label,
  spoken,
  shown,
  sub,
  onPress,
}: {
  label: string;
  /** What a screen reader says for it, when that is more than its label. */
  spoken?: string;
  shown: boolean;
  sub: boolean;
  onPress: () => void;
}) => {
  const { brand } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: shown }}
      accessibilityLabel={spoken}
      // A section is a 45.5 dp row (a 21 dp line, `py-3.5`); a subsection's
      // smaller line keeps the 44 dp floor (`min-h-11`).
      className={[
        'flex-row items-center justify-between rounded-field active:bg-ink-700',
        sub ? 'min-h-11 py-2 pl-4 pr-3' : 'px-3 py-3.5',
      ].join(' ')}
    >
      <Text
        className={[
          'flex-1 pr-3',
          sub ? 'text-sm' : 'text-base',
          shown ? 'font-sans-semibold text-ink-50' : sub ? 'text-ink-300' : 'text-ink-200',
        ].join(' ')}
      >
        {label}
      </Text>
      {shown ? <CheckIcon color={brand} size={sub ? 16 : 18} /> : null}
    </Pressable>
  );
};

/**
 * Every section of the tab at once, from the lit chip (owner's call,
 * 2026-12-03: "make the badge of the section we're in tappable, to move
 * between sections more easily"): on a tab with many, the row hides most of
 * them off its edge. A section's subsections sit under it, indented on a rail
 * like a table of contents (owner's call, 2026-12-10), and go straight there.
 * `OptionSheet`'s look, but quiet — a jump is navigation, never a haptic — and
 * the place already shown is no jump at all.
 */
const JumpSheet = ({ visible, onClose, items, current, onJump }: SheetProps) => {
  const t = useT();
  const pick = (id: string) => {
    if (id !== current) onJump(id);
    onClose();
  };
  return (
    <Sheet visible={visible} onClose={onClose} snapPoints={PICKER_STOPS} title={t('jump.sections')}>
      <ScrollArea inSheet>
        {items.map((item) => {
          const section = t(item.label);
          return (
            <View key={item.id}>
              <SheetEntry
                label={section}
                shown={item.id === current}
                sub={false}
                onPress={() => pick(item.id)}
              />
              {item.subsections?.length ? (
                <View className="mb-1 ml-3 border-l border-ink-700">
                  {item.subsections.map((sub) => {
                    const label = t(sub.label);
                    return (
                      <SheetEntry
                        key={sub.id}
                        label={label}
                        spoken={t('jump.inSection', { subsection: label, section })}
                        shown={sub.id === current}
                        sub
                        onPress={() => pick(sub.id)}
                      />
                    );
                  })}
                </View>
              ) : null}
            </View>
          );
        })}
      </ScrollArea>
    </Sheet>
  );
};

/**
 * A tab's sections as a strip of chips, the way Guides & tools keeps its
 * split under the bar: a tap scrolls the page to that section. The lit chip
 * is the badge of where the page is: tapped, it lists every section
 * (`JumpSheet`), its chevron saying so. A jump is navigation, so no haptic.
 * Drawn twice by `useSectionJump`: under the title, and pinned over the page.
 */
export const JumpRow = ({ items, active, leads, onJump, onList, strip }: RowProps) => {
  const t = useT();
  const { brand } = useTheme();
  // Each chip's centre along the row, to keep the lit one in view.
  const [centres, setCentres] = useState<Readonly<Record<string, number>>>({});
  const focusX = leads && active != null ? centres[active] : undefined;
  return (
    <ScrollRow
      bleed={SCREEN_GUTTER}
      focusX={focusX}
      stripRef={strip.attach}
      onScrollX={strip.onScrollX}
    >
      {items.map((item) => {
        const lit = item.id === active;
        const label = t(item.label);
        return (
          <Pressable
            key={item.id}
            onPress={() => (lit ? onList() : onJump(item.id))}
            onLayout={(e) => {
              const centre = e.nativeEvent.layout.x + e.nativeEvent.layout.width / 2;
              setCentres((was) => (was[item.id] === centre ? was : { ...was, [item.id]: centre }));
            }}
            accessibilityRole="button"
            accessibilityState={{ selected: lit }}
            accessibilityLabel={lit ? t('jump.current', { section: label }) : undefined}
            accessibilityHint={lit ? t('jump.listHint') : t('jump.hint')}
            // A 33.5 dp pill (rem is 14: a 17.5 dp line, `py-2` 7 dp each side and
            // a 1 dp border); the slop brings the target to 45.5.
            hitSlop={{ top: 6, bottom: 6 }}
            className={[
              'shrink-0 flex-row items-center gap-1 rounded-full border py-2',
              lit ? 'border-brand/40 bg-brand/15 pl-4 pr-3' : 'border-ink-700 bg-ink-800 px-4',
            ].join(' ')}
          >
            <Text
              maxFontSizeMultiplier={CONTROL_FONT_SCALE}
              numberOfLines={1}
              className={['text-sm font-sans-semibold', lit ? 'text-brand' : 'text-ink-300'].join(
                ' ',
              )}
            >
              {label}
            </Text>
            {lit ? <ChevronDownIcon color={brand} size={14} /> : null}
          </Pressable>
        );
      })}
    </ScrollRow>
  );
};

/**
 * Everything a tab's frame needs for its jump row: the controller its
 * headings anchor to, the props that hand it the scroll view, the row in the
 * content under the title, and the `overlay` that pins it — null, and no
 * props, when the tab names no sections.
 *
 * Why two copies (owner's report, 2026-12-10: a chip "doesn't jump, while
 * scrolling or at any moment"): the row used to pin as the scroll view's
 * sticky header, which React Native moves with a native-driven translate the
 * Fabric shadow tree never hears of — on the emulator a pinned chip drawn at
 * 67 dp measured at −547 dp. A press measures its own rect from that tree, so
 * the drift of any real fingertip read as leaving the chip and cancelled the
 * tap; a tap mid-fling only stopped the fling. The pinned copy sits OUTSIDE
 * the scroll view, at the top of its frame, where its layout is true and a
 * touch is its own. The UI thread shows it, and lets it be touched, on the
 * very frame the in-flow row reaches the top (`useScrollOffset`, `isPinned`),
 * so the handover never flickers; the screen reader follows the JS side's
 * `pinned` by the same rule, so exactly one copy is ever reachable. A second
 * cause hid behind the first: the strip glided to the lit chip with the scroll
 * view's animated scroll, whose momentum made the strip take every tap on its
 * chips while it moved — `ScrollRow` now glides on its own.
 */
export const useSectionJump = (items: readonly JumpItem[] | undefined) => {
  const shown = !!items?.length;
  const scrollRef = useAnimatedRef<KeyboardAwareScrollViewRef>();
  const scrollY = useScrollOffset(shown ? scrollRef : null);
  const rowTop = useSharedValue(Number.POSITIVE_INFINITY);
  const [jump] = useState(makeSectionJump);
  const [strips] = useState(() => ({ flow: jump.strip('flow'), pinned: jump.strip('pinned') }));
  const [current, setCurrent] = useState<string | null>(null);
  const [pinned, setPinned] = useState(false);
  const [listing, setListing] = useState(false);
  const reduced = useReducedMotion();
  useEffect(() => {
    jump.configure({
      scroll: () => scrollRef.current as JumpScroll | null,
      animate: !reduced,
      onActive: setCurrent,
      onPinned: setPinned,
      onRowTop: (y) => {
        rowTop.value = y;
      },
    });
  }, [jump, reduced, scrollRef, rowTop]);
  // Shown and touchable on the same frame, on the UI thread: a tap that comes
  // while the JS side is still catching up with a fling still lands.
  const pinStyle = useAnimatedStyle(() => {
    const on = isPinned(scrollY.value, rowTop.value);
    return { opacity: on ? 1 : 0, pointerEvents: on ? 'auto' : 'none' } as const;
  });

  if (!items?.length) return { jump, screen: {}, row: null };
  const active = sectionOf(items, current);
  const strip = (leads: boolean, which: typeof strips.flow) => (
    <JumpRow
      items={items}
      active={active}
      leads={leads}
      onJump={jump.jumpTo}
      onList={() => setListing(true)}
      strip={which}
    />
  );
  return {
    jump,
    screen: {
      scrollRef,
      scrollListener: jump,
      overlay: (
        <>
          {/* Over the page from the top of its frame; its hairline is where it
              cuts the page off. A view whose opacity flips holds children, so it
              is never flattened (root AGENTS.md, "collapsable"). */}
          <Animated.View
            testID="jump-pinned"
            collapsable={false}
            style={[PINNED_FRAME, pinStyle]}
            accessibilityElementsHidden={!pinned}
            importantForAccessibility={pinned ? 'auto' : 'no-hide-descendants'}
          >
            <View className="border-b border-ink-800 px-5 py-2">
              {strip(pinned, strips.pinned)}
            </View>
          </Animated.View>
          <JumpSheet
            visible={listing}
            onClose={() => setListing(false)}
            items={items}
            current={current}
            onJump={jump.jumpTo}
          />
        </>
      ),
    },
    // In the content under the title: across the gutter on both sides, tucked
    // into the title row's margin above. Its border is the pinned copy's
    // hairline, clear, so both are one height and the handover is seamless.
    row: (
      <View
        onLayout={jump.onRowLayout}
        accessibilityElementsHidden={pinned}
        importantForAccessibility={pinned ? 'no-hide-descendants' : 'auto'}
        className="-mx-5 -mt-2 mb-3 border-b border-transparent px-5 py-2"
      >
        {strip(!pinned, strips.flow)}
      </View>
    ),
  };
};
