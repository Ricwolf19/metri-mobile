import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, screen } from '@testing-library/react-native';

import { SettingKeys, settings, storage } from '@/lib/storage';
import { renderWithProviders } from '@/test/render';

import { OnlineConsentSheet } from './OnlineConsentSheet';
import { OnlineFeaturesCard } from './OnlineFeaturesCard';

jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default,
);
jest.mock('react-native-gesture-handler/lib/commonjs/RNGestureHandlerModule', () =>
  jest.requireActual('react-native-gesture-handler/lib/commonjs/mocks/mocks'),
);

const KEY = SettingKeys.onlineFoodSearch;

beforeEach(() => {
  settings.setLocale('en');
  storage.remove(KEY);
});

describe('OnlineConsentSheet', () => {
  // Owner's call, 2026-12-10: before anything leaves the phone, the lifter reads which services
  // it reaches, by name, and everything it sends.
  it('names each service it reaches and what it sends, before it is on', async () => {
    await renderWithProviders(
      <OnlineConsentSheet feature="foodSearch" visible onClose={jest.fn()} />,
    );
    expect(screen.getByText(/We recommend it/)).toBeTruthy();
    // One service is asked, whatever it holds or asks in turn.
    expect(screen.queryByText('Open Food Facts')).toBeNull();
    expect(screen.getByText('metrifitness.com')).toBeTruthy();
    // With or without an account (owner's decision, 2026-12-21).
    expect(screen.getByText(/^metri’s website, with or without an account/)).toBeTruthy();
    expect(screen.getByText('USDA FoodData Central')).toBeTruthy();
    expect(screen.queryByText('FatSecret')).toBeNull();
    expect(screen.getByText(/Only the words you search/)).toBeTruthy();
    expect(screen.getByText(/a food’s number when you pick one\. No account data/)).toBeTruthy();
    expect(screen.getByText('Off: nothing leaves your phone.')).toBeTruthy();
    expect(storage.getBoolean(KEY)).toBeUndefined();
  });

  it('turns the feature on from its switch', async () => {
    await renderWithProviders(
      <OnlineConsentSheet feature="foodSearch" visible onClose={jest.fn()} />,
    );
    await fireEvent.press(screen.getByRole('switch', { name: 'Search online too' }));
    expect(storage.getBoolean(KEY)).toBe(true);
  });

  // Closing without turning it on is an answer: the invite stops asking.
  it('records "off" when closed undecided, and keeps a choice already made', async () => {
    jest.useFakeTimers();
    const onClose = jest.fn();
    await renderWithProviders(
      <OnlineConsentSheet feature="foodSearch" visible onClose={onClose} />,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Close' }));
    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(storage.getBoolean(KEY)).toBe(false);
    jest.useRealTimers();
  });
});

describe('OnlineFeaturesCard', () => {
  it('holds the same switch in Settings, off until turned on', async () => {
    await renderWithProviders(<OnlineFeaturesCard />);
    const toggle = screen.getByRole('switch', { name: 'Online food search' });
    expect(toggle.props.accessibilityState?.checked ?? toggle.props.value).toBeFalsy();
    await fireEvent.press(toggle);
    expect(storage.getBoolean(KEY)).toBe(true);
    await fireEvent.press(screen.getByRole('switch', { name: 'Online food search' }));
    expect(storage.getBoolean(KEY)).toBe(false);
  });
});
