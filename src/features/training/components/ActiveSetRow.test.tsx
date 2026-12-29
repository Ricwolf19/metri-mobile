import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, screen } from '@testing-library/react-native';

import { settings } from '@/lib/storage';
import { renderWithProviders } from '@/test/render';

import type { LoadSummary } from '../load-summary';
import { rowPlanOf, type SetSuggestion } from '../set-suggestion';
import { ActiveSetRow } from './ActiveSetRow';

jest.mock('@/lib/haptics', () => ({ haptic: jest.fn() }));

const row = (extra: Partial<React.ComponentProps<typeof ActiveSetRow>> = {}) => (
  <ActiveSetRow
    label="SET 2"
    legend="12 REPS @ RIR 2"
    draft={{ weight: '', reps: '', effort: null }}
    unit="kg"
    onChange={jest.fn()}
    onConfirm={jest.fn()}
    onOpenLoad={jest.fn()}
    {...extra}
  />
);

const BAR: LoadSummary = {
  kit: 'Bar · 20 kg',
  action: 'sheet',
  hint: 'Opens the bar and its plates',
  detail: { label: 'Each side', value: '20 × 2 + 2.5 kg' },
};

const classOf = (el: { props: { className?: unknown } }) => String(el.props.className);

describe('ActiveSetRow', () => {
  beforeEach(() => settings.setLocale('en'));

  // The header names the target; a grey "0" or "12" in an empty field read as typed.
  it('leaves empty fields empty: no placeholder', async () => {
    await renderWithProviders(row());
    expect(screen.getByRole('button', { name: 'Weight (kg)' })).toBeTruthy();
    expect(screen.getByLabelText('Reps').props.placeholder).toBeUndefined();
  });

  // Owner's request (2026-12-28), reversing the one of 2026-12-21: the order logged rows read in.
  it('puts the weight field on the left and the reps on its right', async () => {
    await renderWithProviders(row());
    const order = screen.container.queryAll(() => true);
    const reps = order.indexOf(screen.getByLabelText('Reps'));
    const weight = order.indexOf(screen.getByRole('button', { name: 'Weight (kg)' }));
    expect(weight).toBeGreaterThanOrEqual(0);
    expect(weight).toBeLessThan(reps);
  });

  // Owner's call (2026-12-01): no keyboard in the row for the weight.
  it('opens the load sheet from the weight field, which takes no typing', async () => {
    const onOpenLoad = jest.fn();
    await renderWithProviders(
      row({ onOpenLoad, draft: { weight: '62.5', reps: '8', effort: null } }),
    );
    // No text field holds the weight; the reps' keeps its REPS box.
    expect(screen.queryByDisplayValue('62.5')).toBeNull();
    expect(screen.getByDisplayValue('8')).toBe(screen.getByLabelText('Reps'));
    expect(screen.getByText('reps')).toBeTruthy();
    const weight = screen.getByRole('button', { name: 'Weight: 62.5 kg' });
    expect(weight.props.accessibilityHint).toBe('Opens the plates and pins');
    await fireEvent.press(weight);
    expect(onOpenLoad).toHaveBeenCalledTimes(1);
  });

  it('says a typed weight opens the keyboard, and an optional one that it may stay empty', async () => {
    await renderWithProviders(row({ typed: true }));
    expect(screen.getByRole('button', { name: 'Weight (kg)' }).props.accessibilityHint).toBe(
      'Opens the keyboard to type it',
    );
    await renderWithProviders(
      row({ typed: true, weightHint: 'Optional. Leave it empty for body weight.' }),
    );
    expect(screen.getByRole('button', { name: 'Weight (kg)' }).props.accessibilityHint).toBe(
      'Optional. Leave it empty for body weight.',
    );
  });

  // The labelled Skip set between the data and the check cluttered the line
  // the thumb works on: a glyph in the header's corner, named with its set.
  it('skips from a glyph in the header, named with its set', async () => {
    const onSkip = jest.fn();
    await renderWithProviders(row({ onSkip, skipLabel: 'Skip set 2' }));
    expect(screen.queryByText('Skip set')).toBeNull();
    const skip = screen.getByRole('button', { name: 'Skip set 2' });
    // A 44 dp target (rem 14) that gives back its height to the header line.
    expect(classOf(skip)).toContain('h-11 w-11');
    await fireEvent.press(skip);
    expect(onSkip).toHaveBeenCalledTimes(1);
  });

  // A hold on the bare glyph was too small a target: a tap asks (the card's dialog).
  it('puts a correction’s delete where the live row keeps Skip set, beside its X', async () => {
    const onDelete = jest.fn();
    const onRemove = jest.fn();
    await renderWithProviders(
      row({
        onDelete,
        deleteLabel: 'Delete set 2',
        onRemove,
        removeLabel: 'Stop editing this set',
      }),
    );
    const del = screen.getByRole('button', { name: 'Delete set 2' });
    // The same corner glyph as Skip set and the X: one 44 dp target each.
    expect(classOf(del)).toContain('h-11 w-11');
    expect(classOf(screen.getByRole('button', { name: 'Stop editing this set' }))).toContain(
      'h-11 w-11',
    );
    await fireEvent.press(del);
    expect(onDelete).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByRole('button', { name: 'Stop editing this set' }));
    expect(onRemove).toHaveBeenCalledTimes(1);

    await renderWithProviders(row({ onSkip: jest.fn(), skipLabel: 'Skip set 2' }));
    expect(screen.queryByRole('button', { name: 'Delete set 2' })).toBeNull();
  });

  it('checks the set from a 44 dp button, never larger', async () => {
    const onConfirm = jest.fn();
    await renderWithProviders(row({ onConfirm }));
    const check = screen.getByRole('button', { name: 'Add set' });
    expect(classOf(check)).toContain('h-11 w-11');
    await fireEvent.press(check);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  describe('the load summary', () => {
    it('reads the kit as a labelled control and the plates on each side in words', async () => {
      const onOpenLoad = jest.fn();
      await renderWithProviders(row({ onOpenLoad, summary: BAR }));
      const kit = screen.getByRole('button', { name: 'Bar · 20 kg' });
      expect(kit.props.accessibilityHint).toBe('Opens the bar and its plates');
      expect(screen.getByText('Each side:', { exact: false })).toBeTruthy();
      expect(screen.getByText(/20 × 2 \+ 2\.5 kg/)).toBeTruthy();
      // None of the old arithmetic or jargon.
      expect(screen.queryByText(/BASE|2×\(/)).toBeNull();
      await fireEvent.press(kit);
      expect(onOpenLoad).toHaveBeenCalledTimes(1);
    });

    it('re-asks a machine how it is loaded from its kit', async () => {
      const onChangeKind = jest.fn();
      const onOpenLoad = jest.fn();
      await renderWithProviders(
        row({
          onChangeKind,
          onOpenLoad,
          summary: { kit: 'Sled · 40 kg', action: 'kind', hint: 'Tap to change', detail: null },
        }),
      );
      await fireEvent.press(screen.getByRole('button', { name: 'Sled · 40 kg' }));
      expect(onChangeKind).toHaveBeenCalledTimes(1);
      expect(onOpenLoad).not.toHaveBeenCalled();
    });

    it('names a kit that cannot change as a plain label', async () => {
      await renderWithProviders(
        row({ summary: { kit: 'Each dumbbell', action: null, hint: null, detail: null } }),
      );
      expect(screen.getByText('Each dumbbell')).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'Each dumbbell' })).toBeNull();
    });
  });

  // Another set is being corrected: this row waits, every control with it.
  it('takes no input while locked', async () => {
    await renderWithProviders(
      row({ locked: true, summary: BAR, onSkip: jest.fn(), skipLabel: 'Skip set 2' }),
    );
    for (const name of ['Weight (kg)', 'Bar · 20 kg', 'Skip set 2', 'Add set'])
      expect(screen.getByRole('button', { name }).props.accessibilityState?.disabled).toBe(true);
    expect(screen.getByLabelText('Reps').props.editable).toBe(false);
  });
});

