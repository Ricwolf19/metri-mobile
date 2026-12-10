import { beforeEach, describe, expect, it } from '@jest/globals';
import { screen } from '@testing-library/react-native';
import { processColor } from 'react-native';

import { settings } from '@/lib/storage';
import { renderWithProviders } from '@/test/render';
import { tokenHex } from '@/theme/tokens';

import { DayTotalsCard } from './DayTotalsCard';

const TOTALS = { kcal: 1640.4, proteinG: 120.2, carbsG: 150, fatG: 55.6, fiberG: 18 };
const TARGETS = { kcal: 2200, proteinG: 180, carbsG: 230, fatG: 70 };

/** The ring's arc, as react-native-svg hands it to the native view: the second circle (the
 * first is its track), its stroke a processed colour. */
const arcColor = () => {
  const circles = screen.container.queryAll((n) => n.type === 'RNSVGCircle');
  return (circles[1]?.props.stroke as { payload?: unknown } | undefined)?.payload;
};
const ink = (token: string) => processColor(tokenHex(token));

describe('DayTotalsCard', () => {
  beforeEach(() => settings.setLocale('en'));

  it('reads the day against the phase: the ring, what is left, each macro and fiber', async () => {
    await renderWithProviders(
      <DayTotalsCard totals={TOTALS} targets={TARGETS} tense="today" logged />,
    );
    expect(screen.getByText('1,640')).toBeTruthy();
    expect(screen.getByText('of 2,200 kcal')).toBeTruthy();
    expect(screen.getByText('560 kcal left')).toBeTruthy();
    expect(screen.getByLabelText('1,640 of 2,200 kcal eaten')).toBeTruthy();
    // Fiber's target follows the calories: 14 g per 1,000 kcal.
    expect(screen.getByText(/^18 \/ 31 g$/)).toBeTruthy();
    expect(screen.getByText(/^120 \/ 180 g$/)).toBeTruthy();
  });

  // Today is still being eaten: short of a target is not a deficiency yet.
  it('flags nothing short today, and keeps the ring in the brand', async () => {
    await renderWithProviders(
      <DayTotalsCard totals={TOTALS} targets={TARGETS} tense="today" logged />,
    );
    expect(screen.queryByText(/under/)).toBeNull();
    expect(arcColor()).toBe(ink('--brand'));
  });

  // Owner's call, 2026-12-10: over or under is coloured now, and said in words beside it.
  it('says how far over, in words and in the status colour', async () => {
    await renderWithProviders(
      <DayTotalsCard totals={{ ...TOTALS, kcal: 2450 }} targets={TARGETS} tense="today" logged />,
    );
    expect(screen.getByText('250 kcal over')).toBeTruthy();
    // 11 % over: caution.
    expect(screen.getByText('A bit over · 11%')).toBeTruthy();
    expect(arcColor()).toBe(ink('--status-caution'));
  });

  it('judges a day that is over: a deficiency and an excess, each in words', async () => {
    await renderWithProviders(
      <DayTotalsCard
        totals={{ kcal: 2210, proteinG: 120, carbsG: 330, fatG: 70, fiberG: 40 }}
        targets={TARGETS}
        tense="past"
        logged
      />,
    );
    // Calories on target: a ✓ in words, the ring green.
    expect(screen.getByText('On target')).toBeTruthy();
    expect(arcColor()).toBe(ink('--status-good'));
    // Protein a third short; carbs 43 % over.
    expect(screen.getAllByText('Well under')).toHaveLength(1);
    expect(screen.getAllByText('Well over')).toHaveLength(1);
    // Fat on its target, fiber past its floor: a ✓ each, spoken.
    expect(screen.getAllByLabelText('On target')).toHaveLength(2);
  });

  it('judges nothing on a past day with nothing logged, nor on a day ahead', async () => {
    const empty = { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0 };
    await renderWithProviders(
      <DayTotalsCard totals={empty} targets={TARGETS} tense="past" logged={false} />,
    );
    expect(screen.queryByText(/under|over|On target/)).toBeNull();
    await renderWithProviders(
      <DayTotalsCard totals={{ ...TOTALS, kcal: 4000 }} targets={TARGETS} tense="future" logged />,
    );
    expect(screen.queryByText(/A bit|Well/)).toBeNull();
    expect(arcColor()).toBe(ink('--brand'));
  });

  it('still shows the totals with no phase, and no target to read them against', async () => {
    await renderWithProviders(<DayTotalsCard totals={TOTALS} targets={null} tense="past" logged />);
    expect(screen.getByText('1,640')).toBeTruthy();
    expect(screen.getByText('kcal')).toBeTruthy();
    expect(screen.queryByText(/left|over/)).toBeNull();
    expect(screen.getByText(/^120 g$/)).toBeTruthy();
  });
});
