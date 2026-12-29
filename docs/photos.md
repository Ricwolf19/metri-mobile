# Progress photos (`src/features/photos/`, `src/app/progress/`)

Photo check-ins, their clips, the camera, the gallery import, the media export and compare.

## Where media lives

- **Progress media is local only** (ADR 0008): never synced, never written to the gallery, and only
  metadata in a JSON backup. It leaves the phone only when the lifter sends it: the share sheet, the
  media export, or the timeline's zip with its photos switched on (owner). `legal/content.ts` promises
  it: change them together.
- **Clips are silent.** `app.json` blocks the microphone and the legal page says metri never asks for it.

## Check-ins and screens

- **A photo check-in is one sitting**: at most one photo per pose, and any number of clips, each naming a
  pose or none (owner). The camera, the import and a re-tag all keep to it.
- **Replacing a photo is a hold**, wherever it is offered, since the photo there is deleted. The new file
  is written before the old one goes.
- **An import never touches a check-in already there** (owner): each day it brings is a new one.
- **A screen whose check-in or photo is gone leaves with `<LeaveTo>`**, never `<Redirect>`, which stacks
  a second timeline.
- **A new progress screen, or one that shows a photo elsewhere, asks the privacy lock**:
  `docs/small-features.md`, "The privacy lock".
- The progress card is `docs/share.md`'s, "The progress card". The timeline's zip shares this export's
  writer: `docs/import-export.md`, "The timeline export".

## Cloud media

Not built: no media code touches the network. Building an upload of photos or clips starts at
`docs/photos/cloud-media.md`.
