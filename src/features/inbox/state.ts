import { START_STEPS, startTaskId, unreadTasks, type StartStep, type StartTask } from './start';
import { RULES, type InboxMessage, type InboxRule } from './types';

/**
 * The inbox's bookkeeping, pure: which notes show and in what order, what is
 * unread, read and deleted, how the marks stay small, and when the notes are
 * due again. `store.ts` keeps it in MMKV.
 */

/**
 * The computed notes and first steps as cached: whose they are and the day
 * they were worked out.
 */
export type InboxCache = {
  userId: string;
  day: string;
  messages: InboxMessage[];
  tasks: StartTask[];
};

/**
 * Bump when a note's shape changes: a cache an older build wrote is then
 * dropped and worked out again, never read as the new shape. 2: the first
 * steps (`tasks`).
 */
export const CACHE_VERSION = 2;

/**
 * Read and deleted marks kept for notes no longer computed. A note that
 * returns within its week keeps its mark; a week-old id is never computed
 * again, so the oldest go first.
 */
const KEPT_STALE_IDS = 100;

const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;

const isMessage = (value: unknown): value is InboxMessage => {
  if (!value || typeof value !== 'object') return false;
  const m = value as Record<string, unknown>;
  return (
    typeof m.id === 'string' &&
    typeof m.date === 'string' &&
    DAY_KEY.test(m.date) &&
    // A list lookup, never `m.rule in RULE_META`: a stored 'constructor' would find one.
    RULES.includes(m.rule as InboxRule) &&
    // The one note whose copy reads a field (`messageCopy`): without it the row would throw.
    (m.rule !== 'highlights' || typeof m.period === 'string')
  );
};

const isTask = (value: unknown): value is StartTask => {
  if (!value || typeof value !== 'object') return false;
  const t = value as Record<string, unknown>;
  return START_STEPS.includes(t.step as StartStep) && typeof t.done === 'boolean';
};

/** A stored cache, or null when it is missing, another version's or unreadable. */
export const parseCache = (stored: unknown): InboxCache | null => {
  if (!stored || typeof stored !== 'object') return null;
  const c = stored as Record<string, unknown>;
  if (c.v !== CACHE_VERSION || typeof c.userId !== 'string' || typeof c.day !== 'string') {
    return null;
  }
  if (!Array.isArray(c.messages)) return null;
  return {
    userId: c.userId,
    day: c.day,
    messages: c.messages.filter(isMessage),
    tasks: Array.isArray(c.tasks) ? c.tasks.filter(isTask) : [],
  };
};

/** The cache as stored. */
export const serializeCache = (cache: InboxCache): string =>
  JSON.stringify({ v: CACHE_VERSION, ...cache });

/** Whether the notes are due again: once a day per lifter (`refreshInbox`). */
export const isRefreshDue = (cache: InboxCache | null, userId: string, today: string): boolean =>
  !cache || cache.userId !== userId || cache.day !== today;

/** `next`, each note keeping the day it FIRST appeared, so a note never climbs back to the top. */
export const withFirstDates = (
  previous: readonly InboxMessage[],
  next: readonly InboxMessage[],
): InboxMessage[] => {
  const first = new Map(previous.map((m) => [m.id, m.date]));
  return next.map((m) => {
    const date = first.get(m.id);
    return date && date < m.date ? { ...m, date } : m;
  });
};

/** The notes to list: not deleted, newest first, a day's notes in `RULES` order. */
export const inboxList = (
  messages: readonly InboxMessage[],
  deleted: ReadonlySet<string>,
): InboxMessage[] =>
  messages
    .filter((m) => !deleted.has(m.id))
    .sort((a, b) => b.date.localeCompare(a.date) || RULES.indexOf(a.rule) - RULES.indexOf(b.rule));

/** The listed notes not read yet. */
export const unreadMessages = (
  messages: readonly InboxMessage[],
  read: ReadonlySet<string>,
  deleted: ReadonlySet<string>,
): InboxMessage[] => messages.filter((m) => !read.has(m.id) && !deleted.has(m.id));

