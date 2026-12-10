import * as Network from 'expo-network';
import { useSyncExternalStore } from 'react';

import { isOffline, type NetworkReading } from './connectivity';

/**
 * Whether the phone is offline right now, for every screen at once: ONE network listener while
 * anything reads it (every tab's header does), started on the first reader and stopped after the
 * last, instead of one per header (`expo-network`'s own `useNetworkState` adds one per call).
 * It says nothing about cloud sync: that is `SyncLine`'s (root AGENTS.md, "Screens").
 */

let offline = false;
const listeners = new Set<() => void>();
let stop: (() => void) | null = null;

const publish = (state: NetworkReading | null | undefined) => {
  const next = isOffline(state);
  if (next === offline) return;
  offline = next;
  listeners.forEach((listener) => listener());
};

const start = () => {
  try {
    const subscription = Network.addNetworkStateListener(publish);
    stop = () => subscription?.remove();
  } catch {
    // No network module (a test renderer): the phone reads as online, as an unknown does.
    stop = () => {};
  }
  Promise.resolve()
    .then(() => Network.getNetworkStateAsync())
    .then(publish, () => {});
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  if (!stop) start();
  return () => {
    listeners.delete(listener);
    if (!listeners.size) {
      stop?.();
      stop = null;
    }
  };
};

const read = () => offline;

export const useIsOffline = (): boolean => useSyncExternalStore(subscribe, read, read);
