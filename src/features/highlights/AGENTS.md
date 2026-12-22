# Highlights (`src/features/highlights/`, `src/app/highlights.tsx`)

A month or a year of metri on one page (owner). Each number is another module's own: before changing
how one is read, read that module's `AGENTS.md` (training for records and effort, body for weight and
tape, nutrition for the diary's unknown days, photos for the lock).

## The period

- **`?period=2026-11` or `?period=2026` is wire format** (`parsePeriod`): the inbox's note id and link
  carry it.
- An open period says "so far". Without a param the page opens on the month just closed, once
  anything was recorded by then.

## The computation

- **`highlights.ts` is PURE and portable**: plain rows in, plain numbers out, with no React, SQLite or
  words, so metrifitness.com can build the same page. The web has no such page yet.
- **`highlights.repo.ts` bounds every read to the period in SQL**, except records, which are read
  against each trained exercise's whole history (`sessionRecordsFor`).
- A session is filed on the day it ENDED. Nothing is stored.

## The blocks

- **Every block hides without its data, and every judgement is a rule the app already has.** A new
  block reuses one instead of inventing a threshold; the few of its own carry their reasons in
  `highlights.ts`.
- **A drop is said only past `DROP_THRESHOLD`**, wider than normal variation, so a bad day is never a
  "downgrade".
- **Weight is judged on weekly averages against the running phase**, never on a thin week, and gets
  no verdict without a phase. The phase also decides which way a tape site is good.
- **Unknown days stay out of every average, and the page counts them out loud**; a fast is a real 0.
- **Photos are drawn only while `usePhotosLocked` is false**; locked, the card links to the compare
  screen behind its own gate.
- The beginner presets' failure by design is never an effort finding.

## The look

- **One idea per card** (`HighlightCard`): a label, ONE big number, a sentence. The hero's number is
  the one lime.
- **What went the other way is "worth a look"**, never red and never a failure.
- No share card yet: the session template does not fit a period.
