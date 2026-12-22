import { useMemo } from 'react';

import {
  ActivityIcon,
  CameraIcon,
  CheckIcon,
  CutleryIcon,
  DoubleCheckIcon,
  DumbbellIcon,
  FlameIcon,
  ListIcon,
  RulerIcon,
  ScaleIcon,
  SparksIcon,
  TimerIcon,
  TrashIcon,
} from '@/components/icons';
import { EmptyState } from '@/components/ui';
import { useI18n, useT } from '@/i18n';
import { announce } from '@/lib/announce';
import { useDateFormat } from '@/lib/useDateFormat';
import { useTheme } from '@/theme/theme-context';

import {
  KIND_LABEL,
  messageCopy,
  messageLink,
  startCopy,
  targetLink,
  type InboxLink,
} from '../copy';
import {
  START_STEPS,
  START_TARGET,
  startList,
  startProgress,
  startTaskId,
  type StartStep,
  type StartTask,
} from '../start';
import { deletedMessageMarks, noteSections, type DeletedMark } from '../state';
import {
  deleteItems,
  markMessagesRead,
  markMessagesUnread,
  purgeItems,
  restoreItems,
  useInboxState,
} from '../store';
import { RULE_META, type InboxKind, type InboxMessage } from '../types';
import { DeletedRow } from './DeletedRow';
import { DeletedSection } from './DeletedSection';
import { InboxRow, type InboxGlyph } from './InboxRow';
import { InboxSection, SectionAction } from './InboxSection';
import { deleteIcon, goAction, readIcon, restoreAction } from './row-actions';
import { StartBar } from './StartBar';

const KIND_GLYPH: Record<InboxKind, InboxGlyph> = {
  insight: ActivityIcon,
  reminder: TimerIcon,
  news: SparksIcon,
};

/** Each first step's glyph while it is to do; a done one shows a check instead. */
const STEP_GLYPH: Record<StartStep, InboxGlyph> = {
  profile: RulerIcon,
  program: ListIcon,
  workout: DumbbellIcon,
  'weigh-in': ScaleIcon,
  phase: FlameIcon,
  food: CutleryIcon,
  photo: CameraIcon,
};

type Props = {
  userId: string;
  /** Ids deleted during this visit: drawn in place with Undo until the inbox closes. */
  visit: ReadonlySet<string>;
  /** A row deleted (true) or brought back (false) during this visit. */
  onVisit: (ids: readonly string[], deleted: boolean) => void;
  /** Goes where a note leads (the sheet closes first for a screen of the app). */
  onFollow: (link: InboxLink) => void;
};

/**
 * The Messages segment: the first steps while any is left to do ("Getting
 * started", 3 of 7 done), then the notes in three sections (owner's call,
 * 2026-12-03) — Unread, with "Mark all as read"; Read, drawn as read, with "Delete all
 * read"; and Deleted, folded, to restore or clear for good. Every row carries
 * Do it (or Open) and its icons — the double check or the envelope, the bin —
 * and a row deleted now leaves an Undo in its place.
 */
