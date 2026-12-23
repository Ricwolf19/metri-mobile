import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, screen } from '@testing-library/react-native';

import { Button } from '@/components/ui';
import { anySheetOpen } from '@/components/ui/sheet-open';
import { settings } from '@/lib/storage';
import { renderWithProviders } from '@/test/render';

import { DataEntryRow, useSheetJob } from './DataEntryRow';

jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default,
);
// The gesture handler's native module is not registered under Jest (the sheet's header).
jest.mock('react-native-gesture-handler/lib/commonjs/RNGestureHandlerModule', () =>
  jest.requireActual('react-native-gesture-handler/lib/commonjs/mocks/mocks'),
);

const mockJob = jest.fn();

/** One option, pressed the way every data sheet's option is. */
const Option = () => {
  const run = useSheetJob();
  return <Button label="Export it" onPress={() => run(() => mockJob(anySheetOpen()))} />;
};

describe('DataEntryRow', () => {
  beforeEach(() => {
    settings.setLocale('en');
    jest.clearAllMocks();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  // Owner's call, 2026-12-03: one compact row, its options a tap away.
  it('is one row until tapped, then a sheet with every option', async () => {
    await renderWithProviders(
      <DataEntryRow title="Your food data">
        <Option />
      </DataEntryRow>,
    );
    expect(screen.getByText('Your food data')).toBeTruthy();
    expect(screen.getByText('Export, import, fill it with AI')).toBeTruthy();
    expect(screen.queryByText('Export it')).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: /Your food data/ }));
    expect(screen.getByText('Export it')).toBeTruthy();
    // The sheet is titled with the module's data.
    expect(screen.getByRole('header', { name: 'Your food data' })).toBeTruthy();
  });

  // A toast under the open sheet was never seen, and a Modal presented over another may never
  // show on iOS: the option runs once the sheet is gone.
  it('closes the sheet first and runs the option once it is gone, once', async () => {
    await renderWithProviders(
      <DataEntryRow title="Your training data">
        <Option />
      </DataEntryRow>,
    );
    await fireEvent.press(screen.getByRole('button', { name: /Your training data/ }));
    // The fall is held: on a busy machine a real one ended before the second tap.
    jest.useFakeTimers();
    await fireEvent.press(screen.getByText('Export it'));
    // A second tap during the fall queues nothing.
    await fireEvent.press(screen.getByText('Export it'));
    expect(mockJob).not.toHaveBeenCalled();

    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
    expect(mockJob).toHaveBeenCalledTimes(1);
    expect(mockJob).toHaveBeenCalledWith(false);
    expect(screen.queryByText('Export it')).toBeNull();
  });

  it('runs an option at once outside a data sheet', async () => {
    await renderWithProviders(<Option />);
    await fireEvent.press(screen.getByText('Export it'));
    expect(mockJob).toHaveBeenCalledWith(false);
  });
});
