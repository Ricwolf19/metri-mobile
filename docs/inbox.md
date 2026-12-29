# The inbox (`src/features/inbox/`)

The bell in every tab's header: first steps, notes worked out from the lifter's own data, and the app's
news. Before changing what a rule reads, read that area's doc.

- **Nothing here fetches, sends or notifies.** Notes are worked out on the phone, and their marks stay in
  MMKV, never synced or exported. Reminders are `docs/notifications.md`'s.
- **The bell reads only the MMKV store**, so a header never reaches into SQLite.

## Notes

- **A rule reuses a number the app already computes**, never new maths.
- **A plan done as written is never a note.** The fatigue model stays out too: it is a model, never a
  reading to alarm on.
- **The lifter's word on a day counts**: "not training" starts from their own last calendar mark, never
  from an automatic miss.
- **Food notes leave unknown days out and say how many there were** (owner).
- **Words, never red and never "failed".**
- **A note stores data, never words**: `copy.ts` writes them at render. When its shape changes, bump
  `CACHE_VERSION`.

## Rows

- **Looking is not reading** (owner): news is read once it is opened or marked.
- **A read row is told by its weight, never by faded copy** (owner).
- **Deleting is a tap**, since Deleted gives it back. The Undo stays for the visit, because a timer would
  outrun a screen reader. A mark is announced, never toasted.

## Getting started

- **A step checks ITSELF off from rows the app already keeps**, never from a tap. So the web's roadmap is
  a note: the app cannot see a page read in the browser.
- **Seven steps at most** (owner).

## Stored ids

- **`start:<step>`, `news:<id>` and every What's new id are contracts**: never rename or reuse one.
- `inbox.dismissed` keeps its name though it now holds the deleted marks. Older marks still parse.

## What's new

**A release with something a lifter would notice adds its item on top of `whats-new.ts`.** It is curated
copy in both languages, not the changelog, and it may wait for its `version` until the release is cut.
