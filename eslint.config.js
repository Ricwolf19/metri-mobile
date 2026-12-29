// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

const TESTS = ['src/**/*.test.{ts,tsx}', 'src/test/**'];

/**
 * Native and third-party modules with ONE way in: the rest of the app goes through the file named
 * here, which holds the module's traps (docs/). Types may be imported anywhere.
 */
const ONLY_IN = {
  '@sentry/react-native': ['src/lib/telemetry.ts'],
  'expo-audio': ['src/lib/sounds.ts'],
  'expo-calendar': ['src/features/calendar/sync.ts'],
  'expo-local-authentication': ['src/features/app-lock/lock.ts'],
  'expo-print': ['src/features/print/pdf.ts'],
  'expo-updates': ['src/features/release/ota.ts', 'src/lib/telemetry.ts'],
  'react-native-body-highlighter': ['src/features/training/components/BodyMap.tsx'],
  'react-native-enriched-markdown': ['src/features/docs/DocMarkdown.tsx'],
  'react-native-health-connect': ['src/features/health/health-connect.ts'],
  'react-native-notify-kit': ['src/features/notifications/rest-notification.ts'],
};

/** A later config replaces a rule's options, so each owner gets the whole list but its own module. */
const oneWayIn = (file) => ({
  '@typescript-eslint/no-restricted-imports': [
    'error',
    {
      paths: Object.entries(ONLY_IN)
        .filter(([, owners]) => !owners.includes(file))
        .map(([name, owners]) => ({
          name,
          message: `Go through ${owners[0]}: it is the one way into ${name}.`,
          allowTypeImports: true,
        })),
    },
  ],
});

const HEX = {
  message: 'Use a token: a class, useTheme() or tokenHex() (docs/ui.md "Colour").',
  selectors: [
    'Literal[value=/^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i]',
    'Literal[value=/\\[#[0-9a-f]{3,8}\\]/i]',
    'TemplateElement[value.raw=/\\[#[0-9a-f]{3,8}\\]/i]',
  ],
};
const SCROLLERS = '/^(ScrollView|FlatList|SectionList|FlashList|KeyboardAwareScrollView)$/';
const OVERSCROLL = {
  message: 'Set overScrollMode="never": Android\'s stretch swallows the next touch.',
  selectors: ['name.name', 'name.property.name'].map(
    (path) =>
      // A spread may carry it, from the caller this rule reads instead.
      `JSXOpeningElement[${path}=${SCROLLERS}]:not(:has(> JSXAttribute[name.name="overScrollMode"])):not(:has(> JSXSpreadAttribute))`,
  ),
};
const PARSE = {
  message:
    'Stored JSON outlives its shape: read it with parseJson or parseJsonArray (@/lib/safe-json).',
  selectors: ['CallExpression[callee.object.name="JSON"][callee.property.name="parse"]'],
};
const syntax = (...rules) => [
  'error',
  ...rules.flatMap(({ message, selectors }) =>
    selectors.map((selector) => ({ selector, message })),
  ),
];

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*'],
  },
  {
    // House style: prefer arrow-function expressions everywhere (components,
    // hooks, helpers) for one consistent shape across the app.
    rules: {
      'func-style': ['error', 'expression', { allowArrowFunctions: true }],
      'react/function-component-definition': [
        'error',
        { namedComponents: 'arrow-function', unnamedComponents: 'arrow-function' },
      ],
      // Live queries go through `@/db/useLiveQuery`: mandatory deps, a
      // synchronous first read and one re-query per frame. Drizzle's own hook
      // defaults `deps` to [] and re-queries once per changed row.
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'drizzle-orm/expo-sqlite',
              importNames: ['useLiveQuery'],
              message: 'Import useLiveQuery from @/db/useLiveQuery (deps are mandatory there).',
            },
          ],
        },
      ],
      // Every spoken line goes out through one helper (`@/lib/announce`).
      'no-restricted-properties': [
        'error',
        {
          object: 'AccessibilityInfo',
          property: 'announceForAccessibility',
          message: 'Speak through announce() from @/lib/announce.',
        },
        {
          object: 'Share',
          property: 'share',
          message: 'Send files with shareFile() from @/lib/share-file.',
        },
      ],
    },
  },
  {
    files: ['src/lib/announce.ts'],
    rules: { 'no-restricted-properties': 'off' },
  },
  {
    // The written rules a machine can hold, on the app's own code.
    files: ['src/**/*.{ts,tsx}'],
    ignores: TESTS,
    rules: { ...oneWayIn(), 'no-restricted-syntax': syntax(HEX, OVERSCROLL, PARSE) },
  },
  ...[...new Set(Object.values(ONLY_IN).flat())].map((file) => ({
    files: [file],
    rules: oneWayIn(file),
  })),
  {
    // Hex is allowed only where colour is data or output, never a themed surface.
    files: [
      'src/theme/**',
      'src/components/BarGraphic.tsx', // plates
      'src/components/ui/share/palette.ts', // a PNG
      'src/features/print/palette.ts', // paper
      'src/features/plan/qr-colors.ts', // a camera needs the contrast
      'src/features/training/muscle-colors.ts', // the body map's ramps
      'src/features/calculators/_shared.ts', // the result bands, the web's own
      'src/features/calculators/components/CalcChart.tsx',
      'src/features/notifications/rest-notification.ts', // drawn by Android, with no theme
    ],
    rules: { 'no-restricted-syntax': syntax(OVERSCROLL, PARSE) },
  },
  {
    // The helper, and the readers of a file the lifter picked or scanned: each catches, then
    // validates, and has to tell "unreadable" from "empty".
    files: [
      'src/lib/safe-json.ts',
      'src/features/nutrition/food-import.ts',
      'src/features/plan/import.ts',
      'src/features/plan/program-share-codec.ts',
    ],
    rules: { 'no-restricted-syntax': syntax(HEX, OVERSCROLL) },
  },
]);