/**
 * The notes as the inbox splits them, each part in `inboxList`'s order: Unread
 * and Read. What is deleted is neither: the Deleted section lists it apart.
 */
export const noteSections = (
  messages: readonly InboxMessage[],
  read: ReadonlySet<string>,
  deleted: ReadonlySet<string>,
): { unread: InboxMessage[]; read: InboxMessage[] } => {
  const listed = inboxList(messages, deleted);
  return {
    unread: listed.filter((m) => !read.has(m.id)),
    read: listed.filter((m) => read.has(m.id)),
  };
};

/**
 * A what's-new item's id in the deleted marks, apart from the notes' and the
 * steps' own (`start:<step>`): a news id could one day spell a rule's. A
 * contract, like the ids it wraps.
 */
export const newsMarkId = (id: string): string => `news:${id}`;

/** What's new as the inbox splits it: not seen (Unread) and seen (Read), the deleted left out. */
export const newsSections = <T extends { id: string }>(
  news: readonly T[],
  seen: ReadonlySet<string>,
  deleted: ReadonlySet<string>,
): { unread: T[]; read: T[] } => {
  const listed = news.filter((n) => !deleted.has(newsMarkId(n.id)));
  return {
    unread: listed.filter((n) => !seen.has(n.id)),
    read: listed.filter((n) => seen.has(n.id)),
  };
};

/**
 * The bell's number: unread notes, first steps neither done nor read, and
 * what's new not seen yet — nothing deleted, read or seen counts.
 */
export const unreadCount = (input: {
  messages: readonly InboxMessage[];
  tasks: readonly StartTask[];
  read: ReadonlySet<string>;
  deleted: ReadonlySet<string>;
  news: readonly { id: string }[];
  seen: ReadonlySet<string>;
}): number =>
  unreadMessages(input.messages, input.read, input.deleted).length +
  unreadTasks(input.tasks, input.read, input.deleted).length +
  newsSections(input.news, input.seen, input.deleted).unread.length;

/**
 * `ids` (oldest first) with every id still `live` and, of the rest, only the
 * newest `KEPT_STALE_IDS`: the marks can never grow without end, and a note
 * still computed never loses its own.
 */
export const keepIds = (
  ids: readonly string[],
  live: ReadonlySet<string>,
  cap = KEPT_STALE_IDS,
): string[] => {
  const stale = ids.filter((id) => !live.has(id));
  const kept = new Set(cap > 0 ? stale.slice(-cap) : []);
  return ids.filter((id) => live.has(id) || kept.has(id));
};

/** `ids` with `added` appended, each once (a mark already there keeps its place). */
export const withIds = (ids: readonly string[], added: readonly string[]): string[] => {
  const have = new Set(ids);
  const out = [...ids];
  for (const id of added) {
    if (have.has(id)) continue;
    have.add(id);
    out.push(id);
  }
  return out;
};

/** `ids` without `removed`: a mark taken back (read → unread). */
export const withoutIds = (ids: readonly string[], removed: readonly string[]): string[] => {
  const gone = new Set(removed);
  return ids.filter((id) => !gone.has(id));
};

/**
 * A note, a first step or a piece of news deleted (owner's call, 2026-12-03):
 * its id (`newsMarkId` for news), when (epoch ms; null for a mark an older
 * build wrote as a bare id) and whether "Clear all" emptied it for good. A
 * purged mark still hides its item — a note still worked out this week, a
 * step, a piece of news never comes back — until the id is no longer computed
 * and `keepDeleted` lets it go, like a read mark. Kept oldest first: the list's
 * order IS the order things were deleted in.
 */
export type DeletedMark = { id: string; at: number | null; purged: boolean };

