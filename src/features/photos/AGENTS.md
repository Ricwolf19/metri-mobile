# Progress photos (`src/features/photos/`)

Read with the root `AGENTS.md`. The privacy lock over these screens is in
`src/features/AGENTS.md`, the progress share card in `src/features/share/AGENTS.md`.

- **Progress media** (`features/photos/`) is LOCAL-ONLY: never synced, never in a data export's
  files (the JSON backup carries metadata only), never written to the gallery. It leaves the
  phone only when the lifter sends it themselves: the OS share sheet (a clip, a progress card),
  the media export below (owner's call, 2026-12-10), or the Metrics timeline's zip when its
  "Include progress photos" is switched on (owner's request, 2026-12-21; it reuses `writeZips`
  with the timeline's JSON as an extra file, and each `ExportFile` carries its row's `id` so the
  JSON names its path — `src/features/plan/AGENTS.md`, "The timeline export"). SQLite holds rows and the PATH of each file
  in `documents/progress/`; it never stores an image or a clip. A path is
  resolved by its file NAME at read (`mediaUri`, `media-path.ts`) because an app container can
  move — never render a stored `uri`/`thumbUri` directly. A CHECK-IN (`progress_checkins`, one
  sitting, a local date that is not unique) holds at most ONE photo per pose — `POSES` is
  front, back, left, right, flex in capture order (stored: add, never rename) — and any number of
  clips, each naming a pose or none (owner's call, 2026-12-10: a clip of the back pose is worth
  finding by it); a retake replaces the pose's PHOTO (new files first, then the old ones go) and
  never a clip, `setMediaPose` swaps photos, and deleting the last item deletes the check-in. The
  table keeps its first name, `progress_photos`, because `progressPhotos` is an export key; `kind`
  tells a photo from a clip. Rows written before check-ins carry `checkin_id` NULL until
  `adoptLegacyPhotos` (idempotent, run by `useProgressLog` on mount) files them one check-in per
  local day. Photos are re-encoded at 2160 px on the long edge with a 600 px thumbnail; a clip is
  copied as recorded with a poster frame from `expo-video` (`thumbUri` '' when none could be
  read). Numbers beside a photo are READ from the body log, never stored on it: the 7-day average
  ending that day, the key tape site from the last 14 days, the phase and its week (`stats.ts`),
  worded once in `format.ts`. Every read is owner-scoped: the routes are deep-linkable.
- **What each item takes** (owner's call, 2026-12-10, ahead of cloud media). `byte_size` is the
  file and its thumbnail together, measured when the item is saved (`media.ts` stats the copies it
  just wrote) and, for a clip, `duration_ms` from the picker or else the player that reads its
  poster. Rows from before the column carry NULL until `backfillMediaSizes` (run by
  `useProgressLog` on mount beside the adoption) stats their files once, in one transaction — a
  file that is gone is 0, so it never runs again for that row. A size is shown, never a decision:
  each check-in card and the check-in screen carry theirs, the timeline's foot the total
  (`bytesText`: 1000-based KB, MB, GB). Clips dominate: one is recorded at `CLIP_BITRATE` (8 Mb/s,
  about 1 MB a second, so a full 3 minutes is about 180 MB — `videoBitrate`, and on iOS the `avc1`
  codec, without which the bitrate is ignored), where a photo is 0.5–1 MB with its thumbnail.
- **The progress screens.** The timeline (`/progress`) is a FlashList of month headings and
  check-in cards, filtered by pose or clips (`filterTimeline`); its bar holds the two ways in, the
  gallery import and the camera, and so does the empty page, which explains a check-in. Its foot
  (`MediaStorage`) counts the photos and clips, totals what they take, exports them and starts
  picking check-ins. PICKING (a long press on a card, its "Select" accessibility action, or the
  foot's button) checks cards with a tap; the bar's actions step aside and a docked
  `SelectionBar` holds the count and size, all or none, Done, and the delete — a `<HoldButton>`
  (`deleteCheckins`: the rows in one transaction, then the files). Back while picking stops
  picking. A check-in (`/progress/checkin/[id]`) shows the five pose slots, each with the moment its
  photo was taken under it — the time, and the day too when it is not the check-in's
  (`takenOnCheckinDay`; owner's request, 2026-12-21) — an empty one opening the camera on that
  pose, its clips, the date and a note (a form), and deletes with a hold. The viewer
  (`/progress/[id]`) says when the item was taken (date and time), and over a posed photo holds
  the check-in's five poses as a strip (`PoseBrowser`): a tap shows that pose in place, an empty
  one opens the camera on it. It re-tags a photo's pose, and "Replace this pose" changes that one
  photo alone, the rest of the check-in kept: "Retake this pose" opens the camera on it, "Pick one
  from the gallery" shows the pick in a sheet (`ReplacePhotoSheet`) where the replace is a
  `<HoldButton>`. Either goes through `addMedia` — the new files first, one transaction swaps the
  rows, then the old files go — so a cancel (the camera left, the sheet closed) or a failure
  keeps the photo there was, and nothing is orphaned. While a replace is under way the viewer
  FOLLOWS the pose (check-in + pose) to its new row instead of finding its photo gone and leaving.
  A clip plays muted and looping at 0.25/0.5/1× and tags its pose (or "No pose"); "Share clip"
  hands the file to the OS sheet.
- **The camera** (`/progress/capture`) shoots every pose in one 3:4 frame (`ratio="4:3"`), walking
  `POSES` (`poseAfterSave`), front camera first. The pose strip shows in BOTH modes and while a
  shot is in review, so a shot can be re-tagged before Use (owner's report, 2026-12-10: in clip
  mode the pose could not be switched); clip mode adds "No pose" and opens on it, and switching
  to photos with none picks the next missing pose (`poseOnModeSwitch`). **The overlay** (owner's
  request, 2026-12-21: an example of how to stand, not last time's photo): a switch under the
  frame picks the POSE GUIDE — a figure drawn in the app for each pose (`pose-guide.ts`, SVG in
  the frame's own 300 × 400 box: front and back standing with the arms a little out, each side
  in profile, the flex a front double biceps; never a bitmap) with one or two lines on how to
  stand (`capture.howTo.*`) under the frame — or LAST PHOTO, the same pose from an EARLIER
  check-in (`ghostFor`: never this one, never a later one, never a file that is gone or fails to
  draw). The eye in the bar shows or hides it, and a strength slider sets it, defaulting to 10 %
  ("a reference only"); source, shown and strength are remembered on the device
  (`settings.getCaptureOverlay`, read through `readOverlayLook`, `OVERLAY_DEFAULT`). The guide is
  a light outline on a dark edge whose LINE never drops below half (`guideLook`: the strength is
  its fill), so it reads on any camera image; last time's photo is simply that opaque. Both are
  touch-through and FLIPPED on the front camera to match the mirrored preview — the saved photo is
  never mirrored. With "Last photo" picked and none to draw, nothing is laid over, the strength
  hides and the hint says there is nothing to line up with (owner's report, 2026-12-10: a later
  check-in's photo stood in for "last time"); the switch itself always stays. A shot of a pose
  the check-in already holds is saved with a HOLD (Replace photo), since the one there is
  deleted; a new pose is a plain Use. A gallery photo keeps the moment its file says
  (`pickPhotoFromLibrary` + `pickedTakenAt`, EXIF then the file name, as the import reads it),
  else it is taken now. Opened on a pose the named check-in holds (the viewer's "Retake this
  pose"), the camera goes back once that pose is replaced instead of walking the missing ones. A
  A
  check-in is created by the first SAVE, in the same transaction as its first photo (`addMedia`
  with `{ checkinId: null, date }`; today's latest is reused), so leaving the camera — or a save
  that fails — leaves nothing behind. Clips are silent (`mute`; the plugin strips the
  microphone) and stop at `CLIP_MAX_MS` (3 minutes, owner's call 2026-12-10; it was 15 s); a
  saved clip keeps the camera open for the next. A gallery clip over 3 minutes is refused with
  the reason (`CLIP_IMPORT_MAX_MS`). The self-timer (3/5/10 s) ticks with `timerTick`, a haptic
  tick and an announcement.
- **Importing from the gallery** (`/progress/import`, owner's call 2026-12-10). The system picker
  opens on arrival, many photos and clips at once (`pickManyFromLibrary`, through
  `keepUnlockedWhile`); "Add more" opens it again, the same item never twice (known by the
  library's `assetId`: the picker hands every pick back as a new file). Each item's day is
  its EXIF capture stamp, else a camera's file name (`PXL_20261103_…`, `IMG_20261103_…`,
  `import-plan.ts`), else ONE date the lifter picks for all the undated (today until then). Each
  day becomes a NEW check-in — never merged into one already there, so an import replaces
  nothing. One tap tags a pose under each item: one photo per pose per day, a clash swaps
  (`tagDraft`), and a second photo of a pose stays "No pose" (the check-in's "Without a pose", to
  tag later in the viewer); clips take any pose. Clips over 3 minutes are left out with a toast.
  Import runs `importCheckins` behind the `<BlockingOverlay>` with a running count, ALL OR NOTHING:
  every file is re-encoded or copied first (the photo and clip rules above), then one transaction
  writes the check-ins and rows; any failure deletes every file already written, and an item that
  could not be read is marked in red. Leaving with items picked asks first (`useUnsavedGuard`).
- **Exporting the media** (owner's call, 2026-12-10). The timeline's foot copies every photo and
  clip out as a tree a person can read without metri: `metri-progress-<today>/<date>/front.jpg`,
  `photo-1.jpg` (no pose), `clip-1.mp4` (by time), a second check-in on a day in `<date>-2`, and
  at the root `manifest.json` + `manifest.csv` (date, folder, file, kind, pose, note, that day's
  weigh-in in kg, taken at, length, bytes; `media-export.ts`, pure). On ANDROID the lifter picks a
  folder (the Storage Access Framework, `Directory.pickDirectoryAsync`) and the tree is written
  into it: each file is staged under its export name in the cache and copied in, since SAF can
  neither rename nor copy onto a file; a failure removes the folder it made, and when the provider
  refuses that, the toast names the half-written folder (`LeftoverFolderError`) so it is never
  found later unexplained. On iOS the tree is a
  STORED zip (fflate's streaming `Zip`, read in 1 MB chunks so hundreds of clips never sit in
  memory), split at whole check-ins past 2 GB (`PART_BYTES`: no ZIP64), each part with its own
  manifest, handed in turn to `shareFile` ("Save to Files") and deleted after. Both run behind the
  overlay with a running count; a file no longer on the phone is skipped and counted.
- **Compare** (`/progress/compare`) is side by side, a wipe, a fade or a grid of four, over one
  pose, with the change in days, weekly-average weight and key tape site under it. A photo's
  `MediaAlign` is edited only there (side by side, or the After photo in a fade), clamped by
  `align.ts` so the photo always covers its frame, and the share card draws the same geometry. A
  progress screen whose subject is gone leaves with `<LeaveTo>` (`dismissTo` on focus), never
  `<Redirect>`, which replaced and stacked a second timeline.

## Cloud media (not built yet)

Nothing here is built and no media code touches the network; the privacy claim above stays true
until all of it is. The groundwork is the size and length on every row.

- **What would go up**: a check-in's files exactly as stored (the re-encoded photo, the clip as
  recorded) and their thumbnails, addressed by the row id, never the stored path; the rows
  themselves would join sync as a synced table (web-first, `src/features/sync/AGENTS.md`), with
  `byte_size` telling the uploader what it owes before it starts. Thumbnails first, so another
  device can draw the timeline before the files arrive.
- **Consent**: its own opt-in, separate from sync and off by default — a lifter can sync training
  and keep every photo on the phone. Turning it off deletes the uploaded copies. The privacy lock
  still guards every screen that draws one.
- **Quotas**: media is the only data that grows by megabytes a week (a 3-minute clip is about 180
  MB). A quota per account (bytes, from `byte_size`), shown against the totals the timeline
  already draws, with clips likely counted apart or left on the phone by default; over quota
  nothing uploads, nothing is deleted.
- **The privacy claim** (`legal/content.ts`, root "Privacy claims are code") changes only the day
  it ships, to say what goes up, when, and how to turn it off.
