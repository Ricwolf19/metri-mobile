import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, cleanup, fireEvent, screen } from '@testing-library/react-native';
import { StyleSheet, Text, View } from 'react-native';

import { SettingKeys, storage } from '@/lib/storage';
import { renderWithProviders } from '@/test/render';

import { Deferred } from './Deferred';

// No `transitionEnd` here: `Deferred` mounts after the 450 ms fallback.
jest.mock('expo-router', () => ({
  ...jest.requireActual<object>('expo-router'),
  useNavigation: () => ({ addListener: () => () => {} }),
}));

const advance = async (ms: number) => {
  for (let left = ms; left > 0; left -= 16) {
    await act(async () => {
      jest.advanceTimersByTime(Math.min(16, left));
    });
  }
};

const Block = ({ id }: { id: string }) => (
  <Deferred id={id} fallback={<View testID="shape" />}>
    <Text>Content</Text>
  </Deferred>
);

const reserved = () => screen.queryByTestId('deferred-reserved', { includeHiddenElements: true });

describe('Deferred', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    cleanup();
    jest.useRealTimers();
  });

  it('draws the shape it is given while it has never been measured', async () => {
    await renderWithProviders(<Block id="test.first" />);
    expect(screen.getByTestId('shape')).toBeTruthy();
    expect(reserved()).toBeNull();
    expect(screen.queryByText('Content')).toBeNull();
    await advance(500);
    expect(screen.getByText('Content')).toBeTruthy();
    expect(screen.queryByTestId('shape')).toBeNull();
  });

  it('reserves the last real height the next time, and keeps it in storage', async () => {
    const first = await renderWithProviders(<Block id="test.again" />);
    await advance(500);
    await fireEvent(screen.getByText('Content'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 360, height: 321 } },
    });
    await first.unmount();
    await advance(600);
    expect(storage.getString(SettingKeys.deferredHeights)).toContain('test.again@');

    await renderWithProviders(<Block id="test.again" />);
    const box = reserved();
    expect(box).toBeTruthy();
    expect(StyleSheet.flatten(box?.props.style)).toMatchObject({ height: 321 });
    await advance(500);
    expect(reserved()).toBeNull();
    expect(screen.getByText('Content')).toBeTruthy();
  });

  it('remembers nothing for a block without an id', async () => {
    const first = await renderWithProviders(
      <Deferred fallback={<View testID="shape" />}>
        <Text>Plain</Text>
      </Deferred>,
    );
    await advance(500);
    expect(screen.getByText('Plain')).toBeTruthy();
    await first.unmount();
    await renderWithProviders(
      <Deferred fallback={<View testID="shape" />}>
        <Text>Plain</Text>
      </Deferred>,
    );
    expect(reserved()).toBeNull();
    expect(screen.getByTestId('shape')).toBeTruthy();
  });
});
