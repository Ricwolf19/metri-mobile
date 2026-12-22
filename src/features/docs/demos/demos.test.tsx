import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, screen } from '@testing-library/react-native';

import { settings } from '@/lib/storage';
import { renderWithProviders } from '@/test/render';

import { DocDemo } from './DocDemo';
import type { DemoId } from './ids';

jest.mock('@/lib/haptics', () => ({ haptic: jest.fn() }));
// The sheet's surface (a Modal driven by gestures) is not under test: it renders its children while visible.
jest.mock('@/components/ui/Sheet', () => ({
  PICKER_STOPS: [],
  Sheet: ({ visible, children }: { visible: boolean; children: React.ReactNode }) =>
    visible ? children : null,
}));

const show = (id: DemoId) => renderWithProviders(<DocDemo id={id} params={{}} />);
const reset = () => fireEvent.press(screen.getByRole('button', { name: 'Reset the example' }));

describe('the guides’ live examples', () => {
  beforeEach(() => {
    settings.setLocale('en');
    settings.setUnits('kg');
  });

  it('frames every demo as one, its label a header and its reset named', async () => {
    await show('plates');
    expect(screen.getByRole('header', { name: 'Try it — nothing is saved' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Reset the example' })).toBeTruthy();
  });

  it('draws nothing for an id this build does not know', async () => {
    await renderWithProviders(<DocDemo id="next-year" params={{}} />);
    expect(screen.queryByTestId('doc-demo')).toBeNull();
  });

  it('set-row: logs a set from the reps and the load, and Reset clears it', async () => {
    await show('set-row');
    await fireEvent.press(screen.getByRole('button', { name: 'Add set' }));
    expect(screen.getAllByText('Type the reps first.').length).toBeGreaterThan(0);
    await fireEvent.changeText(screen.getByLabelText('Reps'), '9');
    await fireEvent.press(screen.getByRole('button', { name: 'Add set' }));
    expect(screen.getByText(/× 9/)).toBeTruthy();
    await reset();
    expect(screen.queryByText(/× 9/)).toBeNull();
  });

  it('set-row: the weight opens the plates, and Apply puts their total in the row', async () => {
    await show('set-row');
    await fireEvent.press(screen.getByRole('button', { name: 'Weight: 100 kg' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Add one 2.5 kg plate' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Apply' }));
    expect(screen.getByRole('button', { name: 'Weight: 105 kg' })).toBeTruthy();
  });

  it('effort: the chip opens the sheet, a pick reads back with its RPE, Reset empties it', async () => {
    await show('effort');
    expect(screen.getByText('Tap the chip to say how hard the set was.')).toBeTruthy();
    await fireEvent.press(
      screen
        .getAllByRole('button')
        .find((b) => b.props.accessibilityLabel?.startsWith?.('Effort'))!,
    );
    await fireEvent.press(screen.getByText('To failure, nothing in reserve'));
    expect(screen.getByText('Logged as Failure. That is RPE 10.')).toBeTruthy();
    await reset();
    expect(screen.getByText('Tap the chip to say how hard the set was.')).toBeTruthy();
  });

  it('suggestion: Use fills what it suggests, last session changes it, Reset restores', async () => {
    await show('suggestion');
    expect(screen.getByText('Every set beat the top of the range. The load goes up.')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: /^Suggested: / }));
    expect(screen.getByText(/^The set now holds 107\.5 kg × 8\./)).toBeTruthy();
    await fireEvent.press(screen.getByText('Under the range'));
    expect(screen.getByText(/The load comes down/)).toBeTruthy();
    await reset();
    expect(screen.getByText(/The load goes up/)).toBeTruthy();
  });

  it('plates: a plate on adds both sides to the total, Reset puts the bar back', async () => {
    await show('plates');
    expect(screen.getByText('100 kg')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Add one 2.5 kg plate' }));
    expect(screen.getByText('105 kg')).toBeTruthy();
    expect(screen.getByText('42.5 kg per side')).toBeTruthy();
    await reset();
    expect(screen.getByText('100 kg')).toBeTruthy();
  });

  it('effort-check: logging today’s set shows the note, Reset takes it away', async () => {
    await show('effort-check');
    expect(screen.queryByTestId('demo-effort-note')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Log today’s set' }));
    expect(screen.getByTestId('demo-effort-note')).toBeTruthy();
    await reset();
    expect(screen.queryByTestId('demo-effort-note')).toBeNull();
  });

  it('rest: Skip ends the rest, Reset starts it again', async () => {
    await show('rest');
    await fireEvent.press(screen.getByRole('button', { name: 'Skip rest' }));
    expect(screen.getByText('Rest ended. Time for the next set.')).toBeTruthy();
    await reset();
    expect(screen.getByRole('button', { name: 'Skip rest' })).toBeTruthy();
  });

  it('kcal-macros: a food moves the day, once, and Reset takes it out', async () => {
    await show('kcal-macros');
    expect(screen.getByText('1,310')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Add 150 g of chicken breast' }));
    expect(screen.getByText('1,558')).toBeTruthy();
    await reset();
    expect(screen.getByText('1,310')).toBeTruthy();
  });

  it('body-map: turns to the back, and Reset faces it front again', async () => {
    await show('body-map');
    const back = () => screen.getByRole('button', { name: 'Back' });
    await fireEvent.press(back());
    expect(back().props.accessibilityState?.selected).toBe(true);
    await reset();
    expect(back().props.accessibilityState?.selected).toBe(false);
  });

  it('trend: a heavier session joins the card, Reset takes it off', async () => {
    await show('trend');
    await fireEvent.press(screen.getByRole('button', { name: 'Log a heavier session' }));
    expect(
      screen.getByRole('button', { name: 'Heavier session logged. See the new record.' }),
    ).toBeTruthy();
    await reset();
    expect(screen.getByRole('button', { name: 'Log a heavier session' })).toBeTruthy();
  });

  it('follows the gym’s unit: a lb lifter loads 225', async () => {
    settings.setUnits('lb');
    await show('plates');
    expect(screen.getByText('225 lb')).toBeTruthy();
  });
});
