# Home (`src/features/home/`, `src/app/(tabs)/index.tsx`)

The Home tab: today, in the order a day uses it.

- **The next training first, then the food, then the rest** (owner): Home holds what people really use.
  Quick actions and a customizable Home were removed. Don't bring them back.
- **Every section repeats another area's rule, never its own**: the split up next is the Train tab's, what
  is owed is `metrics/due.ts`, and the days to fill in are `nutrition/day-marks.ts`.
- **Photos are an entry, never a thumbnail**: one here would show photos from behind the privacy lock.
- **What is urgent or read once stays out of the carousel** (owner). An update is a card above everything,
  plus one popup per update.
- **`DueBanner` is Home's one standalone banner** (owner), there only while a reading is owed. Its cross
  hides it until tomorrow, never for good (owner).
- **`DiaryGapsCard` replaced the carousel's evening nudge**: a second reminder there would say it twice.
- **Today's food and what is overdue are never red.**
- **Read the day through `useHomeClock`**, never on focus alone: a phone left on Home overnight comes back
  with no focus event.