describe('the suggestion line', () => {
  const plan = rowPlanOf({ sets: 4, reps: 8, rirMin: 2, rirMax: 2 });
  const hint = (suggestion: SetSuggestion, mode: 'rir' | 'simple' = 'rir') => ({
    suggestion,
    row: plan,
    mode,
  });
  type Hint = Extract<SetSuggestion, { kind: 'load' | 'reps' }>;
  const load = (over: Partial<Hint> = {}): Hint => ({
    kind: 'load',
    weightKg: 62.5,
    reps: 8,
    basis: 'today',
    fromSet: 1,
    rough: false,
    ...over,
  });
  const useButton = () => screen.queryByRole('button', { name: /Fills the set/ });

  it('reads the hint and where it comes from; Use fills the weight and the reps, never the effort', async () => {
    settings.setLocale('en');
    const onChange = jest.fn();
    await renderWithProviders(row({ onChange, suggestion: hint(load()) }));
    expect(screen.getByText('≈ 62.5 kg × 8 @ RIR 2 · from set 1 today')).toBeTruthy();
    const use = screen.getByRole('button', {
      name: 'Suggested: ≈ 62.5 kg × 8 @ RIR 2, from set 1 today. Fills the set.',
    });
    expect(screen.getByText('Use')).toBeTruthy();
    await fireEvent.press(use);
    expect(onChange).toHaveBeenCalledTimes(1);
    const [patch] = onChange.mock.calls[0] as [Record<string, unknown>];
    expect(patch).toEqual({ weight: '62.5', reps: '8', side: undefined });
    expect(Object.keys(patch)).not.toContain('effort');
  });

  it.each<[string, SetSuggestion, string]>([
    ['history', load({ basis: 'history', fromSet: null }), 'from your recent sessions'],
    ['as last time', load({ basis: 'asLastTime', fromSet: null }), 'as last time'],
    ['a same-weight cue', load({ basis: 'cue' }), 'same weight as set 1'],
    ['a rough estimate', load({ basis: 'history', rough: true }), 'rough estimate'],
  ])('names its basis: %s', async (_label, suggestion, basis) => {
    settings.setLocale('en');
    await renderWithProviders(row({ suggestion: hint(suggestion) }));
    expect(screen.getByText(`≈ 62.5 kg × 8 @ RIR 2 · ${basis}`)).toBeTruthy();
  });

  it('reads a simple session in bands, and body weight in reps', async () => {
    settings.setLocale('en');
    await renderWithProviders(row({ suggestion: hint(load(), 'simple') }));
    expect(screen.getByText('≈ 62.5 kg × 8 @ Hard · from set 1 today')).toBeTruthy();
    await renderWithProviders(
      row({ suggestion: hint(load({ kind: 'reps', weightKg: 0, reps: 9 })) }),
    );
    expect(screen.getByText('≈ 9 reps @ RIR 2 · from set 1 today')).toBeTruthy();
  });

  it.each<[string, SetSuggestion, RegExp]>([
    [
      'no history',
      { kind: 'firstTime', aboutReps: 11 },
      /^No history yet: start with a weight you could lift about 11 times$/,
    ],
    ['body weight, no history', { kind: 'firstTimeReps' }, /^No history yet: do the reps/],
    ['no max for a %1RM row', { kind: 'needsMax' }, /^No estimated max yet/],
    [
      'only old history',
      { kind: 'stale', at: new Date(2026, 5, 3).getTime(), weightKg: 80, reps: 8 },
      /^Last time .+: 80 kg × 8\. Start lighter\.$/,
    ],
  ])('says how to start, with nothing to fill: %s', async (_label, suggestion, text) => {
    settings.setLocale('en');
    await renderWithProviders(row({ suggestion: hint(suggestion) }));
    expect(screen.getByText(text)).toBeTruthy();
    expect(useButton()).toBeNull();
  });

  it('a row without one — a correction — has no line', async () => {
    settings.setLocale('en');
    await renderWithProviders(row({ onDelete: jest.fn(), deleteLabel: 'Delete set 2' }));
    expect(screen.queryByText(/≈/)).toBeNull();
    expect(useButton()).toBeNull();
  });
});
