import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, screen } from '@testing-library/react-native';
import { useState } from 'react';
import { FlatList, ScrollView, StyleSheet } from 'react-native';

import { SCREEN_GUTTER } from '@/components/ui';
import { settings } from '@/lib/storage';
import { renderWithProviders } from '@/test/render';

import { SessionChipStrip, type SessionChip } from './SessionChipStrip';

jest.mock('@/lib/haptics', () => ({ haptic: jest.fn() }));
let mockReduced = false;
// The slide to the chip in view: where it is headed (the mock lands at once).
const mockGlide = jest.fn();
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual<object>('react-native-reanimated/mock'),
  useReducedMotion: () => mockReduced,
  withTiming: (to: number) => {
    mockGlide(to);
    return to;
  },
}));
const mockAnnounce = jest.fn();
jest.mock('@/lib/announce', () => ({ announce: (m: string) => mockAnnounce(m) }));
// The drag itself — lift, follow, the phantom slot, the drop — runs on the UI
// thread inside the library, out of Jest's reach (reanimated's mock has no
// animated ref to hand it). Here the list is the FlatList it wraps, so what is
// tested is the strip's own part: names, focus, the screen reader's moves and
// the order it shows.
/** What the strip last handed the list: its autoscroll settings are read below. */
const mockListProps: { current: Record<string, unknown> } = { current: {} };
jest.mock('react-native-reorderable-list', () => {
  const { createElement } = jest.requireActual<typeof import('react')>('react');
  const { FlatList } = jest.requireActual<typeof import('react-native')>('react-native');
  const List = (props: Record<string, unknown>) => {
    mockListProps.current = props;
    const {
      renderDropIndicator: _slot,
      onReorder: _reorder,
      onDragStart: _start,
      onIndexChange: _step,
      onDragEnd: _end,
      cellAnimations: _cell,
      shouldUpdateActiveItem: _active,
      autoscrollThreshold: _auto,
      autoscrollSpeedByDepth: _speed,
      onScroll: _scroll,
      ...rest
    } = props;
    return createElement(FlatList, rest as never);
  };
  return {
    __esModule: true,
    default: List,
    useReorderableDrag: () => () => undefined,
    useIsActive: () => false,
  };
});

const chip = (slotId: string, label: string, shortLabel: string): SessionChip => ({
  slotId,
  label,
  shortLabel,
  state: 'untouched',
  hasNote: false,
});

const CHIPS = [
  chip('a', '1. Barbell Bench Press', '1. BB Bench'),
  chip('b', '2. Incline Dumbbell Press', '2. Incl. DB Press'),
];

type StripProps = {
  focused: string | null;
  active?: SessionChip[];
  missed?: SessionChip[];
  onPress?: () => void;
  onReorder?: (ids: string[]) => void;
};

const Strip = ({
  focused,
  active = CHIPS,
  missed = [],
  onPress = jest.fn(),
  onReorder = jest.fn(),
}: StripProps) => (
  <SessionChipStrip
    active={active}
    missed={missed}
    focused={focused}
    onPress={onPress}
    onReorder={onReorder}
  />
);

/** The screen's side of the contract: a tap pages to the chip, so focus follows it. */
const Paging = () => {
  const [focused, setFocused] = useState<string | null>('a');
  return (
    <SessionChipStrip
      active={CHIPS}
      missed={[]}
      focused={focused}
      onPress={setFocused}
      onReorder={jest.fn()}
    />
  );
};

/** The strip's outer box: the nearest plain View around the scroll view. */
const stripBox = () => {
  const [frame] = screen.container.queryAll((n) => n.type === 'RCTScrollView');
  let node = frame.parent;
  while (node && node.type !== 'View') node = node.parent;
  return StyleSheet.flatten(node?.props.style) ?? {};
};

/** The strip's native scroll view. */
const scroller = () => {
  const [frame] = screen.container.queryAll((n) => n.type === 'RCTScrollView');
  if (!frame) throw new Error('no scroll view rendered');
  return frame;
};

/** The list cell around a chip: the view that reports the chip's width. */
const cellOf = (text: string) => {
  let node = screen.getByText(text).parent;
  while (node && !(node.type === 'View' && typeof node.props.onLayout === 'function')) {
    node = node.parent;
  }
  if (!node) throw new Error(`no cell around ${text}`);
  return node;
};

const layout = (width: number) => ({
  nativeEvent: { layout: { x: 0, y: 0, width, height: 44 } },
});

/** What the native strip reports: its frame, its content and each chip cell's width. */
const measure = async (frame: number, content: number, cells: Record<string, number>) => {
  await fireEvent(scroller(), 'layout', layout(frame));
  await fireEvent(scroller(), 'contentSizeChange', content, 44);
  for (const [text, width] of Object.entries(cells)) {
    await fireEvent(cellOf(text), 'layout', layout(width));
  }
};

