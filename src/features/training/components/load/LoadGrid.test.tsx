import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, screen } from '@testing-library/react-native';
import { useState } from 'react';

import { settings } from '@/lib/storage';
import { renderWithProviders } from '@/test/render';

import { LoadGrid } from './LoadGrid';

// 2.5 … 75 kg: thirty dumbbells, six rows of five.
const RACK = Array.from({ length: 30 }, (_, i) => (i + 1) * 2.5);

/** The grid as the sheet holds it: the pick lives above it. */
const Picker = ({ loads = RACK, pick }: { loads?: number[]; pick: number | null }) => {
  const [selected, setSelected] = useState(pick);
  return <LoadGrid loads={loads} unit="kg" selected={selected} onSelect={setSelected} />;
};

const pill = (kg: number) => screen.queryByRole('button', { name: `${kg} kg` });

describe('LoadGrid', () => {
  beforeEach(() => {
    settings.setLocale('en');
  });

  // Owner's call, 2026-12-10: "Show more" was one more tap before the pick.
  it('lays every load out, long or short, with nothing to show more of', async () => {
    await renderWithProviders(<Picker pick={12} />);
    expect(pill(2.5)).toBeTruthy();
    expect(pill(75)).toBeTruthy();
    expect(screen.getByRole('button', { name: '32.5 kg', selected: true })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull();
    // One pill per load, none folded away.
    expect(screen.getAllByRole('button')).toHaveLength(RACK.length);
  });

  // Owner's call (2026-12-01): "tapping it again unselects it and leaves it empty".
  it('clears the pick when it is tapped again, and tells a screen reader it will', async () => {
    await renderWithProviders(<Picker loads={RACK.slice(0, 15)} pick={null} />);
    await fireEvent.press(screen.getByRole('button', { name: '20 kg' }));
    const picked = screen.getByRole('button', { name: '20 kg', selected: true });
    expect(picked.props.accessibilityHint).toBe('Tapping it again clears the pick');
    // Only the pick says it: a tap on any other pill picks that one.
    expect(screen.getByRole('button', { name: '25 kg' }).props.accessibilityHint).toBeUndefined();
    await fireEvent.press(picked);
    expect(screen.queryByRole('button', { selected: true })).toBeNull();
    expect(screen.getByRole('button', { name: '20 kg' }).props.accessibilityHint).toBeUndefined();
    // And picked again from empty.
    await fireEvent.press(screen.getByRole('button', { name: '20 kg' }));
    expect(screen.getByRole('button', { name: '20 kg', selected: true })).toBeTruthy();
  });

  it('hands the caller null for the pick tapped again', async () => {
    const onSelect = jest.fn<(index: number | null) => void>();
    await renderWithProviders(
      <LoadGrid loads={RACK.slice(0, 15)} unit="kg" selected={3} onSelect={onSelect} />,
    );
    await fireEvent.press(screen.getByRole('button', { name: '10 kg' }));
    expect(onSelect).toHaveBeenLastCalledWith(null);
    await fireEvent.press(screen.getByRole('button', { name: '12.5 kg' }));
    expect(onSelect).toHaveBeenLastCalledWith(4);
  });

  it('draws nothing with no loads to offer', async () => {
    await renderWithProviders(<Picker loads={[]} pick={null} />);
    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });
});
