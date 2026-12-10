import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, screen } from '@testing-library/react-native';
import { ScrollView, StyleSheet, Text } from 'react-native';

import { renderWithProviders } from '@/test/render';

import { FADE_SIZE } from './edge-fade';
import { SCREEN_GUTTER } from './gutter';
import { ScrollRow } from './ScrollRow';

type Host = { type: string; props: Record<string, unknown>; parent: Host | null };

let mockReduced = false;
// A followed item's glide: where it is headed (the mock lands at once).
const mockGlide = jest.fn();
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual<object>('react-native-reanimated/mock'),
  useReducedMotion: () => mockReduced,
  withTiming: (to: number) => {
    mockGlide(to);
    return to;
  },
}));

// React Native's Jest ScrollView keeps its instance methods on the prototype:
// one mock records every row's imperative scroll.
const scrollTo = ScrollView.prototype.scrollTo as unknown as jest.Mock;

const flat = (style: unknown) =>
  (StyleSheet.flatten(style as never) ?? {}) as Record<string, unknown>;

const scroller = (): Host => {
  const [hit] = screen.container.queryAll((n) => n.type === 'RCTScrollView');
  if (!hit) throw new Error('no scroll view rendered');
  return hit as unknown as Host;
};

/** What the native row reports: its frame (bleed included) and its content. */
const measure = async (frame: number, content: number) => {
  await fireEvent(scroller() as never, 'layout', {
    nativeEvent: { layout: { x: 0, y: 0, width: frame, height: 44 } },
  });
  await fireEvent(scroller() as never, 'contentSizeChange', content, 44);
};

const Row = (props: { bleed?: number; focusX?: number }) => (
  <ScrollRow {...props}>
    <Text>Chip</Text>
  </ScrollRow>
);

describe('ScrollRow bleed', () => {
  beforeEach(() => {
    scrollTo.mockClear();
    mockGlide.mockClear();
  });
  afterEach(() => {
    mockReduced = false;
  });

  // Clipped at its box's padding, a strip stopped 17.5 dp short of the screen's
  // edge and the fade left bare background beyond it.
  it('reaches through the gutter on both sides and hands the room back to the items', async () => {
    await renderWithProviders(<Row bleed={SCREEN_GUTTER} />);
    const frame = scroller();
    expect(flat(frame.parent?.props.style)).toEqual({ marginHorizontal: -SCREEN_GUTTER });
    expect(flat(frame.props.contentContainerStyle)).toEqual({ paddingHorizontal: SCREEN_GUTTER });
  });

  it('puts its fade at the reached edge, not at the padding line', async () => {
    await renderWithProviders(<Row bleed={SCREEN_GUTTER} />);
    await measure(400 + 2 * SCREEN_GUTTER, 900);
    const [fade] = screen.container.queryAll((n) => flat(n.props.style).right === 0);
    expect(fade).toBeDefined();
    expect(flat(fade.props.style).width).toBe(FADE_SIZE.row);
    // A sibling of the frame inside the widened box: its edge is the box's edge.
    expect(fade.parent).toBe(scroller().parent);
  });

  it('keeps a followed item centred, counting the gutter the items start after', async () => {
    await renderWithProviders(<Row bleed={SCREEN_GUTTER} focusX={300} />);
    await measure(435, 1000);
    // The item's centre sits at 17.5 + 300 in the content; the frame is 435 wide.
    expect(mockGlide).toHaveBeenLastCalledWith(17.5 + 300 - 435 / 2);
  });

  // Owner's report, 2026-12-10: the scroll view's own animated scroll counts as
  // momentum, and while momentum runs a React Native scroll view takes every
  // touch on its items — a jump row chip tapped as the row followed the page
  // only stopped the row. The glide is the row's own, a frame at a time.
  it('never asks the scroll view for an animated scroll', async () => {
    await renderWithProviders(<Row focusX={300} />);
    await measure(400, 1000);
    expect(mockGlide).toHaveBeenCalled();
    expect(scrollTo).not.toHaveBeenCalledWith(expect.objectContaining({ animated: true }));
  });

  // Following the focus is motion: under reduced motion the row jumps there.
  it('jumps to a followed item under reduced motion', async () => {
    mockReduced = true;
    await renderWithProviders(<Row focusX={300} />);
    await measure(400, 1000);
    expect(scrollTo).toHaveBeenLastCalledWith({ x: 100, animated: false });
  });

  it('leaves a row that spans no gutter exactly as it was', async () => {
    await renderWithProviders(<Row focusX={300} />);
    const frame = scroller();
    expect(flat(frame.parent?.props.style)).toEqual({});
    expect(flat(frame.props.contentContainerStyle)).toEqual({});
    await measure(400, 1000);
    expect(mockGlide).toHaveBeenLastCalledWith(100);
  });
});

describe('ScrollRow fill and centring', () => {
  beforeEach(() => {
    scrollTo.mockClear();
  });

  // A segmented track: its segments share the frame while they fit.
  it('stretches its row to the frame when told to fill', async () => {
    await renderWithProviders(
      <ScrollRow fill bleed={3.5}>
        <Text>Segment</Text>
      </ScrollRow>,
    );
    const frame = scroller();
    expect(flat(frame.props.contentContainerStyle)).toEqual({
      paddingHorizontal: 3.5,
      flexGrow: 1,
    });
    const [row] = screen.container.queryAll(
      (n) => flat(n.props.style).flexGrow === 1 && n.type === 'View',
    );
    expect(row).toBeDefined();
  });

  // A segmented track lays out fitted first and scrolls only once its labels
  // are measured: centring the fitted row spent the one shot on nothing.
  it('waits to centre an item until the row overflows its frame', async () => {
    await renderWithProviders(
      <ScrollRow centerX={500}>
        <Text>Chip</Text>
      </ScrollRow>,
    );
    await measure(400, 400);
    expect(scrollTo).not.toHaveBeenCalled();
    await measure(400, 900);
    expect(scrollTo).toHaveBeenLastCalledWith({ x: 500 - 400 / 2, animated: false });
  });
});

describe('ScrollRow fades', () => {
  /** The fade on one side, flattened; undefined while that side hides nothing. */
  const fade = (side: 'left' | 'right') => {
    const [hit] = screen.container.queryAll(
      (n) =>
        typeof n.type === 'string' &&
        flat(n.props.style).experimental_backgroundImage != null &&
        flat(n.props.style)[side] === 0,
    );
    return hit ? flat(hit.props.style) : undefined;
  };
  const scrollX = (x: number) =>
    fireEvent.scroll(scroller() as never, {
      nativeEvent: {
        contentOffset: { x, y: 0 },
        layoutMeasurement: { width: 400, height: 44 },
        contentSize: { width: 1000, height: 44 },
      },
    });

  // Owner's report: a strip's fade vanished the moment its end was reached.
  // It thins as the last chip comes into reach, in the render a scroll makes anyway.
  it('thins a fade as its end comes into reach and drops it once reached', async () => {
    await renderWithProviders(<Row />);
    await measure(400, 1000);
    expect(fade('left')).toBeUndefined();
    expect(fade('right')?.opacity).toBe(1);

    // Half a fade's depth (past the slack) short of the end.
    await scrollX(600 - 12 - FADE_SIZE.row / 2);
    expect(fade('right')?.opacity).toBeCloseTo(0.5);
    expect(fade('left')?.opacity).toBe(1);

    await scrollX(600);
    expect(fade('right')).toBeUndefined();
  });
});
