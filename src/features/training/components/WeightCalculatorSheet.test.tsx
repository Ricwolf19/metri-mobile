import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react-native';
import type { ComponentProps } from 'react';
import { TextInput } from 'react-native';

import { settings } from '@/lib/storage';
import { renderWithProviders } from '@/test/render';

import { dumbbellRack } from '../dumbbell-rack';
import { WeightCalculatorSheet } from './WeightCalculatorSheet';

// The sheet's surface (a Modal driven by gestures and the keyboard) is not under
// test here, only the form inside it, the header's X and ✓ it fills — and the
// stops it asks of the surface.
const mockSheetProps = jest.fn<(props: { snapPoints?: string[]; openFull?: boolean }) => void>();
jest.mock('@/components/ui/Sheet', () => {
  const stub = jest.requireActual<typeof import('@/test/sheet-stub')>('@/test/sheet-stub');
  return {
    ...stub,
    Sheet: (props: Parameters<typeof stub.Sheet>[0]) => {
      mockSheetProps(props);
      return stub.Sheet(props);
    },
  };
});
jest.mock('@/components/ui/SheetForm', () => jest.requireActual('@/test/sheet-stub'));
// The form reports failures through telemetry, whose Sentry import starts a
// timer at load that keeps the Jest worker alive after the run.
jest.mock('@/lib/telemetry', () => ({ captureError: jest.fn() }));

type Props = ComponentProps<typeof WeightCalculatorSheet>;
type Apply = Parameters<Props['onApply']>[0];

/**
 * Watches the fields the sheet focuses as it opens (its focus waits a beat for
 * the Modal's window); the function it returns waits that beat out and names
 * them by their labels. Start it BEFORE the sheet opens: under a loaded run the
 * render alone outlasted the beat, and a spy set up after it saw no focus.
 */
const watchFocus = () => {
  const focus = jest.spyOn(TextInput.prototype as unknown as { focus: () => void }, 'focus');
  focus.mockClear();
  return async (): Promise<string[]> => {
    await act(() => new Promise((resolve) => setTimeout(resolve, 300)));
    const named = (focus.mock.contexts as { props: { accessibilityLabel?: string } }[]).map(
      (field) => field.props.accessibilityLabel ?? '',
    );
    focus.mockRestore();
    return named;
  };
};

const open = async (props: Partial<Props> = {}) => {
  const onApply = jest.fn<(result: Apply) => void>();
  const onClose = jest.fn();
  const view = await renderWithProviders(
    <WeightCalculatorSheet
      visible
      onClose={onClose}
      unit="kg"
      initialWeight="20"
      initialLoad={null}
      equipment="dumbbell"
      hands={2}
      onApply={onApply}
      {...props}
    />,
  );
  return { onApply, onClose, ...view };
};

