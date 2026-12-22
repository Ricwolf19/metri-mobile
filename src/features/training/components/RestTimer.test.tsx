import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { cleanup, fireEvent, screen, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { settings } from '@/lib/storage';
import { renderWithProviders } from '@/test/render';

import { RestTimer } from './RestTimer';

jest.mock('@/lib/haptics', () => ({ haptic: jest.fn() }));
const mockAnnounce = jest.fn();
jest.mock('@/lib/announce', () => ({ announce: (m: string) => mockAnnounce(m) }));
// The sheet's surface (a Modal driven by gestures and the keyboard) is not under
// test here, only what it offers: it renders its children while visible.
jest.mock('@/components/ui/Sheet', () => ({
  PICKER_STOPS: [],
  Sheet: ({ visible, children }: { visible: boolean; children: React.ReactNode }) =>
    visible ? children : null,
}));
jest.mock('@/components/ui/SheetForm', () => ({
  SheetForm: ({ children }: { children: React.ReactNode }) => children,
}));

const mount = async (startedAt: number, endsAt: number) => {
  const onExtend = jest.fn();
  const onDone = jest.fn();
  await renderWithProviders(
    <RestTimer startedAt={startedAt} endsAt={endsAt} onExtend={onExtend} onDone={onDone} />,
  );
  return { onExtend, onDone };
};

const button = (name: string | RegExp) => screen.getByRole('button', { name });
const adjust = () => fireEvent.press(button('Adjust the rest'));

// The clock is frozen: every shift and preset reads `Date.now()` again on the
// press, and a second lost between the test's `now` and the tap (a loaded
// full-suite run) read "1:59" where the test asserts "2:00".
const NOW = 1_800_000_000_000;

describe('RestTimer', () => {
  let clock: ReturnType<typeof jest.spyOn>;
  beforeEach(() => {
    settings.setLocale('en');
    mockAnnounce.mockClear();
    clock = jest.spyOn(Date, 'now').mockReturnValue(NOW);
  });
  afterEach(async () => {
    await cleanup();
    clock.mockRestore();
  });

  it('counts down on one line, its progress line at what is left', async () => {
    const now = Date.now();
    await mount(now - 45_000, now + 45_000);
    expect(screen.getByText('0:45')).toBeTruthy();
    const fill = screen.getByTestId('rest-progress').children[0] as {
      props: { style?: unknown };
    };
    expect(StyleSheet.flatten(fill.props.style as never)).toMatchObject({ width: '50%' });
  });

  // Owner's call, 2026-12-02: Skip is a glyph, its word kept for a screen reader.
  it('ends the rest from a Skip glyph that keeps its word for a screen reader', async () => {
    const now = Date.now();
    const { onDone } = await mount(now, now + 90_000);
    expect(screen.queryByText('Skip')).toBeNull();
    await fireEvent.press(button('Skip rest'));
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  // Owner's call, 2026-12-10: the "−" and "+" pair on a preset went for ONE ±.
  it('shows ONE ± in place of the − / + pair, and opens nothing until tapped', async () => {
    const now = Date.now();
    await mount(now, now + 90_000);
    expect(screen.queryAllByRole('button', { name: /^Rest [+−]/ })).toHaveLength(0);
    expect(screen.getByText('±')).toBeTruthy();
    expect(screen.queryByText('Set rest to')).toBeNull();
  });

  // Owner's call, 2026-12-03: the countdown sits on the bar's middle, the ± on
  // its left and the way out on its right, each side one equal, flexible zone.
  it('centres the countdown, the ± on its left, Skip on its right', async () => {
    const now = Date.now();
    await mount(now, now + 90_000);
    const row = screen.getByTestId('rest-clock').parent;
    const kids = (row?.children ?? []) as { props: { testID?: string } }[];
    expect(kids.map((k) => k.props.testID)).toEqual(['rest-adjust', 'rest-clock', 'rest-exit']);
    const classes = (id: string) => String(screen.getByTestId(id).props.className).split(' ');
    expect(classes('rest-adjust')).toContain('flex-1');
    expect(classes('rest-exit')).toContain('flex-1');
    expect(classes('rest-clock')).toContain('shrink-0');
    expect(classes('rest-clock')).not.toContain('flex-1');
    expect(
      within(screen.getByTestId('rest-adjust')).getByRole('button', { name: 'Adjust the rest' }),
    ).toBeTruthy();
    expect(
      within(screen.getByTestId('rest-exit')).getByRole('button', { name: 'Skip rest' }),
    ).toBeTruthy();
  });

  it('opens the shifts, the presets and a custom time in one sheet', async () => {
    const now = Date.now();
    await mount(now, now + 90_000);
    await adjust();
    expect(screen.getByText('1:30 left')).toBeTruthy();
    for (const shift of ['−30 s', '−15 s', '+15 s', '+30 s', '+1 min']) {
      expect(button(`Rest ${shift}`)).toBeTruthy();
    }
    for (const time of ['1:00', '1:30', '2:00', '3:00', '5:00']) {
      expect(button(`Set rest to ${time}`)).toBeTruthy();
    }
    expect(screen.getByLabelText('Minutes').props.value).toBe('1');
    expect(screen.getByLabelText('Seconds').props.value).toBe('30');
  });

  it('applies a shift with one tap, closes and says the time it leaves', async () => {
    const now = Date.now();
    const { onExtend } = await mount(now, now + 90_000);
    await adjust();
    await fireEvent.press(button('Rest +30 s'));
    expect(onExtend).toHaveBeenCalledWith(30);
    expect(mockAnnounce).toHaveBeenLastCalledWith('Rest: 2:00 left');
    expect(screen.queryByRole('button', { name: 'Rest +30 s' })).toBeNull();
  });

  it('says the rest ended when a shift takes it past zero', async () => {
    const now = Date.now();
    const { onExtend } = await mount(now - 60_000, now + 20_000);
    await adjust();
    await fireEvent.press(button('Rest −30 s'));
    expect(onExtend).toHaveBeenCalledWith(-30);
    expect(mockAnnounce).toHaveBeenLastCalledWith('Rest ended');
  });

  it('sets the countdown to a preset with one tap', async () => {
    const now = Date.now();
    const { onExtend } = await mount(now, now + 90_000);
    await adjust();
    await fireEvent.press(button('Set rest to 3:00'));
    expect(onExtend).toHaveBeenCalledWith(90);
    expect(mockAnnounce).toHaveBeenLastCalledWith('Rest: 3:00 left');
  });

  it('sets a custom time, stepped or typed', async () => {
    const now = Date.now();
    const { onExtend } = await mount(now, now + 90_000);
    await adjust();
    await fireEvent.press(button('Custom time +15 s'));
    await fireEvent.press(button('Use 1:45'));
    expect(onExtend).toHaveBeenLastCalledWith(15);

    await adjust();
    await fireEvent.changeText(screen.getByLabelText('Minutes'), '4');
    await fireEvent.changeText(screen.getByLabelText('Seconds'), '10');
    await fireEvent.press(button('Use 4:10'));
    expect(onExtend).toHaveBeenLastCalledWith(160);
  });

  it('waits, its bounds said, for a custom time it cannot set', async () => {
    const now = Date.now();
    const { onExtend } = await mount(now, now + 90_000);
    await adjust();
    await fireEvent.changeText(screen.getByLabelText('Minutes'), '7');
    expect(screen.getByText('From 0:05 to 5:00.')).toBeTruthy();
    await fireEvent.press(button('Use this time'));
    expect(onExtend).not.toHaveBeenCalled();
  });

  it('takes one choice per opening: a second tap moves nothing', async () => {
    const now = Date.now();
    const { onExtend } = await mount(now, now + 90_000);
    await adjust();
    const plus = button('Rest +30 s');
    await fireEvent.press(plus);
    await fireEvent.press(plus);
    expect(onExtend).toHaveBeenCalledTimes(1);
  });

  it('gives a screen reader the shifts and the presets as actions', async () => {
    const now = Date.now();
    const { onExtend } = await mount(now, now + 90_000);
    const pm = button('Adjust the rest');
    const names = (pm.props.accessibilityActions as { name: string }[]).map((a) => a.name);
    expect(names).toContain('shift:-30');
    expect(names).toContain('set:300');
    await fireEvent(pm, 'accessibilityAction', { nativeEvent: { actionName: 'shift:60' } });
    expect(onExtend).toHaveBeenLastCalledWith(60);
    expect(mockAnnounce).toHaveBeenLastCalledWith('Rest: 2:30 left');
    await fireEvent(pm, 'accessibilityAction', { nativeEvent: { actionName: 'set:120' } });
    expect(onExtend).toHaveBeenLastCalledWith(30);
  });

  it('keeps the overrun in the middle and Ready on the right once the rest is over', async () => {
    const now = Date.now();
    await mount(now - 90_000, now - 12_000);
    expect(within(screen.getByTestId('rest-clock')).getByText('+0:12')).toBeTruthy();
    expect(
      within(screen.getByTestId('rest-exit')).getByRole('button', { name: 'Ready' }),
    ).toBeTruthy();
  });

  // Owner's call, 2026-12-02: once the rest is over the clock's zone says so
  // in words, beside a glyph and the overrun counting up, and Ready takes
  // Skip's place.
  it('says the rest is over where the countdown was, with the overrun', async () => {
    const now = Date.now();
    await mount(now - 90_000, now - 12_000);
    expect(screen.getByText('Rest over')).toBeTruthy();
    expect(screen.getByText('+0:12')).toBeTruthy();
    expect(screen.getByLabelText('Rest over, 0:12 over')).toBeTruthy();
    expect(screen.queryByText(/^\d+:\d\d$/)).toBeNull();
  });

  it('turns Skip into Ready once the rest is over', async () => {
    const now = Date.now();
    const { onDone } = await mount(now - 90_000, now - 1_000);
    expect(screen.queryByRole('button', { name: 'Skip rest' })).toBeNull();
    await fireEvent.press(button('Ready'));
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  // Over, a "−" could only end the rest, which Ready already says; time can
  // still be bought, and a preset restarts the countdown from now.
  it('offers only what adds time once the rest is over', async () => {
    const now = Date.now();
    const { onExtend } = await mount(now - 90_000, now - 12_000);
    const names = (button('Adjust the rest').props.accessibilityActions as { name: string }[]).map(
      (a) => a.name,
    );
    expect(names).not.toContain('shift:-30');
    await adjust();
    expect(button('Rest −30 s').props.accessibilityState).toMatchObject({ disabled: true });
    await fireEvent.press(button('Set rest to 1:00'));
    expect(onExtend).toHaveBeenLastCalledWith(60);
  });

  it('says "Rest over" once, and nothing while the rest runs', async () => {
    const now = Date.now();
    await mount(now, now + 90_000);
    expect(mockAnnounce).not.toHaveBeenCalled();
    await cleanup();
    await mount(now - 90_000, now - 1_000);
    expect(mockAnnounce).toHaveBeenCalledTimes(1);
    expect(mockAnnounce).toHaveBeenCalledWith('Rest over');
  });

  it('speaks Spanish: "Omitir descanso", then "Descanso terminado" and "Listo"', async () => {
    settings.setLocale('es');
    const now = Date.now();
    await mount(now, now + 90_000);
    expect(button('Omitir descanso')).toBeTruthy();
    expect(button('Ajustar el descanso')).toBeTruthy();
    await cleanup();
    await mount(now - 90_000, now - 5_000);
    expect(screen.getByText('Descanso terminado')).toBeTruthy();
    expect(button('Listo')).toBeTruthy();
  });
});
