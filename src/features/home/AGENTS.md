# Home (`src/features/home/`)

The Home tab: today, in the order a day uses it. Read `src/features/AGENTS.md` ("The release
check") before touching the update card or its popup, and `src/features/metrics/AGENTS.md` for the
calendar.

## The order

- **The next training first, then the food, then the rest (owner)**: Home holds what people really
  use, so they stay on it. The order is `src/app/(tabs)/index.tsx`'s. Quick actions and a
  customizable Home were removed: don't bring them back.
- **Training follows the Train tab's rule**: an open session wins, else `nextPendingSplit`, and Start
  runs that tab's own flow (`useStartSplit`). With no split left to train, the card offers a free
  session (owner).
- **Today's food shows no red**, and has one button per `MEALS` entry, so a new meal appears by
  itself. A day marked unknown weighs against no target and says so.
- **Photos are an ENTRY, never a thumbnail**: one here would show photos from behind the privacy
  lock.
- **What is urgent or read once stays out of the carousel (owner)**: an update is a card above
  everything plus one popup per update, which waits while the announcement or the Premium intro is
  up.
- **Read the day through `useHomeClock`**, on focus AND on foreground: a phone left on Home overnight
  comes back with no focus event.

## Days to fill in

- **Unknown days never enter a metric, so the lifter is shown them while they can still be filled
  (owner)**: `DiaryGapsCard` is drawn only while a recent day wants something.
- **Ask only about a kind the lifter keeps** (`followedSince`, `nutrition/day-marks.ts`): someone who
  never logs water is never told it is missing. Today joins from `EVENING_HOUR`.
- A tap opens Nutrition on that day with `date` and an `at` nonce, so asking for the same day twice
  still lands.
- It replaced the carousel's evening nudge: a second reminder there would say it twice.

## The due banner

- **The weigh-in and the check-in must not be forgotten (owner)**: `DueBanner` is Home's one
  standalone banner, there only while a reading is owed.
- **The days come from the lifter's own settings**: the reminders' days, or the running phase's
  check-in weekday. A reminder switched off asks nothing. The rules are pure (`metrics/due.ts`) and
  Metrics reads the same ones.
- Amber when overdue, never red, and always in words.
- **One button settles all of it**: an owed check-in opens `/body/checkin`, which takes the scale
  too; a weigh-in alone opens the quick sheet.
- **The cross hides it until tomorrow, never for good (owner).**

## The carousel

- **A card is a way in, never a gate.** Its cards and their order are the pure `homeCards`, held to
  content in both languages by `carousel-cards.test.ts`.
- **Key the row by its cards' ids**: Android's horizontal scroll view keeps its offset when the
  content shrinks, so a card put away left "For you" over an empty page.
- **It is drawn whole from its first frame**: until measured it spans the window less its bleed. A
  card is `grow` with a `min-h`, never `flex-1`, so it sizes from its text before it stretches.
- It holds still under a finger, out of focus, with reduced motion and under a screen reader, and an
  advance announces nothing.
- The promos keep the snoozes and MMKV ids of the banners they replaced: never rename one.
