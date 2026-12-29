import { remapProps } from 'nativewind';
import { useEffect, useState } from 'react';
import { View, type ViewProps } from 'react-native';
import {
  KeyboardAvoidingView,
  KeyboardAwareScrollView,
  KeyboardStickyView,
  type KeyboardAwareScrollViewRef,
} from 'react-native-keyboard-controller';
import { LayoutAnimationConfig, useSharedValue } from 'react-native-reanimated';
import { SafeAreaView, useSafeAreaInsets, type Edge } from 'react-native-safe-area-context';

import { haptic } from '@/lib/haptics';

import { TOP_BAR_GAP } from './gutter';
import { KEYBOARD_CLEARANCE, liftedFooterHeight } from './keyboard-room';
import { makePullHoldController } from './pull-hold-controller';
import { PullIndicator } from './PullIndicator';
import { makeScrollRelay, type ScrollListener } from './scroll-relay';
import { useScrollEdge, type ScrollEdge } from './scroll-edge';
import { TopBarFrame } from './TopBarFrame';
import { useKeyboardTakeover } from './useKeyboardTakeover';
import { useSheetOwnsKeyboard } from './useSheetOwnsKeyboard';

// NativeWind only maps `contentContainerClassName` on RN's own scroll views; on
// this third-party one the prop would reach the native side as a raw string.
remapProps(KeyboardAwareScrollView, {
  className: 'style',
  contentContainerClassName: 'contentContainerStyle',
});

/** A scroll screen's content: never shorter than the page's frame (the keyboard's return). */
const FILLS_FRAME = { flexGrow: 1 } as const;

type Props = ViewProps & {
  scroll?: boolean;
  edges?: readonly Edge[];
  contentClassName?: string;
  /** A nested screen's top bar (`<TopBar>`), held FIXED above the content
   * (`TopBarFrame`). A tab screen passes none: its navigation is the docked bar
   * at the bottom, and its title row (`<TabHeader>`) is the first block of content. */
  header?: React.ReactNode;
  /** Sticky bottom slot (e.g. a Continue button) rendered outside the scroll. It
   * rides the keyboard, so a form's Save stays in reach while a field is typed in. */
  footer?: React.ReactNode;
  /** Scroll screens only: fires when a pull at the very top is let go once it
   * armed (`pull-hold.ts`), with its indicator ("Pull to search" → "Release to
   * search") over the top of the content meanwhile. A screen reader opens the
   * spotlight from the gear's Search action instead: keep both ways in. */
  onPullHold?: () => void;
  /** Static screens whose own list scrolls right under the top bar: the edge
   * that list reports to (`useScrollEdge`), so the bar's divider follows it. */
  scrollEdge?: ScrollEdge;
  /** Scroll screens only: the scroll view's handle, for a caller that scrolls it
   * (a tab's jump row). */
  scrollRef?: React.Ref<KeyboardAwareScrollViewRef>;
  /** Scroll screens only: told of every scroll after the screen's own handlers. */
  scrollListener?: ScrollListener;
  /** Scroll screens only: drawn over the top of the scroll view's frame,
   * outside the scroll view, so its layout is where it shows and a touch on it
   * is its own, even mid-fling (a tab's pinned jump row, `SectionJump.tsx`). */
  overlay?: React.ReactNode;
};

/**
 * Standard screen frame: safe-area aware, dark background, optional scroll +
 * keyboard handling. Use it as the outer wrapper for every screen.
 *
 * Keyboard behavior comes from react-native-keyboard-controller (identical on
 * iOS/Android, animated on the UI thread): scrollable screens auto-scroll the
 * focused input above the keyboard with `KEYBOARD_CLEARANCE` under it (its
 * hint, then the next field or the Save); fixed screens pad instead. The
 * footer rides the keyboard and both modes keep the field clear of it too.
 * The push and the return both run on the keyboard's own frames; a page the
 * lifter scrolls with the keyboard up is theirs until it has hidden
 * (`useKeyboardTakeover`).
 *
 * Nothing here moves on scroll: the top bar stays where it is (the hide-on-scroll
 * pill made every control in it a moving target), and only its divider follows
 * the content (`scroll-edge.ts`).
 */
