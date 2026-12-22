import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  AccessibilityInfo,
  ScrollView,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

export type CarouselPage = { key: string; node: ReactNode };

type Props = {
  pages: readonly CarouselPage[];
  /**
   * The side padding of the box the carousel spans (`gutter.ts`): a page runs
   * through it to the box's edge and keeps it inside, so the next card slides
   * in from the screen's edge rather than appearing at the padding line.
   */
  bleed?: number;
};

/** How long a page stays before the next one slides in. */
export const CAROUSEL_INTERVAL_MS = 7000;

/** Whether a screen reader is on, kept current as the setting changes. */
const useScreenReader = (): boolean => {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let alive = true;
    void AccessibilityInfo.isScreenReaderEnabled().then((value) => {
      if (alive) setOn(value);
    });
    const sub = AccessibilityInfo.addEventListener('screenReaderChanged', setOn);
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);
  return on;
};

/**
 * A row of cards, one page at a time, that moves on by itself every
 * `CAROUSEL_INTERVAL_MS` and can be swiped. It holds still while a finger is
 * on it, while its screen is out of focus, under reduced motion and under a
 * screen reader (moving content there is content the reader loses), and an
 * advance announces nothing: the pages are read where they sit. The dots under
 * it say where it is, in shape as well as colour (the current one is a bar).
 * Every page takes the tallest one's height, so paging never moves what sits
 * below it.
 */
export const Carousel = ({ pages, bleed = 0 }: Props) => {
  const ref = useRef<ScrollView>(null);
  // Until its own layout lands, the carousel spans the window less its bleed — the box it
  // is drawn in on Home. Started at 0, a page was `bleed * 2` wide on the first frame (and
  // the first after every remount: Home keys it by its cards), its content no width at all.
  const { width: windowWidth } = useWindowDimensions();
  const [measured, setMeasured] = useState<number | null>(null);
  const width = measured ?? Math.max(0, windowWidth - bleed * 2);
  const [index, setIndex] = useState(0);
  const [held, setHeld] = useState(false);
  const [focused, setFocused] = useState(false);
  const reduced = useReducedMotion();
  const screenReader = useScreenReader();

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );

  const count = pages.length;
  // A page that went away (a card dismissed, a nudge answered) leaves the scroll
  // view on its neighbour; the index follows rather than pointing past the end.
  const current = Math.min(index, Math.max(0, count - 1));
  const pageWidth = width + bleed * 2;
  const autoplay = count > 1 && pageWidth > 0 && focused && !held && !reduced && !screenReader;

  useEffect(() => {
    if (!autoplay) return;
    const timer = setTimeout(() => {
      const next = (current + 1) % count;
      ref.current?.scrollTo({ x: next * pageWidth, animated: true });
      setIndex(next);
    }, CAROUSEL_INTERVAL_MS);
    return () => clearTimeout(timer);
  }, [autoplay, current, count, pageWidth]);

  const settle = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (pageWidth > 0) setIndex(Math.round(e.nativeEvent.contentOffset.x / pageWidth));
  };
  const hold = () => setHeld(true);
  const release = () => setHeld(false);

  if (!count) return null;

  return (
    <View testID="carousel" onLayout={(e) => setMeasured(e.nativeEvent.layout.width)}>
      {pageWidth > 0 ? (
        <ScrollView
          ref={ref}
          testID="carousel-pages"
          horizontal
          pagingEnabled
          decelerationRate="fast"
          showsHorizontalScrollIndicator={false}
          // Android 12+'s stretch takes the next touch while it relaxes (AGENTS "No overscroll stretch").
          overScrollMode="never"
          style={{ marginHorizontal: -bleed }}
          onTouchStart={hold}
          onTouchEnd={release}
          onTouchCancel={release}
          onScrollBeginDrag={hold}
          onScrollEndDrag={release}
          onMomentumScrollEnd={settle}
        >
          {pages.map((page) => (
            <View
              key={page.key}
              testID="carousel-page"
              style={{ width: pageWidth, paddingHorizontal: bleed }}
            >
              {page.node}
            </View>
          ))}
        </ScrollView>
      ) : null}
      {count > 1 ? (
        // Where the carousel is, for the eye: a reader hears each page where it sits.
        <View
          className="mt-3 flex-row items-center justify-center gap-2"
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
        >
          {pages.map((page, i) => (
            <View
              key={page.key}
              testID={i === current ? 'carousel-dot-current' : 'carousel-dot'}
              className={[
                'h-2 rounded-full',
                i === current ? 'w-5 bg-brand' : 'w-2 bg-ink-500',
              ].join(' ')}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
};
