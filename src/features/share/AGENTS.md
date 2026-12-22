# Share cards (`src/features/share/`, `src/components/ui/share/`)

The PNG cards a lifter posts: a session, a metric, a day of food, a calculator's result, their
progress photos. A PDF is `src/features/print/`. Before touching the progress card read
`src/features/photos/AGENTS.md` too.

## Share cards

- **A card is a PNG built on the phone and leaves only through the OS share sheet the lifter
  opens.** `useShareCard` is the only capture and has two callers, `CardComposer` and
  `/progress/share`: a new card joins a composer. Nothing is uploaded.
- **Every card leaves at a fixed 1080 px width**, never the screen's density. Lay it out
  `CARD_WIDTH` wide (`share/formats.ts`) and let the preview (`ScaledCard`) only DRAW it scaled.
- **Draw with native views and SVG**: view-shot may not capture a Skia canvas. All text is
  `CardText`, which ignores the OS font size, since a fixed-size image must not overflow.
- **Colours come from `share/palette.ts`**: a card is always dark, never a themed surface.
- **No card draws a muscle map (owner).**
- **Trim lists in the model, before the template sees them** (`PANEL_FIT`, sized against
  `PANEL_SIZES`), with "+n more" where the count matters. Change the two together.

## The session card

- **ONE template in three styles, story or square (owner)**: `ShareCard`, filled by
  `sessionShareModel`. Never add a template per exercise, plan or day.
- **The card and the summary screen read the same**: records, sets and reasons come from the
  summary's own helpers (`sessionRecords`, `setText`, `recordReason`), never a second wording.
- **A session with no record is not offered the records style** (`shareLooks`): a card that says
  "no records" is nobody's post.
- **The sticker keeps its alpha**, to lay over the lifter's own photo, and its own shape in every
  format. The `Checkerboard` behind it belongs to the preview, never to the PNG.

## Panel cards

The session card's frame with another body (owner), dispatched on `model.look`: a calculator's
result, a day and a week of food, a trend, the week's muscles.

- The models are pure and live beside their feature (`calculators/share-model.ts`,
  `nutrition/share/models.ts`, `share/metrics/models.ts`). Numbers go through the number format and
  dates arrive written.
- **An unknown value is never drawn as zero**: an unlogged day is a stub and a trend breaks at a
  gap.
- **A body weight card shows CHANGES by default**, and prints the weight only under "Full", like the
  progress card.
- Add one with a `ShareCardButton` or a `CardShareSheet`, which build their pages only once opened.

## The progress card

- **Photos may be shared when the lifter composes the card (owner)**: `/progress/share`,
  `ProgressShareCard`, from 1 to 4 check-ins of ONE pose.
- **It prints changes; a body weight only when "Full" is picked.**
- "Hide face" is a blurred native copy clipped to a band, so the capture keeps it.
- It lives in `features/photos/components/` because it needs `AlignedPhoto` and `mediaUri`, and `ui`
  never imports features.
