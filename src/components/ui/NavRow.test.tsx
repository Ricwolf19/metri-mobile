import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { cleanup, fireEvent, screen } from '@testing-library/react-native';

import { settings } from '@/lib/storage';
import { renderWithProviders } from '@/test/render';

import { DisclosureRow } from './DisclosureRow';
import { NavRow } from './NavRow';

describe('NavRow', () => {
  beforeEach(() => {
    settings.setLocale('en');
  });
  afterEach(async () => {
    await cleanup();
  });

  it('is one button that speaks the overline, the name and the line', async () => {
    const onPress = jest.fn();
    await renderWithProviders(
      <NavRow overline="Lunch" title="Chicken bowl" line="520 kcal" onPress={onPress} />,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Lunch, Chicken bowl, 520 kcal' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('keeps a caller-given name', async () => {
    await renderWithProviders(
      <NavRow title="Knee" line="Since Dec 1" accessibilityLabel="Knee pain" onPress={() => {}} />,
    );
    expect(screen.getByRole('button', { name: 'Knee pain' })).toBeTruthy();
  });
});

describe('DisclosureRow', () => {
  afterEach(async () => {
    await cleanup();
  });

  it('says its name, its value and whether it is open', async () => {
    const onPress = jest.fn();
    await renderWithProviders(
      <DisclosureRow label="Date" value="Dec 21, 2026" expanded={false} onPress={onPress} />,
    );
    const row = screen.getByRole('button', { name: 'Date, Dec 21, 2026' });
    expect(row.props.accessibilityState).toMatchObject({ expanded: false });
    await fireEvent.press(row);
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});
