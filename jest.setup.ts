// Shared setup for the component tests (jest-expo). jest-expo mocks the Expo
// modules; what is left has no native side under Jest:
// - MMKV switches to its own in-memory mock in a test run, but imports Nitro
//   at module scope first, and Nitro's TurboModule is not registered here.
// - the worklet runtime and reanimated run on their shipped mocks; reanimated's
//   lacks `useReducedMotion` (its "ADD ME IF NEEDED"), which the sync line reads,
//   and `LayoutAnimationConfig`, which a nested `Screen` wraps its body in.
// - keyboard-controller and the markdown renderer run on their shipped mocks.
import { jest } from '@jest/globals';

jest.mock('react-native-nitro-modules', () => ({ NitroModules: {} }));
jest.mock('react-native-worklets', () => jest.requireActual('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual<object>('react-native-reanimated/mock'),
  useReducedMotion: () => false,
  LayoutAnimationConfig: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('react-native-keyboard-controller', () =>
  jest.requireActual('react-native-keyboard-controller/jest'),
);
// The markdown renderer is a Fabric view with no view manager here: its shipped
// mock draws the source as one `Text` and each `[label](url)` as a pressable
// `Text` that calls `onLinkPress({ url })`, so a docs, legal or release-notes
// test can still find the words and press the links.
jest.mock('react-native-enriched-markdown', () =>
  jest.requireActual('react-native-enriched-markdown/jest'),
);

// Charts draw nothing here: Skia's own mock needs the CanvasKit wasm runtime,
// and component tests assert on text and presses, never on pixels (the chart
// maths is pure and tested on vitest — `components/ui/chart-math.ts`). Every
// named export resolves to a component/function that renders and returns null —
// except `then`, or anything awaiting the module would treat it as a promise
// that never settles.
const drawsNothing = () =>
  new Proxy({ __esModule: true } as Record<string | symbol, unknown>, {
    get: (target, key) => (key in target ? target[key] : key === 'then' ? undefined : () => null),
  });
jest.mock('@shopify/react-native-skia', () => drawsNothing());
jest.mock('victory-native', () => drawsNothing());

// Sentry, never the real SDK: importing it starts a cleanup interval at module scope
// (`AsyncExpiringMap`, through its time-to-display tracing) that kept a Jest worker alive
// after its suite ("A worker process has failed to exit gracefully"). Every call in
// `lib/telemetry.ts` sits behind `enabled`, false under `__DEV__`, so a test never reached it.
jest.mock('@sentry/react-native', () => ({
  init: jest.fn(),
  wrap: <T>(root: T) => root,
  setUser: jest.fn(),
  setTag: jest.fn(),
  captureException: jest.fn(),
}));
