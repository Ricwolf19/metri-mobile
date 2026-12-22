# Home (`src/features/home/`)

Read with the root `AGENTS.md`.

- **Home is today, in the order a day uses it** (owner's call, 2026-12-01: hold what people
  really use, so they stay on it instead of opening other screens; 2026-12-03: the next
  training first, "the most important", the food after it). Top to bottom, each under its
  `SectionLabel`: **Next training** (`NextTrainingSection`: `nextTraining` — an open session's
  Continue wins, else `nextPendingSplit`, the Train tab's rule — with a compact Start through
  `useStartSplit` (it asks about recovery first), the Train tab's start flow behind the
  blocking overlay; the row opens
  `SplitPreviewSheet`; with no split to train — no program, or the week done — its card also
  starts a free session, `useStartFreeSession`, owner's request 2026-12-21; an open free
  session's Continue names it), then **the due banner** when a body reading is owed (below), **Food
  today** (`FoodTodayCard`: the day's kcal from `useDiary` against the running phase's
  `targetKcal`, no red, and one button per `MEALS` entry into `/food/add` for that meal and
  today — a meal the diary gains appears by itself; today's food marked unknown weighs against no
  target and says so, a fast says "Fasted"), **Days to fill in** (below), **Your history** (a compact "Timeline ›"
  on its title line into `/timeline`, owner's call 2026-12-03, and `PhotosSection`, an ENTRY
  only: a thumbnail on Home would read photos from behind the privacy lock; one row, the
  heading's lone companion, so it sits on the page with no card — `src/components/AGENTS.md`
  "Containers") and **For you**, the
  carousel. The calendar moved to the top of Metrics (owner's call, 2026-12-03,
  `src/features/metrics/AGENTS.md`). An update waiting to install (`HomeUpdate`) stays above it
  all as a card, and is also offered ONCE as a popup when the app opens, never during a workout
  (owner's call, 2026-12-02: `UpdatePrompt`, its rules under "The release check" in
  `src/features/AGENTS.md`; the card is the reminder after a "Later"). The announcement and the
  Premium intro stay modals, and the popup waits while either is up: an update is time-critical
  and a modal is read once, so none of them belongs in a rotation. Home reads the day and the
  hour through `useHomeClock`, on focus AND on foreground: it is the tab a phone is left on
  overnight (Metrics' calendar reads the same clock). The quick actions and `/home-customize`
  are gone (`settings.pinnedActions` is a retired MMKV id).
- **Days to fill in** (`DiaryGapsCard` + `useDiaryGaps`, owner's call 2026-12-10: unknown days
  never enter a metric, so the lifter is shown them while they can still be filled) sits right
  under Food today and ONLY while a day wants something: the last seven days, today included
  from `EVENING_HOUR` (18:00), whose food or water is not logged (a past day with nothing),
  marked unknown, or — today — not logged yet (`daysToFill`, `nutrition/day-marks.ts`), newest
  first, each kind only once the lifter keeps it (`followedSince`: logged or marked in the last
  14 days, food also while a phase runs — someone who never logs water is never told it is
  missing). Each row is the day ("Today", "Yesterday", else the date) and what it lacks in words
  beside the kind's glyph, and a tap switches to Nutrition on that day (`router.navigate` with
  `date` and an `at` nonce; the tab reads them through `askedDay`), where its marks are. Live: a
  food, a drink or a mark written anywhere takes its row away.
- **The due banner** (`DueBanner`, owner's call 2026-12-03: "the weigh-in and the check-in need
  to be an important part that we don't forget", for the fullest history) is the one standalone
  banner, right under the next training and ONLY while a reading is owed. `useBodyDue`
  (`metrics/useBodyDue.ts`, the pure rules in `metrics/due.ts`) reads the lifter's own days: the
  weigh-in reminder's weekdays (the `weigh-in` event; its switch off asks nothing), the check-in
  on the running phase's check-in weekday from the phase's start, else the body-measurements
  reminder's days of the month (`measurements`). A day asked for is settled by a reading on it
  or after it (a weigh-in = a body metric with a weight, a check-in = any tape site); `since` is
  the first day asked for after the last reading, so the banner says due today or overdue since
  a date, in words as well as tone (lime, amber when overdue — never red), and a lifter with no
  reading at all is asked for the first one. Its one button opens the flow that settles all of
  it: an owed check-in opens `/body/checkin` (scale AND tape), a weigh-in alone the quick
  `WeighInSheet`. It goes the moment the reading lands (live queries). The cross hides it until
  tomorrow (`due-hidden.ts`, MMKV `home.dueHiddenOn`, a day key), never for good.
- **The carousel** (`HomeCarousel`: `Carousel` in `components/ui`, cards from the pure
  `homeCards`) moves on every `CAROUSEL_INTERVAL_MS` (7 s) and never while a finger is on
  it, its screen is out of focus, reduced motion is on or a screen reader is running; an
  advance announces nothing (no live region), the dots mark the page by shape as well as
  colour, and every page takes the tallest one's height. It draws its own "For you" heading,
  and none when it has no page. **It is keyed by its cards' ids**: Android's horizontal scroll
  view keeps its offset when its content shrinks, so putting away the card on screen (the last
  one — "Open the guides" does on its way out) left "For you" over an empty page (owner's
  report, 2026-12-03); a card set that changes starts a fresh row on its first page. **It is
  drawn whole from its first frame** (owner's report, 2026-12-21: "For you" looked broken, maybe
  the Wi-Fi — it is not: every card is built on the phone, the tip is always there, nothing
  reads the network). `Carousel` waited for its own `onLayout` and meanwhile sized a page as
  `bleed * 2` — 35 dp, each card's text in no width at all — on the first frame and again after
  every remount the key above causes (the widget check resolving, a card put away, a new day).
  Until it is measured it now spans the window less its bleed (its box on Home), and the
  measurement only corrects it. A card is `grow`, never `flex-1`, with a `min-h`: it sizes from
  its text, then stretches to the row's tallest page (`HomeCarousel.test.tsx`,
  `Carousel.test.tsx` hold the first frame).
  `carousel-cards.test.ts` walks every phase × day × account × promo put away and holds
  each card to content in both languages. Its cards, in order: each shipped
  announcement (the modal shows one once; the card stays while it ships), the account pitch for a local lifter, the widget pitch (only when the widget is KNOWN
  absent), two guides for the phase that move one along each day, the tip of the day
  (`tipForDay`, the whole pool in turn, always there) and "Learn before you lift". The three
  promos keep their banners' snoozes and MMKV ids, put away from their own cross. A card is a
  way in, never a gate. The evening nudge ("Log today's food", from 18:00 to a lifter who keeps
  the diary) is RETIRED (2026-12-10): "Days to fill in" asks about today from the same hour, for
  food and water both, so a card in the rotation would say it twice.
