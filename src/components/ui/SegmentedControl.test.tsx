import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, screen } from '@testing-library/react-native';
import { ScrollView, StyleSheet } from 'react-native';

import type { IconProps } from '@/components/icons';
import { renderWithProviders } from '@/test/render';
import { tokenHex } from '@/theme/tokens';

import { SegmentedControl } from './SegmentedControl';

jest.mock('@/lib/haptics', () => ({ haptic: jest.fn() }));

type Host = { type: string; props: Record<string, unknown>; parent: Host | null };

// React Native's Jest ScrollView keeps its instance methods on the prototype.
const scrollTo = ScrollView.prototype.scrollTo as unknown as jest.Mock;

const segments = [
  { value: 'photo' as const, label: 'Photo' },
  { value: 'video' as const, label: 'Clip' },
];

const meals = [
  { value: 'all' as const, label: 'All' },
  { value: 'breakfast' as const, label: 'Breakfast' },
  { value: 'lunch' as const, label: 'Lunch' },
  { value: 'dinner' as const, label: 'Dinner' },
  { value: 'vegan' as const, label: 'Vegan' },
];

const flat = (style: unknown) =>
  (StyleSheet.flatten(style as never) ?? {}) as Record<string, unknown>;

const segment = (label: string) => screen.getByRole('radio', { name: label }) as unknown as Host;

/** The track: the rounded box every segment sits in, the one that dims. */
const trackOf = (label: string) => {
  let node = segment(label).parent;
  while (node && !String(node.props.className ?? '').includes('rounded-field')) node = node.parent;
  return node;
};

const all = (match: (node: Host) => boolean): Host[] =>
  screen.container.queryAll((n) => match(n as unknown as Host)) as unknown as Host[];

const layout = async (node: Host, width: number, x = 0) => {
  await fireEvent(node as never, 'layout', {
    nativeEvent: { layout: { x, y: 0, width, height: 40 } },
  });
};

/** What the device measures: the track's box, and the widest label in it. */
const measure = async (label: string, track: number, widest: number) => {
  await layout(trackOf(label) as Host, track);
  const [column] = all((n) => n.props.importantForAccessibility === 'no-hide-descendants');
  await layout(column, widest);
};

describe('SegmentedControl', () => {
  beforeEach(() => {
    scrollTo.mockClear();
  });

  // The progress camera crashed ("The specified child already has a parent")
  // when this track's dimming flipped in the same commit as the Retake/Use swap:
  // an opacity of 1 lets Fabric re-host the segments in the track's parent.
  it('keeps its track a view of its own whether dimmed or not', async () => {
    for (const disabled of [true, false]) {
      await renderWithProviders(
        <SegmentedControl
          segments={segments}
          value="photo"
          onChange={jest.fn()}
          disabled={disabled}
        />,
      );
      const track = trackOf('Photo');
      expect(track?.props.collapsable).toBe(false);
      expect(String(track?.props.className).split(' ').includes('opacity-40')).toBe(disabled);
      expect(trackOf('Clip')).toBe(track);
    }
  });

  // Owner's report, 2026-12-02: "Breakfast" was drawn smaller than its
  // neighbours, each label shrinking to fit its share on its own.
  it('draws every label at one size, never shrunk on its own', async () => {
    await renderWithProviders(
      <SegmentedControl segments={meals} value="all" onChange={jest.fn()} />,
    );
    const labels = all((n) => n.type === 'Text' && meals.some((m) => m.label === n.props.children));
    expect(labels.length).toBeGreaterThan(0);
    for (const label of labels) {
      expect(label.props.adjustsFontSizeToFit).toBeUndefined();
      expect(label.props.numberOfLines).toBe(1);
    }
  });

  it('splits the track equally while the widest label fits its share', async () => {
    await renderWithProviders(
      <SegmentedControl segments={segments} value="photo" onChange={jest.fn()} />,
    );
    await measure('Photo', 300, 80);
    expect(flat(segment('Photo').props.style)).toEqual({ flexGrow: 1, flexBasis: 0 });
    expect(flat(segment('Clip').props.style)).toEqual({ flexGrow: 1, flexBasis: 0 });
  });

  it('scrolls, each option at its own width, once a label outgrows its share', async () => {
    await renderWithProviders(
      <SegmentedControl segments={meals} value="all" onChange={jest.fn()} />,
    );
    // Five shares of 346 are 69 dp; "Breakfast" needs 76.
    await measure('All', 346 + 2 * 4.5, 76);
    expect(flat(segment('Breakfast').props.style)).toEqual({ flexGrow: 1 });
  });

  it('opens a scrolling track on the option already chosen', async () => {
    await renderWithProviders(
      <SegmentedControl segments={meals} value="vegan" onChange={jest.fn()} />,
    );
    await measure('All', 346 + 2 * 4.5, 76);
    await layout(segment('Vegan'), 80, 420);
    const [scroller] = all((n) => n.type === 'RCTScrollView');
    await layout(scroller, 353);
    await fireEvent(scroller as never, 'contentSizeChange', 700, 40);
    // Its centre, 3.5 dp of padding into the content, in the middle of the frame.
    expect(scrollTo).toHaveBeenLastCalledWith({ x: 3.5 + 420 + 40 - 353 / 2, animated: false });
  });

  it('picks an option and says which one is chosen', async () => {
    const onChange = jest.fn();
    await renderWithProviders(
      <SegmentedControl segments={meals} value="all" onChange={onChange} />,
    );
    await fireEvent.press(screen.getByRole('radio', { name: 'Dinner' }));
    expect(onChange).toHaveBeenCalledWith('dinner');
    expect(segment('All').props.accessibilityState).toEqual({ checked: true, disabled: false });
  });

  it('draws a glyph before a label when the option has one', async () => {
    const colors: string[] = [];
    const Glyph = ({ color }: IconProps) => {
      colors.push(String(color));
      return null;
    };
    await renderWithProviders(
      <SegmentedControl
        segments={[
          { value: 'a', label: 'With', icon: Glyph },
          { value: 'b', label: 'Without' },
        ]}
        value="a"
        onChange={jest.fn()}
      />,
    );
    // On the chosen segment's light pill, in its label's dark ink.
    expect(colors).toContain(tokenHex('--ink-900'));
  });
});