describe('WeightCalculatorSheet', () => {
  beforeEach(() => {
    settings.setLocale('en');
    settings.setDumbbellRack('kg', null);
  });
  afterEach(async () => {
    await cleanup();
  });

  // Owner's call, 2026-12-03: the weight sheet holds a lot, and showed it in a
  // sheet with the screen behind above it. It rises as a screen of its own
  // (the whole screen once its content runs past half), half on its chevron.
  it('asks for a half stop and the full screen, rising full when it holds more than half', async () => {
    await open();
    expect(mockSheetProps).toHaveBeenLastCalledWith(
      expect.objectContaining({ snapPoints: ['50%', '100%'], openFull: true }),
    );
  });

  // The sheet used to sum both hands ("Total lifted 40 kg") and ask how many
  // hands held one: the number is ONE dumbbell, and so is what it shows.
  it('presents the dumbbell itself, never a doubled total, and asks nothing about hands', async () => {
    await open();
    expect(screen.getByText('Weight per dumbbell')).toBeTruthy();
    expect(screen.getByText('Each dumbbell')).toBeTruthy();
    expect(screen.getByText('20 kg')).toBeTruthy();
    expect(screen.getByText('= 44.1 lb')).toBeTruthy();
    expect(screen.queryByText('40 kg')).toBeNull();
    expect(screen.queryByText(/hand/i)).toBeNull();
  });

  it("applies one dumbbell counted by the exercise's hands", async () => {
    const { onApply } = await open();
    await fireEvent.press(screen.getByRole('button', { name: '22.5 kg' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Apply' }));
    const load = { kind: 'dumbbell', perHandKg: 22.5, hands: 2 };
    await waitFor(() =>
      expect(onApply).toHaveBeenCalledWith({ row: { weightText: '22.5', load }, save: load }),
    );
  });

  it('names a single dumbbell as one, and logs it once', async () => {
    const { onApply } = await open({ hands: 1 });
    expect(screen.getByText('One dumbbell')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: '25 kg' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Apply' }));
    const load = { kind: 'dumbbell', perHandKg: 25, hands: 1 };
    await waitFor(() =>
      expect(onApply).toHaveBeenCalledWith({ row: { weightText: '25', load }, save: load }),
    );
  });

  // Owner's call, 2026-12-10: cut the taps from opening to a chosen load —
  // Cancel and Apply in the header, every load laid out, the base at the bottom.
  describe('the fewest taps', () => {
    it('applies from the header in two taps: the dumbbell, then the ✓', async () => {
      const { onApply, onClose } = await open();
      // The header is the sheet's own: its title, the X as the Cancel, the ✓ as the Apply.
      expect(screen.getByText('Weight per dumbbell')).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Cancel' })).toBeTruthy();
      await fireEvent.press(screen.getByRole('button', { name: '30 kg' }));
      await fireEvent.press(screen.getByRole('button', { name: 'Apply' }));
      const load = { kind: 'dumbbell', perHandKg: 30, hands: 2 };
      await waitFor(() =>
        expect(onApply).toHaveBeenCalledWith({ row: { weightText: '30', load }, save: load }),
      );
      expect(onClose).toHaveBeenCalled();
    });

    it('lays every dumbbell on the rack out, with nothing to show more of', async () => {
      await open();
      expect(screen.getByRole('button', { name: '2.5 kg' })).toBeTruthy();
      expect(screen.getByRole('button', { name: '100 kg' })).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull();
    });

    it('lays every pin out, and the stack it comes from under them', async () => {
      const stack = { kind: 'machine' as const, baseKg: 5, incrementKg: 5, steps: 3 };
      await open({ equipment: 'cable', initialLoad: stack });
      expect(screen.getByRole('button', { name: '20 kg', selected: true })).toBeTruthy();
      expect(screen.getByRole('button', { name: '150 kg' })).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull();
      // The pins first, the machine's base and plate after the last of them.
      const order = screen
        .getAllByText(/^(Pick the load|Base weight|Per pin)$/, { includeHiddenElements: true })
        .map((node) => node.props.children);
      expect(order).toEqual(['Pick the load', 'Base weight', 'Per pin']);
    });

    it('puts the bar under the plates, the total and the exact weight above them', async () => {
      await open({ equipment: 'barbell', initialWeight: '60' });
      const order = screen
        .getAllByText(/^(Total|Exact weight|Plates \(one side\) · kg|Bar)$/, {
          includeHiddenElements: true,
        })
        .map((node) => node.props.children);
      expect(order).toEqual(['Total', 'Exact weight', 'Plates (one side) · kg', 'Bar']);
    });
  });

  it('adds an odd dumbbell to the rack at once and picks it, kept even when cancelled', async () => {
    const { onApply, onClose } = await open();
    await fireEvent.press(screen.getByRole('button', { name: 'Add a dumbbell' }));
    await fireEvent.changeText(screen.getByLabelText('New dumbbell'), '13');
    await fireEvent.press(screen.getByRole('button', { name: 'Add' }));
    expect(dumbbellRack('kg').extras).toEqual([13]);
    expect(screen.getByRole('button', { name: '13 kg', selected: true })).toBeTruthy();
    // The summary follows the pick (13 kg = 28.7 lb).
    expect(screen.getByText('= 28.7 lb')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalled();
    expect(onApply).not.toHaveBeenCalled();
    expect(dumbbellRack('kg').extras).toEqual([13]);
  });

  describe('exact weight', () => {
    // The owner's call: "in some cases it's better to enter the exact weight".
    it('offers a labelled field above the dumbbells, unfocused and with no placeholder', async () => {
      const focused = watchFocus();
      await open();
      const field = screen.getByLabelText('Exact weight per dumbbell');
      expect(field.props.placeholder).toBeUndefined();
      expect(await focused()).toEqual([]);
      expect(field.props.value).toBe('');
      // It reads apart from "Add a dumbbell", which keeps one with the rack.
      expect(screen.getByText(/For this set only — it is not added to the rack/)).toBeTruthy();
    });

    it('logs a dumbbell as typed, to the cent, and never adds it to the rack', async () => {
      const { onApply } = await open();
      expect(screen.getByRole('button', { name: '20 kg', selected: true })).toBeTruthy();
      await fireEvent.changeText(screen.getByLabelText('Exact weight per dumbbell'), '13.37');
      // Typing clears the pick: the sheet never holds two weights.
      expect(screen.getByRole('button', { name: '20 kg', selected: false })).toBeTruthy();
      expect(screen.getByText('13.37 kg')).toBeTruthy();
      await fireEvent.press(screen.getByRole('button', { name: 'Apply' }));
      const load = { kind: 'dumbbell', perHandKg: 13.37, hands: 2 };
      await waitFor(() =>
        expect(onApply).toHaveBeenCalledWith({ row: { weightText: '13.37', load }, save: load }),
      );
      expect(dumbbellRack('kg').extras ?? []).toEqual([]);
    });

    it('clears the typed weight when a dumbbell is picked after it', async () => {
      const { onApply } = await open();
      const field = () => screen.getByLabelText('Exact weight per dumbbell');
      await fireEvent.changeText(field(), '13.37');
      await fireEvent.press(screen.getByRole('button', { name: '22.5 kg' }));
      expect(field().props.value).toBe('');
      await fireEvent.press(screen.getByRole('button', { name: 'Apply' }));
      const load = { kind: 'dumbbell', perHandKg: 22.5, hands: 2 };
      await waitFor(() =>
        expect(onApply).toHaveBeenCalledWith({ row: { weightText: '22.5', load }, save: load }),
      );
    });

    it('stops at the heaviest dumbbell a rack holds', async () => {
      await open();
      await fireEvent.changeText(screen.getByLabelText('Exact weight per dumbbell'), '150');
      expect(screen.getByLabelText('Exact weight per dumbbell').props.value).toBe('100');
    });

    it('keeps a stack total on its pin, and a plain total between pins', async () => {
      const stack = { kind: 'machine' as const, baseKg: 5, incrementKg: 5, steps: 3 };
      const first = await open({ equipment: 'cable', initialLoad: stack });
      const field = () => screen.getByLabelText('Exact weight');
      expect(screen.getByText(/On a pin it keeps the pin/)).toBeTruthy();
      await fireEvent.changeText(field(), '22.5');
      expect(screen.getByRole('button', { name: '20 kg', selected: false })).toBeTruthy();
      await fireEvent.press(screen.getByRole('button', { name: 'Apply' }));
      await waitFor(() =>
        expect(first.onApply).toHaveBeenCalledWith({
          row: { weightText: '22.5', load: null },
          save: { ...stack, steps: 0 },
        }),
      );
      await first.unmount();

      const second = await open({ equipment: 'cable', initialLoad: stack });
      await fireEvent.changeText(field(), '25');
      await fireEvent.press(screen.getByRole('button', { name: 'Apply' }));
      const pin = { ...stack, steps: 4 };
      await waitFor(() =>
        expect(second.onApply).toHaveBeenCalledWith({
          row: { weightText: '25', load: pin },
          save: pin,
        }),
      );
    });

    it('keeps plates only when the rack can build the total', async () => {
      const plates = { kind: 'barbell' as const, barKg: 20, platesKg: [20] };
      const first = await open({ equipment: 'barbell', initialWeight: '60', initialLoad: plates });
      const field = () => screen.getByLabelText('Exact weight');
      expect(screen.getByText(/The plates are kept only when the rack can make it/)).toBeTruthy();
      await fireEvent.changeText(field(), '101.3');
      await fireEvent.press(screen.getByRole('button', { name: 'Apply' }));
      await waitFor(() =>
        expect(first.onApply).toHaveBeenCalledWith({
          row: { weightText: '101.3', load: null },
          // The bar is still remembered for the exercise.
          save: { kind: 'barbell', barKg: 20, platesKg: [] },
        }),
      );
      await first.unmount();

      const second = await open({ equipment: 'barbell', initialWeight: '60', initialLoad: plates });
      await fireEvent.changeText(field(), '100');
      await fireEvent.press(screen.getByRole('button', { name: 'Apply' }));
      const built = { kind: 'barbell', barKg: 20, platesKg: [25, 15] };
      await waitFor(() =>
        expect(second.onApply).toHaveBeenCalledWith({
          row: { weightText: '100', load: built },
          save: built,
        }),
      );
    });

    it('gives the number back to the plates the moment one is loaded', async () => {
      await open({ equipment: 'barbell', initialWeight: '60', initialLoad: null });
      await fireEvent.changeText(screen.getByLabelText('Exact weight'), '101.3');
      await fireEvent.press(screen.getAllByRole('button', { name: 'Add one 10 kg plate' })[0]);
      expect(screen.getByLabelText('Exact weight').props.value).toBe('');
      // The bar plus one 10 a side.
      expect(screen.getByText('40 kg')).toBeTruthy();
    });
  });

  // Owner's call (2026-12-01): the row's weight field opens this sheet in every
  // mode and never raises a keyboard itself, so where the number is typed the
  // sheet opens on it, keyboard up, with the plates under it.
  describe('a typed number', () => {
    const field = () => screen.getByLabelText('Exact weight');

    it('opens on the added weight, focused, with the plates under it', async () => {
      const focused = watchFocus();
      await open({ equipment: 'bodyweight', initialWeight: '' });
      // The title, and the readout's label: what the number is.
      expect(screen.getAllByText('Added weight')).toHaveLength(2);
      expect(screen.getByText(/What you add to your body weight/)).toBeTruthy();
      expect(field().props.selectTextOnFocus).toBe(true);
      expect(await focused()).toEqual(['Exact weight']);
      expect(screen.getByText('Plates · kg')).toBeTruthy();
      // Nothing to choose here: the field's hint says it all.
      expect(screen.queryByText(/Pick how the exercise is loaded/)).toBeNull();
    });

    it('shows the plates of what is typed, and a plate tap writes their sum', async () => {
      const { onApply } = await open({ equipment: 'bodyweight', initialWeight: '' });
      await fireEvent.changeText(field(), '45');
      expect(
        screen.getByRole('button', { name: 'Add one 25 kg plate', value: { text: '1 loaded' } }),
      ).toBeTruthy();
      expect(
        screen.getByRole('button', { name: 'Add one 20 kg plate', value: { text: '1 loaded' } }),
      ).toBeTruthy();
      await fireEvent.press(screen.getByRole('button', { name: 'Add one 2.5 kg plate' }));
      expect(field().props.value).toBe('47.5');
      await fireEvent.press(screen.getByRole('button', { name: 'Remove one 25 kg plate' }));
      expect(field().props.value).toBe('22.5');
      await fireEvent.press(screen.getByRole('button', { name: 'Apply' }));
      await waitFor(() =>
        expect(onApply).toHaveBeenCalledWith({
          row: { weightText: '22.5', load: null },
          save: null,
        }),
      );
    });

    it('opens on the row’s number with its plates, and empties with the last one off', async () => {
      await open({ equipment: 'bodyweight', initialWeight: '20' });
      expect(field().props.value).toBe('20');
      await fireEvent.press(screen.getByRole('button', { name: 'Remove one 20 kg plate' }));
      expect(field().props.value).toBe('');
    });

    // A number no plates make has no picture: a plate starts the count over.
    it('starts over from the plates after a number they cannot make', async () => {
      // A kit nobody named: the card opens it on the plain number its row holds.
      const focused = watchFocus();
      await open({ equipment: 'other', initialWeight: '', preferMode: 'none' });
      expect(screen.getByText('Total weight')).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Just a number', selected: true })).toBeTruthy();
      expect(await focused()).toEqual(['Exact weight']);
      await fireEvent.changeText(field(), '13.37');
      expect(screen.queryAllByRole('button', { name: /^Remove one/ })).toHaveLength(0);
      await fireEvent.press(screen.getByRole('button', { name: 'Add one 5 kg plate' }));
      expect(field().props.value).toBe('5');
    });

    it('applies from the keyboard, in machine text whatever the separator typed', async () => {
      settings.setNumberFormat('point-comma');
      const { onApply, onClose } = await open({ equipment: 'bodyweight', initialWeight: '' });
      await fireEvent.changeText(field(), '12,5');
      await fireEvent(field(), 'submitEditing');
      await waitFor(() =>
        expect(onApply).toHaveBeenCalledWith({
          row: { weightText: '12.5', load: null },
          save: null,
        }),
      );
      expect(onClose).toHaveBeenCalled();
      settings.setNumberFormat('system');
    });

    it('takes a band’s rating with no plates', async () => {
      const focused = watchFocus();
      await open({ equipment: 'band', initialWeight: '' });
      expect(screen.getAllByText('Band weight')).toHaveLength(2);
      expect(screen.getByText("Optional — the band's rated weight, if you know it")).toBeTruthy();
      expect(await focused()).toEqual(['Exact weight']);
      expect(screen.queryByText('Plates · kg')).toBeNull();
      expect(screen.queryAllByRole('button', { name: /^Add one/ })).toHaveLength(0);
    });

    it('types a kettlebell over the rack, and a pick writes into the field', async () => {
      const focused = watchFocus();
      const { onApply } = await open({ equipment: 'kettlebell', hands: 1, initialWeight: '16' });
      expect(field().props.value).toBe('16');
      expect(await focused()).toEqual(['Exact weight']);
      await fireEvent.press(screen.getByRole('button', { name: '20 kg' }));
      expect(field().props.value).toBe('20');
      await fireEvent.changeText(field(), '24');
      await fireEvent.press(screen.getByRole('button', { name: 'Apply' }));
      const load = { kind: 'dumbbell', perHandKg: 24, hands: 1 };
      await waitFor(() =>
        expect(onApply).toHaveBeenCalledWith({ row: { weightText: '24', load }, save: load }),
      );
    });

    it('never raises the keyboard where the load is picked', async () => {
      const focused = watchFocus();
      await open({ equipment: 'barbell', initialWeight: '60' });
      expect(await focused()).toEqual([]);
    });
  });

  it('drops the pick with the odd dumbbell it was, so Apply cannot log one the rack lost', async () => {
    await open();
    await fireEvent.press(screen.getByRole('button', { name: 'Add a dumbbell' }));
    await fireEvent.changeText(screen.getByLabelText('New dumbbell'), '13');
    await fireEvent.press(screen.getByRole('button', { name: 'Add' }));
    expect(screen.getByRole('button', { name: '13 kg', selected: true })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Remove the 13 kg dumbbell' }));
    expect(dumbbellRack('kg').extras ?? []).toEqual([]);
    expect(screen.getByRole('button', { name: 'Apply' })).toBeDisabled();
  });

  // Owner's call (2026-12-01): "tapping it again unselects it and leaves it empty".
  describe('a pick tapped again', () => {
    it('leaves no dumbbell picked, and Apply waits for one', async () => {
      const { onApply } = await open();
      await fireEvent.press(screen.getByRole('button', { name: '20 kg', selected: true }));
      expect(screen.getByRole('button', { name: '20 kg', selected: false })).toBeTruthy();
      expect(screen.getByText('Pick one dumbbell off the rack.')).toBeTruthy();
      expect(screen.getByText('0 kg')).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Apply' })).toBeDisabled();
      // The empty pick takes an exact weight like any other: the last one touched wins.
      await fireEvent.changeText(screen.getByLabelText('Exact weight per dumbbell'), '21');
      await fireEvent.press(screen.getByRole('button', { name: 'Apply' }));
      const load = { kind: 'dumbbell', perHandKg: 21, hands: 2 };
      await waitFor(() =>
        expect(onApply).toHaveBeenCalledWith({ row: { weightText: '21', load }, save: load }),
      );
    });

    it('lets go of a pin: the stack is saved and the row left as it was', async () => {
      const stack = { kind: 'machine' as const, baseKg: 5, incrementKg: 5, steps: 3 };
      const { onApply } = await open({ equipment: 'cable', initialLoad: stack });
      await fireEvent.press(screen.getByRole('button', { name: '20 kg', selected: true }));
      expect(screen.getByRole('button', { name: '20 kg', selected: false })).toBeTruthy();
      await fireEvent.press(screen.getByRole('button', { name: 'Save machine' }));
      await waitFor(() =>
        expect(onApply).toHaveBeenCalledWith({ row: null, save: { ...stack, steps: 0 } }),
      );
    });
  });
});
