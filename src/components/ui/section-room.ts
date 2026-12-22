/**
 * A section heading's room above, and its rule (owner's request, 2026-12-21): `SectionLabel`
 * and `SectionSkeleton` draw both, so a skeleton holds exactly the heading's place. Unruled, a
 * section sits `mt-9` under the block before it; ruled, that room is split around the line —
 * 17.5 dp over it, 17.5 dp under it. A caller's own `className` replaces the room above.
 */
export const sectionRoom = (rule: boolean | undefined, className?: string): string =>
  className ?? (rule ? 'mt-5' : 'mt-9');

/** The rule itself: the content's width, the tab bar's hairline, the room under it. */
export const SECTION_RULE = 'mb-5 h-px bg-ink-700';
