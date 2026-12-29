# Share cards (`src/features/share/`, `src/components/ui/share/`)

The PNG cards a lifter posts: a session, a metric, a day of food, a calculator's result, their progress
photos. A PDF is `docs/print.md`. Before touching the progress card read `docs/photos.md` too.

- **A card is built on the phone and leaves only through the share sheet the lifter opens.** Nothing is
  uploaded. A new card joins a composer (`CardComposer`), never a capture of its own.
- **Draw with native views and SVG**: the capture may miss a Skia canvas. All text is `CardText`, and all
  colour `share/palette.ts`, since a card is a fixed-size image and always dark.
- **Trim a list in the model, before the card sees it** (`PANEL_FIT`, measured against `PANEL_SIZES`).
- **No card draws a muscle map** (owner).
- **A session is ONE template in three styles, story or square** (owner). Never add one per exercise, plan
  or day.
- **Every other card is that same frame with another body** (owner).
- **A card says what its screen says**: a session's records, sets and reasons come from the summary's own
  helpers, never a second wording.
- **A body weight card shows CHANGES by default**, the progress card included, and prints the
  weight only under "Full".
- **An unknown value is never drawn as zero.**

## The progress card

- **Progress photos may be shared when the lifter composes the card** (owner; `/progress/share`). That
  card lives in `features/photos/components/`, because `ui` never imports features.