export const Screen = ({
  scroll = false,
  edges = ['top', 'bottom'],
  className,
  contentClassName,
  header,
  footer,
  onPullHold,
  scrollEdge,
  scrollRef,
  scrollListener,
  overlay,
  children,
  ...rest
}: Props) => {
  const insets = useSafeAreaInsets();

  // The bar's divider: shown while content sits under the bar. A scroll screen
  // feeds it from its own scroll view; a static one, from the list it was given to.
  const own = useScrollEdge();
  const edge = scrollEdge ?? own;

  // Pull at the top: the controller (and its stable scroll handlers) is built
  // once; the fire handler is re-pointed in an effect, so a re-render changes
  // nothing the native scroll view is given. A light tap as it arms.
  const pullShown = useSharedValue(0);
  const pullArmed = useSharedValue(0);
  const [pull] = useState(() =>
    makePullHoldController(pullShown, pullArmed, edge.onScroll, () => haptic('tap')),
  );
  useEffect(() => {
    pull.configure(onPullHold);
  }, [pull, onPullHold]);
  // Unmounted mid-pull: its timers must not arm, buzz or fire for a screen gone.
  useEffect(() => pull.dispose, [pull]);
  // Dragged with the keyboard up, the page stays where the lifter leaves it
  // as the keyboard hides (`takenOver`).
  const takeover = useKeyboardTakeover();
  // A caller's listener hears every scroll after the pull, the divider and the takeover.
  const [relay] = useState(() =>
    makeScrollRelay(pull, { onScrollBeginDrag: takeover.onScrollBeginDrag }),
  );
  useEffect(() => {
    relay.configure(scrollListener);
  }, [relay, scrollListener]);

  // The footer's height over the keyboard once it has ridden up: a focused
  // field has to clear it as well as the keyboard.
  const padsBottom = edges.includes('bottom');
  const [footerHeight, setFooterHeight] = useState(0);
  const footerLift = footer ? liftedFooterHeight(footerHeight, insets.bottom, padsBottom) : 0;
  // Under an open sheet the keyboard is the sheet's: nothing here pads,
  // scrolls or lifts for it (`useSheetOwnsKeyboard`).
  const standBack = useSheetOwnsKeyboard();

  const scrolled = scroll ? (
    <KeyboardAwareScrollView
      ref={scrollRef}
      enabled={!standBack}
      bottomOffset={KEYBOARD_CLEARANCE + footerLift}
      // Room to scroll that far: the keyboard's own inset alone cannot lift the
      // LAST field of a page clear by more than the padding under it.
      extraKeyboardSpace={KEYBOARD_CLEARANCE}
      disableScrollOnKeyboardHide={takeover.held}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      // Android 12+'s stretch overscroll catches the next touch while it
      // relaxes: a sideways swipe on a strip right after a vertical drag went
      // to the page and the strip never moved. The pull at the top still opens:
      // it reads the drag events and the finger's own touches (`pull-hold.ts`).
      overScrollMode="never"
      // At least as tall as the page's frame. As the keyboard hides, the
      // scroll view closes the room it scrolled into past the content's end
      // by running that whole gap back over the keyboard's travel. On a page
      // shorter than its frame the gap also counted the empty frame under the
      // content, more than the push: the page fell back faster than the
      // keyboard and sat still before the keyboard had gone. Filled, the gap
      // is the push itself, and the return mirrors it frame for frame.
      contentContainerStyle={FILLS_FRAME}
      contentContainerClassName={contentClassName}
      onScroll={relay.onScroll}
      onScrollBeginDrag={relay.onScrollBeginDrag}
      onScrollEndDrag={relay.onScrollEndDrag}
      onMomentumScrollEnd={relay.onMomentumScrollEnd}
      // The finger's own touches, for a pull at the top the scroll view never
      // takes as a drag: they only listen (`pull-hold-controller.ts`).
      {...pull.touch}
      scrollEventThrottle={16}
    >
      {/* Under the bar, the room before the first block; it scrolls away. */}
      {header ? <View style={{ height: TOP_BAR_GAP }} /> : null}
      {children}
    </KeyboardAwareScrollView>
  ) : (
    // `automaticOffset`: the view finds where it really sits on screen. Without
    // it, it reads its layout relative to its parent — y 0 under the top bar —
    // and padded short by the bar and the status bar, so whatever sat at the
    // bottom (the workout screen's docked controls and rest timer) stayed
    // behind the keyboard. The offset is then purely additive: a positive one
    // raises the line the content pads to, the footer's top.
    <KeyboardAvoidingView
      enabled={!standBack}
      behavior="padding"
      automaticOffset
      keyboardVerticalOffset={footerLift}
      className="flex-1"
    >
      <View className={['flex-1', contentClassName ?? ''].join(' ')}>{children}</View>
    </KeyboardAvoidingView>
  );
  // A nested screen arrives by its push, which already fades it in: the blocks
  // that mount with it skip their own entrance (`FadeInUp`), or the page's body
  // would fade a second time, finishing after its bar. A block that mounts
  // later (a row just added) still fades in.
  const body = header ? (
    <LayoutAnimationConfig skipEntering>{scrolled}</LayoutAnimationConfig>
  ) : (
    scrolled
  );

  // Always clears the home indicator, whichever edges the screen asked for.
  // Open, it sits on the keyboard: `opened` tucks the home-indicator room
  // (the SafeAreaView's padding or the footer's own) behind the keyboard.
  const footerNode = footer ? (
    <KeyboardStickyView enabled={!standBack} offset={{ opened: insets.bottom }}>
      <View
        onLayout={(e) => setFooterHeight(e.nativeEvent.layout.height)}
        className="border-t border-ink-800 bg-ink-900 px-5 pt-3"
        style={{ paddingBottom: (padsBottom ? 0 : insets.bottom) + 16 }}
      >
        {footer}
      </View>
    </KeyboardStickyView>
  ) : null;

  return (
    <SafeAreaView
      edges={edges}
      className={['flex-1 bg-ink-900', className ?? ''].join(' ')}
      {...rest}
    >
      {header ? <TopBarFrame under={edge.under}>{header}</TopBarFrame> : null}
      <View className="flex-1">
        {body}
        {scroll ? overlay : null}
        {/* What the pull says, over the top of the content (a tab has no bar
            above it): nothing at rest. */}
        {onPullHold ? <PullIndicator shown={pullShown} armed={pullArmed} /> : null}
      </View>
      {footerNode}
    </SafeAreaView>
  );
};
