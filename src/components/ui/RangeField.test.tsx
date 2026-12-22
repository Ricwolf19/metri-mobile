import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, screen } from '@testing-library/react-native';
import { useState } from 'react';
import { Text } from 'react-native';

import { settings } from '@/lib/storage';
import { renderWithProviders } from '@/test/render';

import { RangeField } from './RangeField';

// The gesture handler's native module is not registered under Jest: its own
// mock stands in (as in Sheet.test).
jest.mock('react-native-gesture-handler/lib/commonjs/RNGestureHandlerModule', () =>
  jest.requireActual('react-native-gesture-handler/lib/commonjs/mocks/mocks'),
);
const mockAnnounce = jest.fn();
jest.mock('@/lib/announce', () => ({ announce: (m: string) => mockAnnounce(m) }));

/** A field the way a calculator holds one: the value lives in the parent. */
const Weight = ({
  initial = 80,
  onChange,
  disabled,
}: {
  initial?: number;
  onChange?: (value: number) => void;
  disabled?: boolean;
}) => {
  const [value, setValue] = useState(initial);
  return (
    <RangeField
      label="Weight"
      unit="kg"
      min={25}
      max={350}
      step={0.5}
      value={value}
      disabled={disabled}
      onChange={(next) => {
        onChange?.(next);
        setValue(next);
      }}
    />
  );
};

const field = () => screen.getByLabelText('Weight (kg)');
const slider = () => screen.getByRole('adjustable');

