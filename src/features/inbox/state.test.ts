import { describe, expect, it } from 'vitest';

import { startTasks, type StartTask } from './start';
import {
  CACHE_VERSION,
  deletedIds,
  deletedMessageMarks,
  inboxList,
  isRefreshDue,
  keepDeleted,
  keepIds,
  newsMarkId,
  newsSections,
  noteSections,
  parseCache,
  parseDeleted,
  restorableMarks,
  serializeCache,
  serializeDeleted,
  unreadCount,
  unreadMessages,
  withDeleted,
  withFirstDates,
  withIds,
  withoutIds,
  withPurged,
  withRestored,
  type DeletedMark,
} from './state';
import type { InboxMessage } from './types';

const note = (id: string, date: string, rule: InboxMessage['rule'] = 'roadmap') =>
  ({ id, date, rule }) as InboxMessage;

describe('withFirstDates', () => {
  it('keeps the day a note first appeared, so it never climbs back to the top', () => {
    const before = [note('weigh-in:w', '2026-11-30', 'weigh-in')];
    const now = [note('weigh-in:w', '2026-12-02', 'weigh-in'), note('roadmap', '2026-12-02')];
    expect(withFirstDates(before, now).map((m) => m.date)).toEqual(['2026-11-30', '2026-12-02']);
  });
});

describe('inboxList', () => {
  it("lists the notes not deleted, newest first, a day's in rule order", () => {
    const listed = inboxList(
      [
        note('roadmap', '2026-12-02'),
        note('kcal', '2026-12-02', 'kcal-off'),
        note('old', '2026-11-30', 'not-training'),
        note('train', '2026-12-02', 'not-training'),
        note('gone', '2026-12-02', 'weigh-in'),
      ],
      new Set(['gone']),
    );
    expect(listed.map((m) => m.id)).toEqual(['train', 'kcal', 'roadmap', 'old']);
  });

  it('splits them into Unread and Read, the deleted in neither', () => {
    const messages = [
      note('roadmap', '2026-12-02'),
      note('old', '2026-11-30', 'not-training'),
      note('train', '2026-12-02', 'not-training'),
      note('gone', '2026-12-02', 'weigh-in'),
    ];
    const sections = noteSections(messages, new Set(['roadmap', 'gone']), new Set(['gone']));
    expect(sections.unread.map((m) => m.id)).toEqual(['train', 'old']);
    expect(sections.read.map((m) => m.id)).toEqual(['roadmap']);
  });
});

describe('unread', () => {
  const messages = [note('a', '2026-12-02'), note('b', '2026-12-02'), note('c', '2026-12-02')];

  it('counts the notes neither read nor deleted, plus the news neither seen nor deleted', () => {
    const read = new Set(['a']);
    const deleted = new Set(['b', newsMarkId('n3')]);
    expect(unreadMessages(messages, read, deleted).map((m) => m.id)).toEqual(['c']);
    expect(
      unreadCount({
        messages,
        tasks: [],
        read,
        deleted,
        news: [{ id: 'n1' }, { id: 'n2' }, { id: 'n3' }],
        seen: new Set(['n2']),
      }),
    ).toBe(2);
  });

  // A step counts while it is neither done nor read: reading it only stops the badge.
  it('counts the first steps left to do and not read yet', () => {
    const tasks: StartTask[] = [
      { step: 'profile', done: true },
      { step: 'program', done: false },
      { step: 'workout', done: false },
      { step: 'weigh-in', done: false },
    ];
    expect(
      unreadCount({
        messages: [],
        tasks,
        read: new Set(['start:workout', 'start:profile']),
        deleted: new Set(['start:weigh-in']),
        news: [],
        seen: new Set(),
      }),
    ).toBe(1);
  });

  it('is zero once everything is marked', () => {
    expect(
      unreadCount({
        messages,
        tasks: [],
        read: new Set(['a', 'b', 'c']),
        deleted: new Set(),
        news: [{ id: 'n1' }],
        seen: new Set(['n1']),
      }),
    ).toBe(0);
  });
});

describe('the marks stay small', () => {
  it('keeps every id still computed and only the newest of the rest', () => {
    const ids = ['old-1', 'live', 'old-2', 'old-3'];
    expect(keepIds(ids, new Set(['live']), 2)).toEqual(['live', 'old-2', 'old-3']);
    expect(keepIds(ids, new Set(), 0)).toEqual([]);
  });

  it('appends a mark once', () => {
    expect(withIds(['a', 'b'], ['b', 'c', 'c'])).toEqual(['a', 'b', 'c']);
  });

  it('takes a read mark back, the others kept in their order', () => {
    expect(withoutIds(['a', 'b', 'c'], ['b', 'x'])).toEqual(['a', 'c']);
    expect(withoutIds(['a'], [])).toEqual(['a']);
  });
});

