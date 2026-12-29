# Rules of the small modules

The privacy lock, the online features and the section manuals are used by many screens, so their rules
are here. The widget, the app-icon shortcuts, the calendar mirror, the release check, the demo seed and
"Near you" explain themselves in their own files.

## The privacy lock (`src/features/app-lock/`)

- **Every `/progress*` screen wraps itself in `<LockGate section="photos">`**, a new one included. Locked,
  nothing of the screen mounts.
- **A surface outside those routes that shows or exports what they hide asks first**, through
  `usePhotosLocked` or `isLocked('photos')`.
- **Open any system screen over a private section through `keepUnlockedWhile`**: a picker, a permission
  dialog, the share sheet. Android reads it as leaving the app, and the relock would unmount the screen
  waiting for the answer.

## Online features (`src/features/online/`)

- **What reaches the internet for a lifter is opt-in, one feature at a time, off by default**, and metri
  says it recommends it (owner). Off, nothing of it leaves the phone and nothing shows but its invite.
- **A local lifter reaches metri's server only through the food search** (owner; ADR 0013). Another
  feature that needs that server is a new owner's decision.
- **Adding or changing one changes four places together**: its entry in `ONLINE_FEATURES`, its copy in
  both dictionaries, `legal/content.ts` and the web's `lib/legal/content.ts`, web first.
- **The current legal copy is PROVISIONAL**: the owner has not reviewed it yet.
- Being offline is `useIsOffline`, and an unknown is not offline. Only the tab header's badge and the
  online search read it. Nothing else gates on it.

The one feature so far is `docs/nutrition.md`, "Online food search".

## Section manuals (`src/features/manuals/`)

- **A section that takes reading carries a manual**: a "?" right after its title (owner). Its content is
  `<feature>/manuals.ts`, and a new module joins `manuals.test.ts`.
- **Change what a section does, change its manual.** Its copy is the app's real rules and the guides'
  numbers, never new science.
- **It opens a guide at its section** (owner): a "How metri works" one, except Health's.
