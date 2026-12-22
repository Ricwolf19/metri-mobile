# Progress photos (`src/features/photos/`)

Check-ins, their photos and clips, the camera, the import, the export and compare. Read
`src/features/AGENTS.md` before touching the privacy lock over these screens, and
`src/features/share/AGENTS.md` before the progress card.

## Where media lives

- **Progress media is LOCAL-ONLY**: never synced, never written to the gallery, and only metadata in a
  JSON backup. It leaves the phone only when the lifter sends it: the OS share sheet, the media export,
  or the Metrics timeline's zip with its photos switched on (owner). `legal/content.ts` says so: change
  them together.
- **SQLite holds rows and paths, never an image.** Files live in `documents/progress/`. Render a path
  only through `mediaUri`, which trusts its file NAME: an app container can move.
- **Every read is owner-scoped**, because the routes are deep-linkable.
- **`POSES` are stored**: add, never rename. The table stays `progress_photos`, since `progressPhotos`
  is an export key.
- **Numbers beside a photo are READ from the body log, never stored on it** (`stats.ts`), and worded
  once in `format.ts`.
- **A clip's bitrate needs a codec named on iOS** (`avc1`), or it is ignored. A full three-minute clip
  is about 180 MB, so clips dominate storage.
- `byte_size` is shown, never a decision. Rows older than the column are measured once
  (`backfillMediaSizes`), and photos older than check-ins filed once (`adoptLegacyPhotos`), both on
  mount in `useProgressLog`.

## Check-ins

- **A check-in is one sitting**: at most ONE photo per pose and any number of clips, each naming a pose
  or none (owner). Its date is not unique. Deleting its last item deletes it.
- **A photo for a pose already held replaces it, and never a clip.** Write the new files first, swap
  the rows in one transaction, then delete the old files (`addMedia`), so a cancel or a failure keeps
  the photo there was.
- **Replacing one is a hold**, in the camera and in `ReplacePhotoSheet`, since the photo there is
  deleted. The viewer then FOLLOWS the pose to its new row instead of finding its photo gone.
- **A check-in is created by the first SAVE**, in the same transaction as its first item, so leaving the
  camera leaves nothing behind.
- **A screen whose subject is gone leaves with `<LeaveTo>`**, never `<Redirect>`, which stacked a second
  timeline.

## The camera

- **The overlay is a reference only (owner)**: a drawn pose guide or last time's photo, faint by
  default, remembered on the device. The guide is SVG, never a bitmap of a person, and its line never
  drops below half strength.
- **"Last photo" is the same pose from an EARLIER check-in** (`ghostFor`), never a later one or this
  one; with none, the hint says so and nothing stands in.
- **The overlay is flipped with the front camera's mirrored preview; the saved photo never is.**
- **The pose strip shows in both modes and in review (owner)**, so a shot can be re-tagged before Use.
- **Clips are silent**: the camera is `mute` and `app.json` asks for no microphone. They stop at
  `CLIP_MAX_MS` (owner), and a longer gallery clip is refused with the reason.

## Importing from the gallery

- **Each day becomes a NEW check-in, never merged into one already there (owner)**, so an import
  replaces nothing.
- **A photo's day is its EXIF stamp, else a camera's file name, else ONE date the lifter picks** for all
  the undated (`import-plan.ts`).
- **All or nothing** (`importCheckins`): every file is written first, then one transaction; any failure
  deletes the files already written.
- "Add more" recognises an item by the library's `assetId`: the picker returns every pick as a new file.
- **Every picker runs through `keepUnlockedWhile`**, or the trip to it relocks the section on Android.

## Exporting the media

- **The tree reads without metri (owner)**: a folder per check-in date, files named by pose, and a
  manifest in JSON and CSV (`media-export.ts`, pure).
- **Android writes into a folder the lifter picks.** SAF can neither rename nor copy onto a file, so
  each is staged under its export name first. When a failure's cleanup is refused, the toast names the
  half-written folder (`LeftoverFolderError`).
- **iOS streams a STORED zip**, read in chunks so memory stays flat, and split at whole check-ins past
  `PART_BYTES` (no ZIP64).
- A file no longer on the phone is skipped and counted.
- The Metrics timeline's zip reuses `writeZips`; each `ExportFile` carries its row's `id` so that JSON
  can name its path. Read `src/features/plan/AGENTS.md`, "The timeline export", before changing either.

## Compare

- **`MediaAlign` is edited only here**, clamped by `align.ts` so the photo always covers its frame, and
  the share card draws the same geometry.

## Cloud media (not built yet)

No media code touches the network, and the privacy claim above stays true until all of this is built.
The groundwork is the size and length on every row.

- **What would go up**: a check-in's files as stored and their thumbnails, addressed by the row id,
  never the stored path. The rows join sync as a synced table (web-first,
  `src/features/sync/AGENTS.md`). Thumbnails go first, so another device can draw the timeline before
  the files arrive.
- **Consent**: its own opt-in, apart from sync and off by default. Turning it off deletes the uploaded
  copies. The privacy lock still guards every screen that draws one.
- **Quotas**: bytes per account, from `byte_size`, with clips likely counted apart or left on the phone
  by default. Over quota nothing uploads and nothing is deleted.
- **The privacy claim** (`legal/content.ts`) changes only the day it ships, to say what goes up, when,
  and how to turn it off.
