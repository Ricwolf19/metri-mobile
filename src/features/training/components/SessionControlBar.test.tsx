import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, screen } from '@testing-library/react-native';

import { settings } from '@/lib/storage';
import { renderWithProviders } from '@/test/render';

import { SessionControlBar, type FocusedRow, type RowControls } from './SessionControlBar';

jest.mock('@/lib/haptics', () => ({ haptic: jest.fn() }));

const LIVE: FocusedRow = {
  slotId: 'bench',
  setNumber: 3,
  editing: false,
  effort: null,
  wantsEffort: true,
};

const bar = (row: FocusedRow, controls: RowControls) => (
  <SessionControlBar row={row} controlsRef={{ current: controls }} unit="kg" effortMode="rir" />
);

const mount = async (row: FocusedRow = LIVE) => {
  const controls: RowControls = { bump: jest.fn(), pickEffort: jest.fn() };
  const view = await renderWithProviders(bar(row, controls));
  return { controls, view };
};

const button = (name: string) => screen.getByRole('button', { name });

describe('SessionControlBar', () => {
  beforeEach(() => {
    settings.setLocale('en');
    settings.setNumberFormat('system');
    settings.setWeightStep(2.5);
    settings.setRepsStep(1);
  });

  // The row in the card names its set; the bar repeating it cost a line.
  it('carries no caption over its row', async () => {
    await mount();
    expect(screen.queryByText(/Set 3/)).toBeNull();
    await mount({ ...LIVE, setNumber: 2, editing: true });
    expect(screen.queryByText(/editing/)).toBeNull();
  });

  // Away from the fields it drives, each pair names its own number: on screen,
  // since a screen reader hears it in each button's name.
  it('says what each pair changes under its preset', async () => {
    await mount();
    expect(screen.getByText('kg', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByText('reps', { includeHiddenElements: true })).toBeTruthy();
  });

  // Under the row's fields, in their order (owner's request, 2026-12-28): the weight, then the reps.
  it('lays the weight pair before the reps pair, the effort last', async () => {
    await mount();
    const order = screen.container.queryAll(() => true);
    const at = (name: string) => order.indexOf(button(name));
    expect(at('Weight (kg) −2.5')).toBeGreaterThanOrEqual(0);
    expect(at('Weight (kg) +2.5')).toBeLessThan(at('Reps −1'));
    expect(at('Reps +1')).toBeLessThan(at('Effort: not set'));
  });

  it('hands every press to the focused row’s handlers', async () => {
    const { controls } = await mount();
    await fireEvent.press(button('Weight (kg) +2.5'));
    expect(controls.bump).toHaveBeenLastCalledWith('weight', 2.5);
    await fireEvent.press(button('Reps −1'));
    expect(controls.bump).toHaveBeenLastCalledWith('reps', -1);
    await fireEvent.press(button('Effort: not set'));
    expect(controls.pickEffort).toHaveBeenCalledTimes(1);
  });

  it('a tap on a value in the strip applies it once and keeps the preset', async () => {
    const { controls } = await mount();
    await fireEvent(button('Weight (kg) +2.5'), 'longPress');
    // The strip takes the row: the effort chip is out of the way while it is open.
    expect(screen.queryByRole('button', { name: 'Effort: not set' })).toBeNull();
    await fireEvent.press(button('Weight (kg) +10'));
    expect(controls.bump).toHaveBeenLastCalledWith('weight', 10);
    expect(settings.getWeightStep()).toBe(2.5);
    // Closed again, the + still moves by its preset.
    await fireEvent.press(button('Weight (kg) +2.5'));
    expect(controls.bump).toHaveBeenLastCalledWith('weight', 2.5);
  });

  it('a strip opened from − moves the number down', async () => {
    const { controls } = await mount();
    await fireEvent(button('Reps −1'), 'longPress');
    await fireEvent.press(button('Reps −3'));
    expect(controls.bump).toHaveBeenLastCalledWith('reps', -3);
  });

  it('a hold on a value keeps it as the preset, remembered, and moves nothing', async () => {
    const { controls } = await mount();
    await fireEvent(button('Weight (kg) −2.5'), 'longPress');
    await fireEvent(button('Weight (kg) −5'), 'longPress');
    expect(settings.getWeightStep()).toBe(5);
    expect(controls.bump).not.toHaveBeenCalled();
    await fireEvent.press(button('Weight (kg) +5'));
    expect(controls.bump).toHaveBeenLastCalledWith('weight', 5);
  });

  it('closes the strip without touching anything', async () => {
    const { controls } = await mount();
    await fireEvent(button('Weight (kg) +2.5'), 'longPress');
    await fireEvent.press(button('Close the steps'));
    expect(controls.bump).not.toHaveBeenCalled();
    expect(button('Effort: not set')).toBeTruthy();
  });

  // A strip opened on set 3 must not drive set 4 after the check.
  it('folds the strip away when focus moves to another row', async () => {
    const { controls, view } = await mount();
    await fireEvent(button('Weight (kg) +2.5'), 'longPress');
    await view.rerender(bar({ ...LIVE, setNumber: 4 }, controls));
    expect(button('Weight (kg) +2.5')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Close the steps' })).toBeNull();
  });

  // Paging lands on set 1 of the next exercise as often as not: the same set
  // number on another exercise is another row, and the strip must not follow.
  it('folds the strip away when paging to another exercise at the same set', async () => {
    const { controls, view } = await mount({ ...LIVE, setNumber: 1 });
    await fireEvent(button('Weight (kg) +2.5'), 'longPress');
    await view.rerender(bar({ ...LIVE, slotId: 'row', setNumber: 1 }, controls));
    expect(button('Weight (kg) +2.5')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Close the steps' })).toBeNull();
  });

  // A screen reader cannot hold: the strip's choices ride on each ± as actions.
  it('offers the strip’s choices to a screen reader as actions', async () => {
    const { controls } = await mount();
    const plus = button('Weight (kg) +2.5');
    const names = (plus.props.accessibilityActions as { label: string }[]).map((a) => a.label);
    expect(names).toContain('+10 once');
    expect(names).toContain('Keep 10 as the step');
    expect(names).not.toContain('+2.5 once');
    await fireEvent(plus, 'accessibilityAction', { nativeEvent: { actionName: 'once:10' } });
    expect(controls.bump).toHaveBeenLastCalledWith('weight', 10);
    expect(settings.getWeightStep()).toBe(2.5);
    await fireEvent(plus, 'accessibilityAction', { nativeEvent: { actionName: 'keep:1.25' } });
    expect(settings.getWeightStep()).toBe(1.25);
    expect(button('Weight (kg) +1.25')).toBeTruthy();
  });
});
