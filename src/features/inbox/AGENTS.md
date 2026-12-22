# The inbox (`src/features/inbox/`)

The bell in every tab's header and what it opens: first steps, notes worked out from the lifter's own
data, and the app's news. Before changing what a rule reads, read that area's `AGENTS.md`: training
(Analytics, Adherence), metrics (the week's sets), nutrition (the reports), body.

## Offline and private

- **Nothing here fetches or sends.** Notes are worked out on the phone from SQLite, the marks stay in
  MMKV, never synced or exported, and metrifitness.com is only opened as a link. The inbox sends no push
  notification: reminders belong to `features/notifications`.

## The bell and its rows

- **The badge counts only what is unread**: notes, first steps neither done nor read, and unseen news.
  A screen reader hears the count in the bell's name.
- **Unread is a dot AND the word AND a bold title.** A read row is told by its weight, never by faded
  copy (owner): only its glyphs go to ink-500.
- **Every row carries its actions as buttons (owner)**, siblings of its text button and never nested
  in it, each named with the row's title.
- **Deleting is a tap**, since Deleted gives it back. The Undo row stays for the visit: a timer would
  outrun a screen reader and a toast would draw under the Modal. "Clear all" is a `HoldButton`, for
  nothing brings those back. Every mark is announced, never toasted.
- **Close the sheet before pushing a screen**: a Modal stays drawn over a push. A web page opens with
  the inbox left open.

## Unread, Read and Deleted

- **Each segment has the three sections (owner)**, Deleted folded on every visit. A section's bulk
  action acts on its own rows only.
- **Looking is not reading (owner)**: news is read once opened or marked, or "Mark as unread" could
  never hold.

## Getting started

- **Each step checks ITSELF off from rows the app already keeps** (`startedSteps`), never from a tap.
  So the web roadmap is a note, not a step: the app cannot see a page read in the browser.
- **Seven steps at most (owner)**, a short list, gone once nothing listed is left to do.
- A new step needs its read in `inbox.repo.ts` and its tables in `STEP_TABLES`, or it leaves the bell
  a day late.
- **`start:<step>` ids are a contract**: never rename one.

## Notes

- **Every rule reuses a number the app already computes**, never new maths, and every threshold is a
  named constant with its reason beside it (`rules.ts`).
- **A plan done as written is never a note**: too much volume must pass both the weekly target and
  what the phase plans for that muscle. The fatigue model stays out on purpose: it is a model, never a
  reading to alarm on.
- **The lifter's word on a day counts**: "not training" starts from their own last calendar mark too,
  never from an automatic miss, and never fires before a first session.
- **Food notes need enough logged days and leave unknown days out**, saying how many there were, since
  they may explain the result (owner).
- **Words, never red and never "failed"**: over or under is said as the diary says it.
- **At most one note per rule per week**: a weekly id carries the week's Monday
  (`volume-high:2026-11-30`), so its marks hold all week. `roadmap` and `quiz` speak once, and
  `highlights:<period>` once per period (owner), the only note whose link carries data.
- **A note stores data, never words.** Its kind and destination follow from `RULE_META` and its words
  are written at render (`copy.ts`), so they follow the language and the number format.

## When the work runs

- **At most once a day per lifter, and afresh whenever the inbox opens** (`useInboxRefresh`, in the
  tabs layout), never per render. A write to a table an open step reads re-checks the steps alone.
- **The bell reads only the MMKV store**, so a header never reaches into SQLite.

## State

- **Bump `CACHE_VERSION` when a note's shape changes**: an older cache is worked out again, never
  misread.
- **`inbox.dismissed` keeps its name** though it holds the deleted marks: older marks, a bare list of
  ids, still parse (`parseDeleted`).
- A purged mark still hides its item while its id is worked out, so "Clear all" is for good.
- News is marked as `news:<id>` (`newsMarkId`), so it never collides with a rule's id.
- Before anything is marked, all news but the newest counts as seen (`seedSeenNews`): a first look is
  one piece of news, not a backlog.

## What's new

- **`whats-new.ts` is curated CONTENT**, bilingual beside the data, not the changelog, which is
  release-please's English developer text.
- **A release with something a lifter would notice adds its item ON TOP.** It may wait for its
  `version` until the release is cut.
- **Ids are a contract**: never rename or reuse one.