describe('the cached notes', () => {
  const cache = {
    userId: 'u1',
    day: '2026-12-02',
    messages: [note('roadmap', '2026-12-02')],
    tasks: [{ step: 'profile', done: true }] satisfies StartTask[],
  };

  it('round-trips', () => {
    expect(parseCache(JSON.parse(serializeCache(cache)))).toEqual(cache);
  });

  it("drops another version's cache, or one that is not a cache", () => {
    expect(parseCache({ ...cache, v: CACHE_VERSION + 1 })).toBeNull();
    expect(parseCache({ v: CACHE_VERSION, userId: 'u1', day: '2026-12-02' })).toBeNull();
    expect(parseCache('nope')).toBeNull();
    expect(parseCache(null)).toBeNull();
  });

  it('drops a note it cannot read, a rule named constructor included', () => {
    const stored = {
      v: CACHE_VERSION,
      userId: 'u1',
      day: '2026-12-02',
      messages: [
        note('roadmap', '2026-12-02'),
        { id: 'x', date: '2026-12-02', rule: 'constructor' },
        { id: 'y', date: 'yesterday', rule: 'quiz' },
        { id: 3, date: '2026-12-02', rule: 'quiz' },
        'junk',
      ],
    };
    expect(parseCache(stored)?.messages.map((m) => m.id)).toEqual(['roadmap']);
  });

  it('drops a highlights note with no period, which its copy would throw on', () => {
    const stored = {
      v: CACHE_VERSION,
      userId: 'u1',
      day: '2026-12-02',
      messages: [
        { id: 'highlights:2026-11', date: '2026-12-02', rule: 'highlights', period: '2026-11' },
        { id: 'highlights:x', date: '2026-12-02', rule: 'highlights' },
      ],
    };
    expect(parseCache(stored)?.messages.map((m) => m.id)).toEqual(['highlights:2026-11']);
  });

  it('drops a step it cannot read, and reads no steps as none', () => {
    const stored = {
      v: CACHE_VERSION,
      userId: 'u1',
      day: '2026-12-02',
      messages: [],
      tasks: [
        { step: 'food', done: false },
        { step: 'toString', done: true },
        { step: 'photo', done: 'yes' },
        null,
      ],
    };
    expect(parseCache(stored)?.tasks).toEqual([{ step: 'food', done: false }]);
    expect(parseCache({ ...stored, tasks: undefined })?.tasks).toEqual([]);
  });

  it('is due again on a new day or for another lifter', () => {
    expect(isRefreshDue(null, 'u1', '2026-12-02')).toBe(true);
    expect(isRefreshDue(cache, 'u1', '2026-12-02')).toBe(false);
    expect(isRefreshDue(cache, 'u1', '2026-12-03')).toBe(true);
    expect(isRefreshDue(cache, 'u2', '2026-12-02')).toBe(true);
  });
});

describe("what's new", () => {
  const news = [{ id: 'n1' }, { id: 'n2' }, { id: 'n3' }];

  it('splits into Unread and Read by the seen marks, the deleted in neither', () => {
    const sections = newsSections(news, new Set(['n2', 'n3']), new Set([newsMarkId('n3')]));
    expect(sections.unread.map((n) => n.id)).toEqual(['n1']);
    expect(sections.read.map((n) => n.id)).toEqual(['n2']);
  });

  // A news id could one day spell a rule's: its deleted mark never collides with a note's.
  it('is deleted under an id of its own', () => {
    expect(newsMarkId('roadmap')).toBe('news:roadmap');
    expect(newsSections([{ id: 'roadmap' }], new Set(), new Set(['roadmap'])).unread).toHaveLength(
      1,
    );
  });
});

