import { describe, expect, it } from 'vitest';

import { isOffline } from './connectivity';

describe('isOffline', () => {
  it('is offline when the phone says it has no network, or no way to the internet', () => {
    expect(isOffline({ isConnected: false, isInternetReachable: false })).toBe(true);
    expect(isOffline({ isConnected: false })).toBe(true);
    // A captive Wi-Fi: connected, but nothing beyond it.
    expect(isOffline({ isConnected: true, isInternetReachable: false })).toBe(true);
  });

  it('is online when connected, and when it has not been told', () => {
    expect(isOffline({ isConnected: true, isInternetReachable: true })).toBe(false);
    expect(isOffline({ isConnected: true, isInternetReachable: null })).toBe(false);
    expect(isOffline({})).toBe(false);
    expect(isOffline(undefined)).toBe(false);
  });
});
