# Printed documents (`src/features/print/`)

The PDFs: the "Body & training report" (from `/plan`) and the "Program sheet" (from a program's screen).

- **The format is metrifitness.com's body page in print** (`@media print` in the web's `app/globals.css`),
  so a change of look belongs in both.
- **Paper says what the screen says**: the report and the sheet read through the functions the screens
  use, never a second calculation.
- **Every user string goes through `esc`**, `words` or `unbroken`. A parameter named `html` is markup a
  builder already made.
- **Lines wrap at spaces only** (owner). A name goes through `words`, and a prescription, an effort, a cue
  or a date through `unbroken`. Never add `break-all`, `break-word` or `anywhere`.
- **`pdf.ts` is the only module on `expo-print`**, and both its calls pass `PAPER_TEXT_ZOOM`.
- **A longer preset name means measuring the exercise column again** (`NAME_SHARE`).

## Checking a layout change

**Check at A4's 186 mm of content, the narrowest**: `expo-print` prints US Letter by default while the CSS
asks for A4. Print every preset in both languages, plus a custom program of long names, through Chromium
with Android's fonts (Roboto, Droid Sans Mono) and through WebKit, and look at every page.