/** The chips' spoken names, in the order the strip draws them. */
const spokenOrder = () =>
  screen.getAllByRole('button').map((b) => b.props.accessibilityLabel as string);

const actionsOf = (name: string) =>
  (
    (screen.getByRole('button', { name }).props.accessibilityActions ?? []) as { name: string }[]
  ).map((a) => a.name);

describe('SessionChipStrip', () => {
  beforeEach(() => {
    settings.setLocale('en');
    mockAnnounce.mockClear();
  });

  it('spells out the chip in view on a tap and shortens it on the next', async () => {
    const onPress = jest.fn();
    await renderWithProviders(<Strip focused="a" onPress={onPress} />);
    expect(screen.getByText('1. BB Bench')).toBeOnTheScreen();

    await fireEvent.press(screen.getByText('1. BB Bench'));
    expect(screen.getByText('1. Barbell Bench Press')).toBeOnTheScreen();
    expect(onPress).toHaveBeenCalledWith('a');

    await fireEvent.press(screen.getByText('1. Barbell Bench Press'));
    expect(screen.getByText('1. BB Bench')).toBeOnTheScreen();
  });

  it('only focuses a chip that is not in view: the name waits for the second tap', async () => {
    await renderWithProviders(<Paging />);

    await fireEvent.press(screen.getByText('2. Incl. DB Press'));
    expect(screen.getByText('2. Incl. DB Press')).toBeOnTheScreen();
    expect(screen.queryByText('2. Incline Dumbbell Press')).toBeNull();

    await fireEvent.press(screen.getByText('2. Incl. DB Press'));
    expect(screen.getByText('2. Incline Dumbbell Press')).toBeOnTheScreen();
  });

  it('shortens the spelled-out chip when a tap moves the focus', async () => {
    await renderWithProviders(<Paging />);
    await fireEvent.press(screen.getByText('1. BB Bench'));
    expect(screen.getByText('1. Barbell Bench Press')).toBeOnTheScreen();

    await fireEvent.press(screen.getByText('2. Incl. DB Press'));
    expect(screen.getByText('1. BB Bench')).toBeOnTheScreen();
    expect(screen.getByText('2. Incl. DB Press')).toBeOnTheScreen();
  });

  it('shortens it when the screen pages on by itself, and keeps it short on the way back', async () => {
    const { rerender } = await renderWithProviders(<Strip focused="a" />);
    await fireEvent.press(screen.getByText('1. BB Bench'));
    expect(screen.getByText('1. Barbell Bench Press')).toBeOnTheScreen();

    // A logged set pages to the next exercise.
    await rerender(<Strip focused="b" />);
    expect(screen.getByText('1. BB Bench')).toBeOnTheScreen();

    await rerender(<Strip focused="a" />);
    expect(screen.getByText('1. BB Bench')).toBeOnTheScreen();
  });

  it('always gives screen readers the full name', async () => {
    await renderWithProviders(<Strip focused="a" />);
    expect(screen.getByRole('button', { name: '1. Barbell Bench Press' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: '2. Incline Dumbbell Press' })).toBeOnTheScreen();
  });

  // Clipped at the screen's px-5, the chips stopped 17.5 dp short of its edge and
  // the fade left a band of bare background beyond them.
  // Owner's report, 2026-12-10: a chip dragged toward an end crawled, from a
  // zone too narrow to reach. The zone widened and the speed grows with the
  // finger's depth in it, from the plain step to several at the very edge.
  it('scrolls itself from a wide zone, faster the nearer the finger is to the end', async () => {
    await renderWithProviders(<Strip focused="a" />);
    const props = mockListProps.current;
    expect(props.autoscrollThreshold).toBeGreaterThanOrEqual(0.25);
    const speed = props.autoscrollSpeedByDepth as (depth: number) => number;
    expect(speed(0)).toBe(1);
    expect(speed(0.5)).toBeGreaterThan(1);
    expect(speed(1)).toBeGreaterThanOrEqual(4);
  });

  // The same class of bug as the jump row's (owner's report, 2026-12-10): the
  // list's own animated scroll counts as momentum on Android, and while
  // momentum runs a React Native scroll view takes every touch on its items —
  // a chip tapped as the strip slid to the one in view only stopped the strip.
  // The slide is the strip's own, a frame at a time on the UI thread.
  describe('following the chip in view', () => {
    const scrollToOffset = jest.spyOn(FlatList.prototype, 'scrollToOffset');
    const scrollTo = ScrollView.prototype.scrollTo as unknown as jest.Mock;
    const CELLS = { '1. BB Bench': 120, '2. Incl. DB Press': 150 };

    beforeEach(() => {
      mockReduced = false;
      mockGlide.mockClear();
      scrollToOffset.mockClear();
      scrollTo.mockClear();
    });

    it('glides to it, never asking the list for an animated scroll', async () => {
      const { rerender } = await renderWithProviders(<Strip focused="a" />);
      await measure(200, 600, CELLS);
      await rerender(<Strip focused="b" />);
      // The second chip's centre sits past the gutter and the first chip.
      expect(mockGlide).toHaveBeenLastCalledWith(SCREEN_GUTTER + 120 + 150 / 2 - 200 / 2);
      expect(scrollToOffset).not.toHaveBeenCalledWith(expect.objectContaining({ animated: true }));
      expect(scrollTo).not.toHaveBeenCalledWith(expect.objectContaining({ animated: true }));
    });

    // Following the focus is motion: under reduced motion the strip jumps there.
    it('jumps to it under reduced motion', async () => {
      mockReduced = true;
      const { rerender } = await renderWithProviders(<Strip focused="a" />);
      await measure(200, 600, CELLS);
      await rerender(<Strip focused="b" />);
      expect(scrollToOffset).toHaveBeenLastCalledWith({
        offset: SCREEN_GUTTER + 120 + 150 / 2 - 200 / 2,
        animated: false,
      });
      expect(mockGlide).not.toHaveBeenCalled();
    });

    // A finger on the strip takes it back from a glide.
    it('hands the strip back to a drag', async () => {
      await renderWithProviders(<Strip focused="a" />);
      expect(typeof scroller().props.onScrollBeginDrag).toBe('function');
    });
  });

  it("runs out to the screen's edges, through its padding", async () => {
    await renderWithProviders(<Strip focused="a" />);
    expect(stripBox()).toEqual({ marginHorizontal: -SCREEN_GUTTER });
  });

  // The hold → arrows → "tap to place" flow is gone (owner's call, 2026-12-03):
  // a drag cannot be done with a screen reader, so each chip still in play
  // carries the moves as named actions.
  describe('screen reader moves', () => {
    const THREE = [...CHIPS, chip('c', '3. Cable Fly', '3. Cable Fly')];

    it('offers only the moves a chip can make', async () => {
      await renderWithProviders(<Strip focused="a" active={THREE} />);
      expect(actionsOf('1. Barbell Bench Press')).toEqual(['moveLater']);
      expect(actionsOf('2. Incline Dumbbell Press')).toEqual(['moveEarlier', 'moveLater']);
      expect(actionsOf('3. Cable Fly')).toEqual(['moveEarlier']);
    });

    it('never offers a move to a missed exercise', async () => {
      const missed = [{ ...chip('m', '4. Dips', '4. Dips'), state: 'missed' as const }];
      await renderWithProviders(<Strip focused="a" active={THREE} missed={missed} />);
      expect(actionsOf('4. Dips, missed')).toEqual([]);
    });

    it('moves a chip one place, hands the new order over and says where it landed', async () => {
      const onReorder = jest.fn();
      await renderWithProviders(<Strip focused="a" active={THREE} onReorder={onReorder} />);

      await fireEvent(
        screen.getByRole('button', { name: '2. Incline Dumbbell Press' }),
        'accessibilityAction',
        { nativeEvent: { actionName: 'moveEarlier' } },
      );
      expect(onReorder).toHaveBeenCalledWith(['b', 'a', 'c']);
      expect(mockAnnounce).toHaveBeenCalledWith('Exercise 1 of 3');

      await fireEvent(
        screen.getByRole('button', { name: '1. Barbell Bench Press' }),
        'accessibilityAction',
        { nativeEvent: { actionName: 'moveLater' } },
      );
      // Read on the order as dropped, before the screen's live order caught up.
      expect(onReorder).toHaveBeenLastCalledWith(['b', 'c', 'a']);
    });

    // Between the drop and the live query's answer the chip used to jump back to
    // its old place for a frame.
    it('shows the dropped order until the live order catches up, then follows it', async () => {
      const { rerender } = await renderWithProviders(<Strip focused="a" active={THREE} />);
      await fireEvent(screen.getByRole('button', { name: '3. Cable Fly' }), 'accessibilityAction', {
        nativeEvent: { actionName: 'moveEarlier' },
      });
      expect(spokenOrder()).toEqual([
        '1. Barbell Bench Press',
        '3. Cable Fly',
        '2. Incline Dumbbell Press',
      ]);

      // The live order arrives as dropped…
      const [a, b, c] = THREE;
      await rerender(<Strip focused="a" active={[a, c, b]} />);
      expect(spokenOrder()).toEqual([
        '1. Barbell Bench Press',
        '3. Cable Fly',
        '2. Incline Dumbbell Press',
      ]);

      // …and any later change of it wins.
      await rerender(<Strip focused="a" active={[c, a, b]} />);
      expect(spokenOrder()).toEqual([
        '3. Cable Fly',
        '1. Barbell Bench Press',
        '2. Incline Dumbbell Press',
      ]);
    });
  });
});
