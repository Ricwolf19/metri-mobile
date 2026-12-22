# Printed documents (`src/features/print/`)

The PDFs: the "Body & training report" (from `/plan`) and the "Program sheet" (from a program's
screen).

## Printed documents

- **The format is metrifitness.com's body page in print** (`@media print` in its `globals.css`), so a
  change of look belongs in both.
- **Paper says what the screen says.** The report reads the body log through `useBodyLog` and the
  body map's own balance; the sheet expands each week through `splitPreview`, as a session does.
- **The HTML builders are pure.** Every user string goes through `esc`; a parameter named `html` is
  markup a builder already made.
- **`pdf.ts` is the only module importing `expo-print`.** Closing the print dialog or the share sheet
  is an answer, never a `captureError`; any other print failure is reported and toasted.
- Values over a chart are HTML laid on the SVG, since SVG text scales with the drawing.

## Paper never cuts a word

- **Lines wrap at spaces only (owner).** A name a column may wrap goes through `words`; a
  prescription, an effort, a cue or a date through `unbroken`. Chromium breaks after a hyphen, a dash
  or a slash even before a digit. Never add `break-all`, `break-word` or `anywhere`.
- **Both `expo-print` calls pass `PAPER_TEXT_ZOOM`**: Android's WebView scales the page's text by the
  phone's font size and not its boxes.
- **Check layouts at A4's 186 mm of content, the narrowest**: expo-print prints on US Letter by
  default while the CSS asks for A4.

## The program sheet's grid

- **Every table shares ONE column grid (`tableGrid`)**, so a phase's last weeks sit under its first
  ones instead of stretching across the page.
- **The exercise column fits the longest preset name on one line** in Roboto and SF Pro
  (`program-sheet.ts` has the measures). A longer preset name means measuring again.
- **A row's boxes stay level**: scheme and effort share a line only when every week of the row fits
  `INLINE_CHARS`.

## Checking a layout change

Print every preset in both languages, plus a custom program of long names, through Chromium with
Android's fonts (Roboto, Droid Sans Mono) and through WebKit, and look at every page.
