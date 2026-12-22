import { beforeEach, describe, expect, it } from '@jest/globals';
import { screen } from '@testing-library/react-native';

import { settings } from '@/lib/storage';
import { renderWithProviders } from '@/test/render';

import { Input } from './Input';

describe('Input naming', () => {
  beforeEach(() => settings.setLocale('en'));

  it('is named by its visible label and shows its hint as text, not as a placeholder', async () => {
    await renderWithProviders(<Input label="Program name" hint="e.g. My Push/Pull/Legs" />);
    const field = screen.getByLabelText('Program name');
    expect(field.props.placeholder).toBeUndefined();
    expect(screen.getByText('e.g. My Push/Pull/Legs')).toBeTruthy();
  });

  it('takes its spoken name from the caller when there is no visible label', async () => {
    await renderWithProviders(<Input accessibilityLabel="Weight (kg)" />);
    expect(screen.getByLabelText('Weight (kg)').props.placeholder).toBeUndefined();
  });

  it('gives a search field its short placeholder, as its name too', async () => {
    await renderWithProviders(<Input search="Search exercises" />);
    const field = screen.getByPlaceholderText('Search exercises');
    expect(field.props.accessibilityLabel).toBe('Search exercises');
    expect(field.props.returnKeyType).toBe('search');
  });
});

describe('Input guidance', () => {
  beforeEach(() => settings.setLocale('en'));

  // Drawn under the field, the hint and the error were never heard from it.
  it('speaks its hint, and its error in place of it', async () => {
    const view = await renderWithProviders(<Input label="Name" hint="Optional." />);
    expect(screen.getByLabelText('Name').props.accessibilityHint).toBe('Optional.');
    await view.rerender(<Input label="Name" hint="Optional." error="Too long." />);
    expect(screen.getByLabelText('Name').props.accessibilityHint).toBe('Too long.');
  });

  it('opens a multiline field with its text at the top', async () => {
    await renderWithProviders(<Input label="Notes" multiline />);
    expect(screen.getByLabelText('Notes').props.textAlignVertical).toBe('top');
  });
});

describe('Input decimals', () => {
  beforeEach(() => settings.setLocale('en'));

  it("writes a decimal field with the lifter's separator, whichever one it holds", async () => {
    settings.setNumberFormat('point-comma');
    await renderWithProviders(
      <Input accessibilityLabel="Weight (kg)" keyboardType="decimal-pad" value="62.5" />,
    );
    expect(screen.getByLabelText('Weight (kg)').props.value).toBe('62,5');
  });

  it('leaves the text of any other field as it is', async () => {
    settings.setNumberFormat('point-comma');
    await renderWithProviders(<Input accessibilityLabel="Note" value="Pausa 1.5 s" />);
    expect(screen.getByLabelText('Note').props.value).toBe('Pausa 1.5 s');
  });

  it('writes a point in the default format, even over a typed comma', async () => {
    settings.setNumberFormat('system');
    await renderWithProviders(
      <Input accessibilityLabel="Weight (kg)" keyboardType="decimal-pad" value="62,5" />,
    );
    expect(screen.getByLabelText('Weight (kg)').props.value).toBe('62.5');
  });
});
