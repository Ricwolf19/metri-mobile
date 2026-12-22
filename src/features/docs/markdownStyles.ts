import type { MarkdownStyle } from 'react-native-enriched-markdown';

import { tokenHex } from '@/theme/tokens';

const text = tokenHex('--ink-200');
const heading = tokenHex('--ink-50');
const muted = tokenHex('--ink-400');
const border = tokenHex('--ink-600');
const raised = tokenHex('--ink-700');
const surface = tokenHex('--ink-850');
const accent = tokenHex('--accent');

const REGULAR = 'Geist_400Regular';
const BOLD = 'Geist_700Bold';
const MONO = 'GeistMono_400Regular';

const body = { fontFamily: REGULAR, fontSize: 15, lineHeight: 23, color: text };
// The bold FACE with the bold weight: the weight only selects the face, so
// nothing is drawn fake-bold over it (a regular face asked for bold would be).
const headingFace = { fontFamily: BOLD, fontWeight: 'bold', color: heading };

/**
 * The dark styles of every markdown body (docs, legal, release notes) for
 * react-native-enriched-markdown, which draws native text and so takes colour
 * strings, resolved here from the theme tokens. Every key that carries a colour
 * is set, including the ones the commonmark flavour, the md4c flags and the
 * package.json opt-outs keep out of reach today (tables, task lists, math,
 * spoilers, highlights, video): the library's defaults are light-theme hex
 * (#1F2937 text, a white table, a #F9FAFB quote) and leak through any key left
 * out. Not set: admonitions (github flavour only) and syntax colours (code
 * highlighting is compiled out).
 *
 * ONE module constant: the renderer caches its normalised style by reference.
 * Sizes are dp and scale with the OS font size, as body copy must. The headings
 * step clearly over the 15 dp body (2026-12-21: an h4 at the body's size read
 * as a bold sentence), with more room above each than under it.
 */
export const MARKDOWN_STYLE: MarkdownStyle = {
  paragraph: { ...body, lineHeight: 24, marginTop: 0, marginBottom: 12 },
  h1: { ...headingFace, fontSize: 22, lineHeight: 28, marginTop: 12, marginBottom: 6 },
  h2: { ...headingFace, fontSize: 20, lineHeight: 26, marginTop: 22, marginBottom: 8 },
  h3: { ...headingFace, fontSize: 17, lineHeight: 24, marginTop: 18, marginBottom: 6 },
  h4: { ...headingFace, fontSize: 15, lineHeight: 22, marginTop: 14, marginBottom: 4 },
  h5: { ...headingFace, fontSize: 15, lineHeight: 22, marginTop: 14, marginBottom: 4 },
  h6: { ...headingFace, fontSize: 15, lineHeight: 22, marginTop: 14, marginBottom: 4 },
  strong: { fontFamily: BOLD, fontWeight: 'bold', color: heading },
  em: { fontStyle: 'italic' },
  link: { color: accent, underline: true },
  list: {
    ...body,
    marginTop: 0,
    marginBottom: 12,
    itemSpacing: 8,
    marginLeft: 16,
    gapWidth: 10,
    bulletSize: 5,
    bulletColor: text,
    markerColor: text,
    markerFontWeight: 'normal',
  },
  blockquote: {
    ...body,
    marginTop: 0,
    marginBottom: 12,
    backgroundColor: surface,
    borderColor: accent,
    borderWidth: 3,
    borderRadius: 8,
    gapWidth: 12,
    padding: 8,
  },
  code: {
    fontFamily: MONO,
    fontSize: 14,
    color: heading,
    backgroundColor: surface,
    borderColor: surface,
  },
  codeBlock: {
    fontFamily: MONO,
    fontSize: 13,
    lineHeight: 20,
    color: tokenHex('--ink-100'),
    backgroundColor: surface,
    borderColor: border,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    marginTop: 0,
    marginBottom: 12,
  },
  thematicBreak: { color: border, height: 1, marginTop: 12, marginBottom: 12 },
  strikethrough: { color: muted },
  underline: { color: text },
  highlight: { color: heading, backgroundColor: raised },
  spoiler: { color: raised },
  inlineMath: { color: text },
  math: { color: text, backgroundColor: surface },
  video: { backgroundColor: surface },
  taskList: {
    checkedColor: accent,
    borderColor: muted,
    checkmarkColor: tokenHex('--brand-contrast'),
    checkedTextColor: muted,
  },
  table: {
    fontFamily: REGULAR,
    color: text,
    headerFontFamily: BOLD,
    headerTextColor: heading,
    headerBackgroundColor: surface,
    rowEvenBackgroundColor: tokenHex('--ink-800'),
    rowOddBackgroundColor: tokenHex('--ink-800'),
    borderColor: border,
  },
};