export const MessagesPane = ({ userId, visit, onVisit, onFollow }: Props) => {
  const t = useT();
  const { locale } = useI18n();
  const { brand } = useTheme();
  const { date, dateKey } = useDateFormat();
  const { messages, tasks, read, deleted, deletedMarks } = useInboxState(userId);

  // Deleted before this visit: out of the lists. This visit's stay in place, with Undo.
  const hidden = useMemo(
    () => new Set([...deleted].filter((id) => !visit.has(id))),
    [deleted, visit],
  );
  const steps = startList(tasks, hidden);
  const progress = startProgress(tasks, deleted);
  const notes = noteSections(messages, read, hidden);
  const unreadNow = notes.unread.filter((m) => !visit.has(m.id));
  const readNow = notes.read.filter((m) => !visit.has(m.id));
  const away = deletedMessageMarks(deletedMarks, messages, tasks);

  const open = (id: string, link: InboxLink) => {
    markMessagesRead([id]);
    onFollow(link);
  };
  const toggleRead = (id: string) => {
    if (read.has(id)) {
      markMessagesUnread([id]);
      announce(t('inbox.markedUnread'));
    } else {
      markMessagesRead([id]);
      announce(t('inbox.markedRead'));
    }
  };
  const remove = (id: string) => {
    deleteItems([id]);
    onVisit([id], true);
    announce(t('inbox.deleted'));
  };
  const restore = (id: string) => {
    restoreItems([id]);
    onVisit([id], false);
    announce(t('inbox.restored'));
  };
  const markAllRead = () => {
    markMessagesRead(unreadNow.map((m) => m.id));
    announce(t('inbox.allRead'));
  };
  const deleteAllRead = () => {
    deleteItems(readNow.map((m) => m.id));
    announce(t('inbox.readDeleted'));
  };
  const clear = () => {
    const ids = away.map((mark) => mark.id);
    purgeItems(ids);
    // An Undo left in place for one of them would bring back nothing.
    onVisit(ids, false);
    announce(t('inbox.cleared'));
  };

  const stepMeta = (step: StartStep) => t('inbox.start.step', { n: START_STEPS.indexOf(step) + 1 });
  const noteMeta = (m: InboxMessage) =>
    `${t(KIND_LABEL[RULE_META[m.rule].kind])} · ${dateKey(m.date)}`;

  const stepRow = (task: StartTask) => {
    const id = startTaskId(task.step);
    const { title, body } = startCopy(task.step, t);
    if (visit.has(id)) return <DeletedRow key={id} title={title} onUndo={() => restore(id)} />;
    const go = () => open(id, targetLink(START_TARGET[task.step], locale));
    return (
      <InboxRow
        key={id}
        glyph={task.done ? CheckIcon : STEP_GLYPH[task.step]}
        glyphColor={task.done ? brand : undefined}
        // Done is a check AND the word, never the colour alone.
        meta={task.done ? `${stepMeta(task.step)} · ${t('inbox.done')}` : stepMeta(task.step)}
        title={title}
        body={body}
        unread={!task.done && !read.has(id)}
        unreadLabel={t('inbox.unread')}
        onOpen={go}
        actions={[goAction(t, !task.done, title, go)]}
        // A done step has nothing left to read: it only opens, or goes.
        icons={
          task.done
            ? [deleteIcon(t, title, () => remove(id))]
            : [
                readIcon(t, read.has(id), title, () => toggleRead(id)),
                deleteIcon(t, title, () => remove(id)),
              ]
        }
      />
    );
  };

  const noteRow = (m: InboxMessage) => {
    const { title, body } = messageCopy(m, t);
    if (visit.has(m.id)) {
      return <DeletedRow key={m.id} title={title} onUndo={() => restore(m.id)} />;
    }
    const { kind } = RULE_META[m.rule];
    const link = messageLink(m, locale);
    const go = () => open(m.id, link);
    return (
      <InboxRow
        key={m.id}
        glyph={KIND_GLYPH[kind]}
        meta={noteMeta(m)}
        title={title}
        body={body}
        unread={!read.has(m.id)}
        unreadLabel={t('inbox.unread')}
        external={'url' in link}
        onOpen={go}
        // A reminder is something to do; an insight or a page is something to look at.
        actions={[goAction(t, kind === 'reminder', title, go)]}
        icons={[
          readIcon(t, read.has(m.id), title, () => toggleRead(m.id)),
          deleteIcon(t, title, () => remove(m.id)),
        ]}
      />
    );
  };

  /** What a deleted id names: a first step or a note still worked out. */
  const awayEntry = (id: string) => {
    const step = START_STEPS.find((s) => startTaskId(s) === id);
    if (step) {
      return {
        glyph: STEP_GLYPH[step],
        kind: stepMeta(step),
        meta: stepMeta(step),
        ...startCopy(step, t),
      };
    }
    const note = messages.find((m) => m.id === id);
    if (!note) return null;
    const { kind } = RULE_META[note.rule];
    return {
      glyph: KIND_GLYPH[kind],
      kind: t(KIND_LABEL[kind]),
      meta: noteMeta(note),
      ...messageCopy(note, t),
    };
  };

  /** A row in Deleted: drawn as read, what it is and when it went (`deletedAt`), and Restore. */
  const awayRow = (mark: DeletedMark) => {
    const entry = awayEntry(mark.id);
    if (!entry) return null;
    return (
      <InboxRow
        key={mark.id}
        glyph={entry.glyph}
        // A mark an older build wrote has no date: the row's own meta, then.
        meta={
          mark.at == null
            ? entry.meta
            : `${entry.kind} · ${t('inbox.deletedOn', { date: date(new Date(mark.at)) })}`
        }
        title={entry.title}
        body={entry.body}
        unread={false}
        unreadLabel={t('inbox.unread')}
        actions={[restoreAction(t, entry.title, () => restore(mark.id))]}
      />
    );
  };

  const listed = steps.length + notes.unread.length + notes.read.length;
  return (
    <>
      {steps.length ? (
        <InboxSection
          first
          title={t('inbox.start.title')}
          hint={t('inbox.start.progress', { done: progress.done, total: progress.total })}
          lead={<StartBar done={progress.done} total={progress.total} />}
        >
          {steps.map(stepRow)}
        </InboxSection>
      ) : null}
      {notes.unread.length ? (
        <InboxSection
          first={!steps.length}
          title={t('inbox.sectionUnread')}
          count={unreadNow.length}
          tone="unread"
          right={
            unreadNow.length ? (
              <SectionAction
                label={t('inbox.markAllRead')}
                icon={DoubleCheckIcon}
                onPress={markAllRead}
              />
            ) : undefined
          }
        >
          {notes.unread.map(noteRow)}
        </InboxSection>
      ) : null}
      {notes.read.length ? (
        <InboxSection
          first={!steps.length && !notes.unread.length}
          title={t('inbox.sectionRead')}
          count={readNow.length}
          right={
            readNow.length ? (
              <SectionAction
                label={t('inbox.deleteAllRead')}
                icon={TrashIcon}
                onPress={deleteAllRead}
              />
            ) : undefined
          }
        >
          {notes.read.map(noteRow)}
        </InboxSection>
      ) : null}
      {!listed ? <EmptyState hint={t('inbox.empty')} /> : null}
      {away.length ? (
        <DeletedSection count={away.length} onClear={clear}>
          {away.map(awayRow)}
        </DeletedSection>
      ) : null}
    </>
  );
};
