/** What `expo-network` reports, the two fields read here. */
export type NetworkReading = {
  isConnected?: boolean | null;
  isInternetReachable?: boolean | null;
};

/**
 * Offline only when the phone SAYS so: no network, or a network with no way to the internet (a
 * captive Wi-Fi). An unknown — before the first reading, or a platform that cannot tell
 * reachability — is not offline: nothing claims "offline" it has not been told.
 */
export const isOffline = (state: NetworkReading | null | undefined): boolean =>
  state?.isConnected === false || state?.isInternetReachable === false;
