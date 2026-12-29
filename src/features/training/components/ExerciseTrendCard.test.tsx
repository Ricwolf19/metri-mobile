import { beforeEach, describe, expect, it } from '@jest/globals';
import { screen } from '@testing-library/react-native';

import { settings } from '@/lib/storage';
import { renderWithProviders } from '@/test/render';

import type { ExerciseSessionPoint } from '../exercise-trend';
import { ExerciseTrendCard } from './ExerciseTrendCard';

const DAY = 24 * 60 * 60 * 1000;

const point = (i: number, topKg: number): ExerciseSessionPoint => ({
  logId: `log-${i}`,
  at: Date.UTC(2026, 10, 2) + i * 7 * DAY,
  topKg,
  e1rmKg: topKg * 1.2,
  volumeKg: topKg * 15,
  sets: [
    {
      weightKg: topKg,
      reps: 5,
      rir: 2,
      logged: true,
      open: false,
      n: 7,
      load: null,
      at: Date.UTC(2026, 10, 2) + i * 7 * DAY,
    },
  ],
  record: null,
  baseline: i < 2,
});

type Node = { props: { className?: unknown }; parent: Node | null };

/** The nearest block above `node` that draws a top hairline, as its class list. */
const hairlineAbove = (node: Node): string[] => {
  for (let at: Node | null = node; at; at = at.parent) {
    const classes = String(at.props.className ?? '').split(/\s+/);
    if (classes.includes('border-t')) return classes;
  }
  return [];
};

describe('ExerciseTrendCard', () => {
  beforeEach(() => settings.setLocale('en'));

  // The card is ink-800, and its parts were set apart by an ink-800 rule: the
  // card's own fill, so no line ever showed between the chart, the weeks, the
  // stats and the records (2026-12-03).
  it('sets its parts apart by a hairline that shows on the card', async () => {
    await renderWithProviders(
      <ExerciseTrendCard points={[point(0, 100), point(1, 102.5), point(2, 105)]} unit="kg" />,
    );
    for (const label of ['By week', 'Best set']) {
      const classes = hairlineAbove(screen.getByText(label) as unknown as Node);
      expect(classes).toContain('border-ink-700');
      expect(classes).not.toContain('border-ink-800');
    }
  });
});
