/**
 * FlashList v2 keeps the row that tops the viewport in place when its data changes
 * (`maintainVisibleContentPosition`, ON by default: a chat's behaviour). A search is no chat: the
 * row that topped the old list is usually still in the new one (the same food or exercise, the
 * same key), so the list re-anchored to it, BEHIND the reset to the top, and a new query opened
 * mid-list with its best matches out of sight (owner's report, 2026-12-21, on the food search).
 * Off, the reset holds. Every list whose data a query or a filter replaces passes it: the food
 * search, the exercise list, the knowledge base's search.
 */
export const FRESH_LIST = { disabled: true } as const;