const readMark = (value: unknown): DeletedMark | null => {
  // The shape before 2026-12-03: `inbox.dismissed` was a bare list of ids.
  if (typeof value === 'string') return { id: value, at: null, purged: false };
  if (!value || typeof value !== 'object') return null;
  const m = value as Record<string, unknown>;
  if (typeof m.id !== 'string') return null;
  return {
    id: m.id,
    at: typeof m.at === 'number' && Number.isFinite(m.at) ? m.at : null,
    purged: m.purged === true,
  };
};

/**
 * The deleted marks as stored, in either shape — the old list of ids or the
 * `{ id, at, purged? }` entries — each id once (its first mark), anything
 * unreadable dropped.
 */
export const parseDeleted = (stored: unknown): DeletedMark[] => {
  if (!Array.isArray(stored)) return [];
  const seen = new Set<string>();
  const marks: DeletedMark[] = [];
  for (const value of stored) {
    const mark = readMark(value);
    if (!mark || seen.has(mark.id)) continue;
    seen.add(mark.id);
    marks.push(mark);
  }
  return marks;
};

/** The marks as stored: `purged` only where it is true, so a deleted mark stays small. */
export const serializeDeleted = (marks: readonly DeletedMark[]): string =>
  JSON.stringify(marks.map(({ id, at, purged }) => (purged ? { id, at, purged } : { id, at })));

/** Every id deleted, purged ones included: what no section lists and the bell never counts. */
export const deletedIds = (marks: readonly DeletedMark[]): Set<string> =>
  new Set(marks.map((m) => m.id));

/** `marks` with `ids` deleted at `at`, each once: one already deleted (or purged) keeps its mark. */
export const withDeleted = (
  marks: readonly DeletedMark[],
  ids: readonly string[],
  at: number,
): DeletedMark[] => {
  const have = deletedIds(marks);
  const out = [...marks];
  for (const id of ids) {
    if (have.has(id)) continue;
    have.add(id);
    out.push({ id, at, purged: false });
  }
  return out;
};

/**
 * `marks` without the deleted `ids` not purged: they are restored, back under
 * Unread or Read as their read mark says. A purged one stays gone for good.
 */
export const withRestored = (
  marks: readonly DeletedMark[],
  ids: readonly string[],
): DeletedMark[] => {
  const back = new Set(ids);
  return marks.filter((m) => m.purged || !back.has(m.id));
};

/** `marks` with `ids` purged: "Clear all" — out of the Deleted section, and never back. */
export const withPurged = (
  marks: readonly DeletedMark[],
  ids: readonly string[],
): DeletedMark[] => {
  const gone = new Set(ids);
  return marks.map((m) => (gone.has(m.id) && !m.purged ? { ...m, purged: true } : m));
};

/** `keepIds` for the deleted marks: every id still `live`, and only the newest of the rest. */
export const keepDeleted = (
  marks: readonly DeletedMark[],
  live: ReadonlySet<string>,
  cap = KEPT_STALE_IDS,
): DeletedMark[] => {
  const kept = new Set(
    keepIds(
      marks.map((m) => m.id),
      live,
      cap,
    ),
  );
  return marks.filter((m) => kept.has(m.id));
};

/**
 * What the Deleted section lists, newest deleted first: the marks not purged
 * whose item is still `present` (a note still worked out, a step still to do,
 * a piece of news still in the list).
 */
export const restorableMarks = (
  marks: readonly DeletedMark[],
  present: ReadonlySet<string>,
): DeletedMark[] => marks.filter((m) => !m.purged && present.has(m.id)).reverse();

/**
 * Messages' Deleted section: the notes still worked out and the steps still to
 * do (a step done has nothing left to show), newest deleted first.
 */
export const deletedMessageMarks = (
  marks: readonly DeletedMark[],
  messages: readonly InboxMessage[],
  tasks: readonly StartTask[],
): DeletedMark[] =>
  restorableMarks(
    marks,
    new Set([
      ...messages.map((m) => m.id),
      ...tasks.filter((task) => !task.done).map((task) => startTaskId(task.step)),
    ]),
  );
