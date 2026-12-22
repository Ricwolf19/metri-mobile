# Deferred blocks and their skeletons

For adding a `<Deferred>` block or writing its placeholder. The aim (owner): nothing on the page
jumps when the content lands.

- **Give a block an `id`** (`metrics.body`) when its height is stable. `Deferred` remembers its last
  real height per window width and font scale (`deferred-heights.ts`) and reserves exactly that.
- **Leave the `id` off a block whose height follows its data** (the summary's exercise list): the
  remembered height would be wrong.
- **Shape the `fallback` like the section** for a phone that never measured it: `SectionSkeleton`
  with the same `rule` as the real heading, then `SkeletonCard` or `SkeletonEntryRow`. A bar on a
  card is `onCard`, since ink-800 is the card's own fill.
- A new Metrics section adds its `Skeleton` to the registry
  (`metrics/components/SectionSkeletons.tsx`).
- **A body that would be watched laying out** (a guide's markdown, whose native text draws late and
  grows again) mounts out of sight under a skeleton of the page and shows in one piece (`DocBody`,
  owner).
- A changed `read` in `useFocusRead` re-reads in that same render. Waiting for the transition there
  drew the old window's data against the new window's target.
