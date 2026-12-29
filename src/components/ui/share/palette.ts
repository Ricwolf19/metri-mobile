/**
 * The share card's colours. A share card is an IMAGE — always dark, captured as
 * a PNG for the OS share sheet — so it does not follow the theme tokens, and
 * this file is the one place its hex lives (docs/ui.md "Colour"
 * lists it beside `BarGraphic.tsx` as the hex exceptions). Twin of metrifitness.com's OG card.
 */
export const SHARE = {
  bg: '#09090b',
  ink: '#fafafa',
  line: '#d4d4d8',
  muted: '#a1a1aa',
  dim: '#71717a',
  brand: '#bef82b',
  brandSoft: 'rgba(190,248,43,0.35)',
  glow: 'rgba(190,248,43,0.14)',
  /** The story's second, fainter glow, low on the other side. */
  glowSoft: 'rgba(190,248,43,0.07)',
  tile: 'rgba(255,255,255,0.05)',
  tileBorder: 'rgba(255,255,255,0.08)',
  /** A bar's empty track: a panel card's gauges, a muscle's week, a day's calories. */
  track: 'rgba(255,255,255,0.12)',
  /** The label pill laid over a progress photo. */
  scrim: 'rgba(9,9,11,0.72)',
  /** Behind the sticker's text: it reads over a bright photo as over a dark one. */
  shadow: 'rgba(0,0,0,0.6)',
} as const;