describe('RangeField', () => {
  beforeEach(() => {
    settings.setLocale('en');
    mockAnnounce.mockClear();
  });
  afterEach(() => settings.setNumberFormat('system'));

  // The row over the field is for the eye: the field and the slider carry both to a reader.
  const seen = { includeHiddenElements: true };

  // On the emulator every slider showed a 1 px dark line near its left end: the cap and the
  // fill met edge to edge, and the track showed through the fractional pixel between them.
  it('lays the fill over its start cap, with no gap for the track to show through', async () => {
    await renderWithProviders(<Weight initial={80.5} />);
    const cap = screen.getByTestId('range-cap', seen);
    const fill = screen.getByTestId('range-fill', seen);
    const styleOf = (v: typeof cap) => Object.assign({}, ...[v.props.style].flat());
    expect(styleOf(cap).width).toBeGreaterThan(styleOf(fill).left);
  });

  it('shows the label, and the value with its unit beside it', async () => {
    await renderWithProviders(<Weight initial={80.5} />);
    expect(screen.getByText('Weight', seen)).toBeTruthy();
    expect(screen.getByText('80.5 kg', seen)).toBeTruthy();
  });

  it('shows its hint under the slider and hands it to the field and the slider', async () => {
    await renderWithProviders(
      <RangeField
        label="Pain"
        hint="0 means no pain."
        min={0}
        max={10}
        value={3}
        onChange={() => {}}
      />,
    );
    expect(screen.getByText('0 means no pain.')).toBeTruthy();
    for (const named of screen.getAllByLabelText('Pain')) {
      expect(named.props.accessibilityHint).toBe('0 means no pain.');
    }
  });

  it("writes the value in the lifter's number style, the field with its decimal separator", async () => {
    settings.setNumberFormat('point-comma');
    await renderWithProviders(<Weight initial={1234.5} />);
    expect(screen.getByText('1.234,5 kg', seen)).toBeTruthy();
    expect(field().props.value).toBe('1234,5');
  });

  it('steps by its step from the value, and stops at the ends', async () => {
    const onChange = jest.fn();
    await renderWithProviders(<Weight initial={349.5} onChange={onChange} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Decrease Weight' }));
    expect(onChange).toHaveBeenLastCalledWith(349);
    await fireEvent.press(screen.getByRole('button', { name: 'Increase Weight' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Increase Weight' }));
    expect(onChange).toHaveBeenLastCalledWith(350);
    expect(
      screen.getByRole('button', { name: 'Increase Weight' }).props.accessibilityState.disabled,
    ).toBe(true);
  });

  // The ends read the value alone: at the top, a lower number typed could not step up.
  it('steps from a number being typed, even one typed away from an end', async () => {
    const onChange = jest.fn();
    await renderWithProviders(<Weight initial={350} onChange={onChange} />);
    const increase = () => screen.getByRole('button', { name: 'Increase Weight' });
    expect(increase().props.accessibilityState.disabled).toBe(true);
    await fireEvent(field(), 'focus');
    await fireEvent.changeText(field(), '100');
    expect(increase().props.accessibilityState.disabled).toBe(false);
    await fireEvent.press(increase());
    expect(onChange).toHaveBeenLastCalledWith(100.5);
  });

  it('keeps a typed number as a draft, then clamps it to the range on blur', async () => {
    const onChange = jest.fn();
    await renderWithProviders(<Weight onChange={onChange} />);
    await fireEvent(field(), 'focus');
    await fireEvent.changeText(field(), '9999');
    expect(onChange).not.toHaveBeenCalled();
    await fireEvent(field(), 'blur');
    expect(onChange).toHaveBeenLastCalledWith(350);
  });

  // Type 9999, see 350: the field said nothing of why (metrifitness.com: "Enter a value from …").
  describe('a typed number past an end', () => {
    const SAYS = 'Enter a value from 25 kg to 350 kg.';
    const type = async (text: string) => {
      await fireEvent(field(), 'focus');
      await fireEvent.changeText(field(), text);
      await fireEvent(field(), 'blur');
    };

    it('says why it changed, under the field and once to a screen reader', async () => {
      await renderWithProviders(<Weight />);
      expect(screen.queryByText(SAYS)).toBeNull();
      await type('9999');
      expect(field().props.value).toBe('350');
      expect(screen.getByText(SAYS)).toBeTruthy();
      expect(mockAnnounce).toHaveBeenCalledTimes(1);
      expect(mockAnnounce).toHaveBeenCalledWith(SAYS);
      // Under the bottom end too.
      await type('3');
      expect(field().props.value).toBe('25');
      expect(mockAnnounce).toHaveBeenCalledTimes(2);
    });

    it('says it when the end is the value already, though nothing is reported', async () => {
      const onChange = jest.fn();
      await renderWithProviders(<Weight initial={350} onChange={onChange} />);
      await type('9999');
      expect(onChange).not.toHaveBeenCalled();
      expect(screen.getByText(SAYS)).toBeTruthy();
    });

    it("writes the ends in the lifter's number style", async () => {
      settings.setNumberFormat('point-comma');
      await renderWithProviders(
        <RangeField
          label="Rate"
          unit="%"
          min={0.1}
          max={1.5}
          step={0.1}
          value={1}
          onChange={() => {}}
        />,
      );
      await fireEvent(screen.getByLabelText('Rate (%)'), 'focus');
      await fireEvent.changeText(screen.getByLabelText('Rate (%)'), '7');
      await fireEvent(screen.getByLabelText('Rate (%)'), 'blur');
      expect(screen.getByText('Enter a value from 0,1 % to 1,5 %.')).toBeTruthy();
    });

    it('says nothing of a number typed in range, nor of a field left as it was', async () => {
      await renderWithProviders(<Weight />);
      await type('120');
      await fireEvent(field(), 'focus');
      await fireEvent(field(), 'blur');
      expect(screen.queryByText(SAYS)).toBeNull();
      expect(mockAnnounce).not.toHaveBeenCalled();
    });

    it('keeps saying it until the next valid edit', async () => {
      await renderWithProviders(<Weight />);
      await type('9999');
      // Neither a visit to the field nor a number still out of range is an edit that ends it.
      await fireEvent(field(), 'focus');
      await fireEvent(field(), 'blur');
      expect(screen.getByText(SAYS)).toBeTruthy();
      await fireEvent(field(), 'focus');
      await fireEvent.changeText(field(), '3');
      expect(screen.getByText(SAYS)).toBeTruthy();
      // A number in range is.
      await fireEvent.changeText(field(), '30');
      expect(screen.queryByText(SAYS)).toBeNull();
    });

    it('goes with a step or a slider pick', async () => {
      await renderWithProviders(<Weight />);
      await type('9999');
      await fireEvent.press(screen.getByRole('button', { name: 'Decrease Weight' }));
      expect(screen.queryByText(SAYS)).toBeNull();

      await type('9999');
      await fireEvent(slider(), 'accessibilityAction', {
        nativeEvent: { actionName: 'decrement' },
      });
      expect(screen.queryByText(SAYS)).toBeNull();
      expect(mockAnnounce).toHaveBeenCalledTimes(2);
    });

    it('goes when a quick value moves the field', async () => {
      const Picked = () => {
        const [value, setValue] = useState(80);
        return (
          <>
            <RangeField
              label="Weight"
              unit="kg"
              min={25}
              max={350}
              value={value}
              onChange={setValue}
            />
            <Text onPress={() => setValue(140)}>140 kg</Text>
          </>
        );
      };
      await renderWithProviders(<Picked />);
      await type('9999');
      expect(screen.getByText(SAYS)).toBeTruthy();
      await fireEvent.press(screen.getByText('140 kg'));
      expect(screen.queryByText(SAYS)).toBeNull();
    });
  });

  it('reads a typed decimal comma', async () => {
    const onChange = jest.fn();
    await renderWithProviders(<Weight onChange={onChange} />);
    await fireEvent(field(), 'focus');
    await fireEvent.changeText(field(), '82,25');
    await fireEvent(field(), 'blur');
    expect(onChange).toHaveBeenLastCalledWith(82.25);
  });

  it('keeps the value when nothing readable was typed', async () => {
    const onChange = jest.fn();
    await renderWithProviders(<Weight onChange={onChange} />);
    await fireEvent(field(), 'focus');
    await fireEvent.changeText(field(), '');
    await fireEvent(field(), 'blur');
    expect(onChange).not.toHaveBeenCalled();
    expect(field().props.value).toBe('80');
  });

  // A measured field turns what it reports back to kg or cm: an unchanged 154.32 lb reported
  // on blur rewrote the 70 kg it was read from as 69.9999 kg.
  it('reports nothing when the field is left as it was', async () => {
    const onChange = jest.fn();
    await renderWithProviders(<Weight initial={80.25} onChange={onChange} />);
    await fireEvent(field(), 'focus');
    await fireEvent(field(), 'blur');
    await fireEvent(field(), 'focus');
    await fireEvent.changeText(field(), '80.250');
    await fireEvent(field(), 'blur');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('is one adjustable slider to a screen reader: its name, the value with its unit, a swipe a step', async () => {
    const onChange = jest.fn();
    await renderWithProviders(<Weight onChange={onChange} />);
    expect(slider().props.accessibilityLabel).toBe('Weight');
    expect(slider().props.accessibilityValue).toEqual({ text: '80 kg' });
    await fireEvent(slider(), 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
    expect(onChange).toHaveBeenLastCalledWith(80.5);
    expect(slider().props.accessibilityValue).toEqual({ text: '80.5 kg' });
    await fireEvent(slider(), 'accessibilityAction', { nativeEvent: { actionName: 'decrement' } });
    expect(onChange).toHaveBeenLastCalledWith(80);
  });

  it('draws a value that is not a number without looping', async () => {
    await renderWithProviders(
      <RangeField label="Weight" unit="kg" min={25} max={350} value={NaN} onChange={() => {}} />,
    );
    expect(slider().props.accessibilityLabel).toBe('Weight');
  });

  it('moves nothing while disabled', async () => {
    const onChange = jest.fn();
    await renderWithProviders(<Weight onChange={onChange} disabled />);
    await fireEvent(slider(), 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
    await fireEvent.press(screen.getByRole('button', { name: 'Increase Weight' }));
    expect(onChange).not.toHaveBeenCalled();
    expect(field().props.editable).toBe(false);
  });
});