describe('the deleted marks', () => {
  const ids = (marks: readonly DeletedMark[]) => marks.map((m) => m.id);

  // `inbox.dismissed` was a bare list of ids before 2026-12-03: it still reads, undated.
  it('reads the old list of ids as marks with no date', () => {
    expect(parseDeleted(['roadmap', 'start:food'])).toEqual([
      { id: 'roadmap', at: null, purged: false },
      { id: 'start:food', at: null, purged: false },
    ]);
  });

  it('reads the new shape, a mixed list and junk, each id once', () => {
    const stored = [
      'old',
      { id: 'new', at: 1_700_000_000_000 },
      { id: 'gone', at: 5, purged: true },
      { id: 'bad-date', at: 'yesterday' },
      { id: 'old', at: 9 },
      { at: 3 },
      7,
      null,
    ];
    expect(parseDeleted(stored)).toEqual([
      { id: 'old', at: null, purged: false },
      { id: 'new', at: 1_700_000_000_000, purged: false },
      { id: 'gone', at: 5, purged: true },
      { id: 'bad-date', at: null, purged: false },
    ]);
    expect(parseDeleted('nope')).toEqual([]);
    expect(parseDeleted(null)).toEqual([]);
    expect(parseDeleted({ id: 'x' })).toEqual([]);
  });

  it('round-trips, writing `purged` only where it is true', () => {
    const marks: DeletedMark[] = [
      { id: 'a', at: 1, purged: false },
      { id: 'b', at: null, purged: true },
    ];
    expect(serializeDeleted(marks)).toBe('[{"id":"a","at":1},{"id":"b","at":null,"purged":true}]');
    expect(parseDeleted(JSON.parse(serializeDeleted(marks)))).toEqual(marks);
  });

  // The whole life of one note: read, unread again, deleted, restored, deleted, cleared for good.
  it('moves a note read → unread → deleted → restored → purged', () => {
    const messages = [note('quiz', '2026-12-02', 'quiz'), note('roadmap', '2026-12-02')];
    const count = (read: string[], marks: readonly DeletedMark[]) =>
      unreadCount({
        messages,
        tasks: [],
        read: new Set(read),
        deleted: deletedIds(marks),
        news: [],
        seen: new Set(),
      });
    const sections = (read: string[], marks: readonly DeletedMark[]) => {
      const { unread, read: done } = noteSections(messages, new Set(read), deletedIds(marks));
      return { unread: unread.map((m) => m.id), read: done.map((m) => m.id) };
    };

    let read: string[] = [];
    let marks: DeletedMark[] = [];
    expect(count(read, marks)).toBe(2);

    read = withIds(read, ['quiz']);
    expect(sections(read, marks)).toEqual({ unread: ['roadmap'], read: ['quiz'] });
    expect(count(read, marks)).toBe(1);

    read = withoutIds(read, ['quiz']);
    expect(sections(read, marks)).toEqual({ unread: ['roadmap', 'quiz'], read: [] });
    expect(count(read, marks)).toBe(2);

    // Deleted: off the bell and out of both sections, listed under Deleted with its date.
    marks = withDeleted(marks, ['quiz'], 1000);
    expect(sections(read, marks)).toEqual({ unread: ['roadmap'], read: [] });
    expect(count(read, marks)).toBe(1);
    expect(restorableMarks(marks, new Set(['quiz', 'roadmap']))).toEqual([
      { id: 'quiz', at: 1000, purged: false },
    ]);

    // Restored: back where its read mark says.
    marks = withRestored(marks, ['quiz']);
    expect(marks).toEqual([]);
    expect(sections(read, marks)).toEqual({ unread: ['roadmap', 'quiz'], read: [] });

    // Purged: gone from Deleted too, and still never back in Unread while worked out.
    marks = withPurged(withDeleted(marks, ['quiz'], 2000), ['quiz']);
    expect(restorableMarks(marks, new Set(['quiz', 'roadmap']))).toEqual([]);
    expect(sections(read, marks)).toEqual({ unread: ['roadmap'], read: [] });
    expect(count(read, marks)).toBe(1);
    // Nothing brings it back: not a restore, not a second delete.
    expect(withRestored(marks, ['quiz'])).toEqual(marks);
    expect(withDeleted(marks, ['quiz'], 3000)).toEqual(marks);
  });

  it('keeps the first date of a mark deleted twice', () => {
    const marks = withDeleted(withDeleted([], ['a'], 1), ['a', 'b'], 2);
    expect(marks).toEqual([
      { id: 'a', at: 1, purged: false },
      { id: 'b', at: 2, purged: false },
    ]);
  });

  // The same rule as the read marks: an id still worked out keeps its mark, so a note
  // recomputed this week stays deleted; next week's note is a new id, and unread.
  it('holds a weekly note all week, and lets the next one in', () => {
    const marks = withDeleted([], ['weigh-in:2026-11-30'], 1);
    const thisWeek = [note('weigh-in:2026-11-30', '2026-12-02', 'weigh-in')];
    const nextWeek = [note('weigh-in:2026-12-07', '2026-12-07', 'weigh-in')];
    expect(noteSections(thisWeek, new Set(), deletedIds(marks)).unread).toEqual([]);
    expect(noteSections(nextWeek, new Set(), deletedIds(marks)).unread).toEqual(nextWeek);
  });

  it('keeps every mark still live and only the newest of the rest', () => {
    const marks = withPurged(withDeleted([], ['old-1', 'live', 'old-2', 'old-3'], 1), ['live']);
    expect(ids(keepDeleted(marks, new Set(['live']), 2))).toEqual(['live', 'old-2', 'old-3']);
    expect(keepDeleted(marks, new Set(['live']), 2)[0].purged).toBe(true);
    expect(keepDeleted(marks, new Set(), 0)).toEqual([]);
  });

  it('lists what can be restored newest deleted first, only what is still there', () => {
    const marks = withPurged(withDeleted([], ['a', 'b', 'c', 'stale'], 1), ['c']);
    expect(ids(restorableMarks(marks, new Set(['a', 'b', 'c'])))).toEqual(['b', 'a']);
  });

  // A step already done has nothing left to show: Deleted offers back only what is still to do.
  it("offers back Messages' notes and the steps still to do", () => {
    const messages = [note('roadmap', '2026-12-02')];
    const tasks = startTasks(new Set(['photo']));
    const marks = withDeleted([], ['start:photo', 'roadmap', 'start:food', 'gone'], 1);
    expect(ids(deletedMessageMarks(marks, messages, tasks))).toEqual(['start:food', 'roadmap']);
  });
});
