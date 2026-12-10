import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, screen } from '@testing-library/react-native';

import { addDays } from '@/features/body/weekly';
import { localDateKey } from '@/features/training/dates';
import { settings } from '@/lib/storage';
import { renderWithProviders } from '@/test/render';
import { Sheet } from '@/test/sheet-stub';

import { CopyDaysForm } from './CopyDaysSheet';

// The form writes nothing itself: the sheet that copies (`CopyEntriesSheet`) holds the writer.
jest.mock('@/db/client', () => ({ db: {}, sqlite: {} }));

const onCopy = jest.fn();
const today = localDateKey();
/** A past day whose next day shares its month: the calendar opens on the next day's month, so
 * on the 1st–3rd a plain "3 days ago" fell off the month shown (failed every 3 December). */
const past =
  addDays(today, -3).slice(0, 7) === addDays(today, -2).slice(0, 7)
    ? addDays(today, -3)
    : addDays(today, -4);

/** In a sheet, whose header's ✓ is the copy (owner's call, 2026-12-10). */
const render = (from = today) =>
  renderWithProviders(
    <Sheet visible onClose={() => {}}>
      <CopyDaysForm from={from} lead="Lunch goes there." onCopy={onCopy} />
    </Sheet>,
  );

const picked = () => screen.getAllByRole('checkbox', { checked: true });

describe('CopyDaysForm', () => {
  beforeEach(() => {
    settings.setLocale('en');
    jest.clearAllMocks();
  });

  it('starts on the day after the one copied from, and copies there', async () => {
    await render();
    expect(screen.getByText('Lunch goes there.')).toBeTruthy();
    expect(picked()).toHaveLength(1);
    await fireEvent.press(screen.getByRole('button', { name: /^Copy to / }));
    expect(onCopy).toHaveBeenCalledWith([addDays(today, 1)]);
  });

  it('never offers the day it copies from', async () => {
    await render(past);
    expect(screen.getByRole('checkbox', { name: /the day it comes from$/ })).toBeDisabled();
  });

  it('copies to every day picked, in calendar order, and only once', async () => {
    await render(past);
    const free = screen
      .getAllByRole('checkbox', { checked: false })
      .find((c) => !c.props.accessibilityState?.disabled);
    await fireEvent.press(free!);
    expect(picked()).toHaveLength(2);
    const button = screen.getByRole('button', { name: 'Copy to 2 days' });
    await fireEvent.press(button);
    await fireEvent.press(button);
    expect(onCopy).toHaveBeenCalledTimes(1);
    const [days] = onCopy.mock.calls[0] as [string[]];
    expect(days).toHaveLength(2);
    expect(days).toContain(addDays(past, 1));
    expect([...days].sort()).toEqual(days);
  });

  it('copies nowhere until a day is picked', async () => {
    await render();
    await fireEvent.press(picked()[0]);
    expect(screen.queryAllByRole('checkbox', { checked: true })).toHaveLength(0);
    expect(screen.getByRole('button', { name: 'Copy' })).toBeDisabled();
  });
});
