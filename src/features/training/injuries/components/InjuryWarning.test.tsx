import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { Pressable, Text } from 'react-native';

import { DialogProvider } from '@/components/ui';
import { settings } from '@/lib/storage';
import { renderWithProviders } from '@/test/render';

import type { ExerciseLock } from '../locks';
import { useInjuryWarning } from '../useInjuryWarning';

jest.mock('@/lib/haptics', () => ({ haptic: jest.fn() }));

const LOCK: ExerciseLock = {
  problems: [{ id: 'p1', region: 'lumbar', side: null, startedOn: '2026-12-01' }],
};

/** A screen's "log the set", gated by the warning as the session card gates it. */
const Harness = ({ onSwap, onProceed }: { onSwap?: () => void; onProceed: () => void }) => {
  const warn = useInjuryWarning();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => warn({ exerciseName: 'Deadlift', lock: LOCK, onSwap, onProceed })}
    >
      <Text>Log set</Text>
    </Pressable>
  );
};

const open = async (props: { onSwap?: () => void; onProceed: () => void }) => {
  await renderWithProviders(
    <DialogProvider>
      <Harness {...props} />
    </DialogProvider>,
  );
  await fireEvent.press(screen.getByRole('button', { name: 'Log set' }));
};

describe('the warning before a locked exercise (owner’s call, 2026-12-10)', () => {
  beforeEach(() => {
    settings.setLocale('en');
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it('names the problem and recommends a specialist, never a diagnosis or a treatment', async () => {
    await open({ onProceed: jest.fn() });
    expect(screen.getByText('Deadlift loads a problem area')).toBeTruthy();
    const body = screen.getByText(/You reported: Lower back/);
    const text = String(body.props.children);
    expect(text).toContain('This exercise loads that area.');
    expect(text).toContain('physiotherapist or a specialist for a diagnosis');
    expect(text).not.toMatch(/medic|ibuprofen|pill|drug|you have/i);
  });

  it('loads it only once "Do it anyway" is held, never on a tap', async () => {
    jest.useFakeTimers();
    const onProceed = jest.fn();
    await open({ onProceed });
    const anyway = screen.getByRole('button', { name: 'Do it anyway' });

    await fireEvent.press(anyway);
    await fireEvent(anyway, 'pressIn');
    await act(async () => jest.advanceTimersByTime(500));
    await fireEvent(anyway, 'pressOut');
    await act(async () => jest.advanceTimersByTime(1000));
    expect(onProceed).not.toHaveBeenCalled();

    await fireEvent(anyway, 'pressIn');
    await act(async () => jest.advanceTimersByTime(900));
    await act(async () => jest.advanceTimersByTime(50));
    expect(onProceed).toHaveBeenCalledTimes(1);
  });

  it('offers the swap first where the screen has one, and Cancel loads nothing', async () => {
    const onSwap = jest.fn();
    const onProceed = jest.fn();
    await open({ onSwap, onProceed });
    await fireEvent.press(screen.getByRole('button', { name: 'Swap it' }));
    expect(onSwap).toHaveBeenCalledTimes(1);
    expect(onProceed).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByRole('button', { name: 'Log set' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));
    expect(onProceed).not.toHaveBeenCalled();
  });

  it('offers no swap where the screen has none', async () => {
    await open({ onProceed: jest.fn() });
    expect(screen.queryByRole('button', { name: 'Swap it' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Do it anyway' })).toBeTruthy();
  });
});
