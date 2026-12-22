/** @type {import('tailwindcss').Config} */

// metri brand palette — derived from the logo (lime accent on near-black)
// plus a cool, slightly blue-tinted dark scale ("ink")
module.exports = {
  content: ['./src/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
  darkMode: 'class',
  theme: {
    extend: {
      // NativeWind's rem is 14 dp here (its metro `inlineRem` default), so the
      // stock rem steps come out short: `h-11` would be 38.5 dp, not the 44 dp
      // touch floor the components are written against. The three steps that
      // size controls are pinned to exact dp (`px` is dp in NativeWind); every
      // other step stays rem-based (× 14). `tailwind-config.test.ts` guards it.
      spacing: {
        10: '40px',
        11: '44px',
        12: '48px',
      },
      // Type is NOT rem-based (owner's report, 2026-12-21): at a 14 dp rem the
      // stock steps came out ~12.5 % small (`text-xs` 10.5 dp, `text-sm` 12.25,
      // `text-base` 14), under Material's 12 sp floor and its 14 sp body. Each
      // size is pinned to Tailwind's nominal px (= dp) with its line height, and
      // the `leading-*` steps to the px they name, so a hand-written
      // `text-sm leading-5` keeps Tailwind's 14/20. Spacing above stays rem.
      fontSize: {
        xs: ['12px', { lineHeight: '16px' }],
        sm: ['14px', { lineHeight: '20px' }],
        base: ['16px', { lineHeight: '24px' }],
        lg: ['18px', { lineHeight: '28px' }],
        xl: ['20px', { lineHeight: '28px' }],
        '2xl': ['24px', { lineHeight: '32px' }],
        '3xl': ['30px', { lineHeight: '36px' }],
        '4xl': ['36px', { lineHeight: '40px' }],
        '5xl': ['48px', { lineHeight: '1' }],
        '6xl': ['60px', { lineHeight: '1' }],
      },
      lineHeight: {
        3: '12px',
        4: '16px',
        5: '20px',
        6: '24px',
        7: '28px',
        8: '32px',
        9: '36px',
        10: '40px',
      },
      colors: {
        // Primary accent — the dumbbell green from the logo.
        lime: {
          DEFAULT: '#bef82b',
          50: '#f7fee7',
          100: '#ecfccb',
          200: '#dcf8a6',
          300: '#cef47a',
          400: '#bef82b', // brand
          500: '#a3e635',
          600: '#84cc16',
          700: '#65a30d',
          800: '#4d7c0f',
          900: '#3f6212',
        },
        // Cool neutrals for surfaces and text. Values come from CSS variables so
        // they swap per theme (see src/theme/tokens.ts + ThemeProvider). `950`
        // stays constant — it's the dark text used on the lime accent.
        ink: {
          DEFAULT: '#0b0d12',
          950: '#08090d',
          900: 'rgb(var(--ink-900) / <alpha-value>)', // app background
          850: 'rgb(var(--ink-850) / <alpha-value>)',
          800: 'rgb(var(--ink-800) / <alpha-value>)', // cards / surfaces
          750: 'rgb(var(--ink-750) / <alpha-value>)',
          700: 'rgb(var(--ink-700) / <alpha-value>)', // raised surfaces
          600: 'rgb(var(--ink-600) / <alpha-value>)', // borders
          500: 'rgb(var(--ink-500) / <alpha-value>)',
          400: 'rgb(var(--ink-400) / <alpha-value>)', // muted text
          300: 'rgb(var(--ink-300) / <alpha-value>)', // secondary text
          200: 'rgb(var(--ink-200) / <alpha-value>)',
          100: 'rgb(var(--ink-100) / <alpha-value>)',
          50: 'rgb(var(--ink-50) / <alpha-value>)',
        },
        // Accent TEXT that must stay legible on the current surface (lime on dark,
        // a darker green on light).
        accent: 'rgb(var(--accent) / <alpha-value>)',
        // Accent FILL for buttons/CTAs — calmer green on white so it isn't neon.
        accentFill: 'rgb(var(--accent-fill) / <alpha-value>)',
        // Brand (metrifitness.com parity): lime CTA/active color + its contrast text.
        brand: 'rgb(var(--brand) / <alpha-value>)',
        brandContrast: 'rgb(var(--brand-contrast) / <alpha-value>)',
        // Informational signal (a per-side tag, "a load detail is saved"):
        // distinct from lime, which already means active / selected.
        info: 'rgb(var(--info) / <alpha-value>)',
        // Secondary "PR" orange — used sparingly (mirrors web --flame).
        flame: '#ff6b35',
      },
      borderRadius: {
        // metrifitness.com tokens: sharper "Zed/Better Auth" feel. Scale: field <
        // card < sheet; the docked bars are square, edge to edge.
        field: '0.5rem', // buttons, inputs, selects
        card: '0.625rem', // cards / surfaces
        sheet: '1.5rem', // bottom sheets (top corners)
      },
      fontFamily: {
        // Geist, mapped per weight — RN does not synthesize weights from one file,
        // so each weight needs its own family (see _layout useFonts).
        sans: ['Geist_400Regular'],
        'sans-medium': ['Geist_500Medium'],
        'sans-semibold': ['Geist_600SemiBold'],
        'sans-bold': ['Geist_700Bold'],
        mono: ['GeistMono_400Regular'],
        'mono-medium': ['GeistMono_500Medium'],
      },
    },
  },
  plugins: [],
};
