/**
 * Theme tokens as space-separated RGB channels (so Tailwind's `<alpha-value>`
 * opacity modifiers work, e.g. `bg-ink-800/60`). `tailwind.config.js` maps the
 * `ink.*` / `accent` / `brand` colors to `rgb(var(--x) / <alpha-value>)`, and the
 * ThemeProvider installs these values via NativeWind's `vars()`.
 *
 * Values mirror metrifitness.com's neutral "zinc" ink scale + lime brand (its
 * globals.css) so mobile and web share one design system. The app is dark
 * only: the light scale and the system/light/dark picker were removed on
 * 2026-10-20 (`settings.theme` is a retired key), so there is ONE table.
 *
 * `ink-950` is intentionally NOT a variable (kept constant near-black in
 * `tailwind.config.js`). `--accent*` are kept as lime for now (legacy alias of
 * `--brand`); screens migrate `accent`→`brand` in the UI refactor.
 */
export const THEME_VARS: Record<string, string> = {
  '--ink-900': '9 9 11', // app background
  '--ink-850': '13 13 16',
  '--ink-800': '18 18 21', // cards / surfaces
  '--ink-750': '24 24 27',
  '--ink-700': '32 32 36', // raised surfaces
  '--ink-600': '42 42 47', // borders, hairlines
  // 500 and 400 are TEXT tones: both clear 4.5:1 on ink-900/850/800 (retuned
  // 2026-11-09 from 63/113, which read 1.91 and 4.12). 500 is the faint one
  // (captions, hints, future days); a hairline that used it belongs on 600.
  // Still short on ink-700 (3.93) and ink-750 (4.29): faint text never sits there.
  '--ink-500': '124 124 134',
  '--ink-400': '136 136 146', // muted text
  '--ink-300': '161 161 170', // secondary text
  '--ink-200': '212 212 216',
  '--ink-100': '228 228 231',
  '--ink-50': '245 245 247', // primary text
  '--accent': '190 248 43', // lime-400 — accent text
  '--accent-fill': '190 248 43', // lime-400 — button/CTA fills
  '--brand': '190 248 43', // lime-400 — CTA / active
  '--brand-contrast': '8 9 13', // ink-950 — text on brand fills
  '--info': '56 189 248', // sky-400 — informational, never "active"
  // Tailwind's own red-500, which the `red-500` classes still read: listed so
  // what is painted with it can be computed (a tinted row's fill under an edge
  // fade, `edge-fade.ts`; the hold button's soft leading edge).
  '--red-500': '239 68 68',
  // Tailwind's own red-400, the `text-red-400` of an error or a sign-out: listed
  // so a glyph beside that text (an icon's `color`) is the same red.
  '--red-400': '248 113 113',
  // Tailwind's own amber-400, the warning `Notice`'s glyph beside its amber card.
  '--amber-400': '251 191 36',
  // Nutrition's data colours (2026-12-01), Tailwind stock tones that clear 3:1 on the
  // card: each names a SERIES (a meal, a macro, water), never a state, so none is a state's
  // own tone — lime (active), the info sky-400, red (no red on food); `colors.test.ts` holds it.
  // Mapped in `nutrition/colors.ts`.
  '--meal-breakfast': '253 186 116', // orange-300
  '--meal-lunch': '125 211 252', // sky-300
  '--meal-dinner': '165 180 252', // indigo-300
  '--meal-snack': '249 168 212', // pink-300
  '--meal-other': '161 161 170', // zinc-400: the catch-all reads neutral
  '--macro-protein': '45 212 191', // teal-400
  '--macro-carbs': '251 191 36', // amber-400
  '--macro-fat': '192 132 252', // purple-400
  '--water': '96 165 250', // blue-400
  // Nutrition's STATUS colours (owner's call, 2026-12-10): how far a day's calories or a macro
  // sit from the target, a layer over the series above, never one of them. Tailwind stock tones
  // that clear 4.5:1 on the card and the page (they colour words too): within 10 % good, 10–20 %
  // caution, past 20 % alert. Mapped in `nutrition/colors.ts`; `colors.test.ts` holds them.
  '--status-good': '74 222 128', // green-400
  '--status-caution': '251 146 60', // orange-400
  '--status-alert': '248 113 113', // red-400, the error red
  // The body check-in's REGION colours (owner's request, 2026-12-21): where a tape site sits —
  // upper body, waist and hips, legs — on its marker and its group's heading, always beside the
  // name. A series like nutrition's, so never lime, sky or red; Tailwind stock tones that clear
  // 3:1 on the card and the page. Mapped in `body/sites.ts`; `sites.test.ts` holds them.
  '--region-upper': '196 181 253', // violet-300
  '--region-middle': '252 211 77', // amber-300
  '--region-legs': '94 234 212', // teal-300
};

const channels = (token: string): number[] => (THEME_VARS[token] ?? '0 0 0').split(' ').map(Number);

/** `#rrggbb` for a token, for props that take a colour string (icon `color`, RemoteViews). */
export const tokenHex = (token: string): `#${string}` =>
  `#${channels(token)
    .map((c) => c.toString(16).padStart(2, '0'))
    .join('')}`;

/** `rgba(r,g,b,a)` for a token: a translucent tint where no class can reach. */
export const tokenRgba = (token: string, alpha: number): string =>
  `rgba(${channels(token).join(',')},${alpha})`;

/** Android's press ripple on a dark row (the header menu's entries): a faint light wash. */
export const PRESS_RIPPLE = tokenRgba('--ink-50', 0.08);

/**
 * Text selection. The highlight is TRANSLUCENT brand: an opaque lime behind
 * ink-50 text read 1.16:1, the selected word vanished. Android paints the
 * highlight exactly as given and derives the caret and handles from it unless
 * told otherwise, so the caret stays opaque on its own prop (theme-context
 * picks per platform). Pure on purpose: the widget imports this file headless.
 */
export const TEXT_SELECTION = {
  highlight: tokenRgba('--brand', 0.4),
  caret: tokenHex('--brand'),
} as const;

/** React Navigation theme colors (used for the native nav shell). */
export const NAV_COLORS = {
  background: '#09090b',
  card: '#09090b',
  text: '#f5f5f7',
  border: '#2a2a2f',
} as const;
