# Cloud media (not built yet)

Read before any progress photo or clip could touch the network. The rule until then is in
`docs/photos.md` ("Where media lives").

Nothing uploads until all of this is built. The groundwork is the size and length on every row.

- **What would go up**: a check-in's files as stored and their thumbnails, addressed by the row id,
  never the stored path. The rows join sync as a synced table (web-first,
  `docs/sync.md`). Thumbnails go first, so another device can draw the timeline before
  the files arrive.
- **Consent**: its own opt-in, apart from sync and off by default. Turning it off deletes the uploaded
  copies. The privacy lock still guards every screen that draws one.
- **Quotas**: bytes per account, from `byte_size`, with clips likely counted apart or left on the phone
  by default. Over quota nothing uploads and nothing is deleted.
- **The privacy claim** (`legal/content.ts`) changes only the day it ships, to say what goes up, when,
  and how to turn it off.
