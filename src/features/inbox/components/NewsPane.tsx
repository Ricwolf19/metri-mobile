import { useMemo } from 'react';
import { View } from 'react-native';

import { DoubleCheckIcon, ExternalLinkIcon, SparksIcon, TrashIcon } from '@/components/icons';
import { EmptyState, TextLink } from '@/components/ui';
import { betaLinks } from '@/features/beta/links';
import { useI18n, useT } from '@/i18n';
import { announce } from '@/lib/announce';
import { openExternal } from '@/lib/open-external';
import { useDateFormat } from '@/lib/useDateFormat';

import { newsLink, type InboxLink } from '../copy';
import { newsMarkId, newsSections, restorableMarks } from '../state';
import {
  deleteItems,
  markNewsSeen,
  markNewsUnseen,
  purgeItems,
  restoreItems,
  useInboxState,
} from '../store';
import { whatsNewList, type WhatsNewItem } from '../whats-new';
import { DeletedRow } from './DeletedRow';
import { DeletedSection } from './DeletedSection';
import { InboxRow, type InboxGlyph } from './InboxRow';
import { InboxSection, SectionAction } from './InboxSection';
import { deleteIcon, goAction, readIcon, restoreAction } from './row-actions';

type Props = {
  userId: string;
  /** Ids deleted during this visit (`newsMarkId`): drawn in place with Undo until the inbox closes. */
  visit: ReadonlySet<string>;
  /** A row deleted (true) or brought back (false) during this visit. */
  onVisit: (ids: readonly string[], deleted: boolean) => void;
  /** Goes where an item leads (the sheet closes first for a screen of the app). */
  onFollow: (link: InboxLink) => void;
};

/**
 * The What's new segment, in the notes' three sections (owner's call,
 * 2026-12-03): Unread, with "Mark all as read"; Read, drawn as read, with "Delete all
 * read"; Deleted, folded. An item is read when it is opened, marked with its
 * double check or with "Mark all as read" — no longer by being looked at, or
 * "Mark as unread" could never hold. "See every release" closes the list.
 */
export const NewsPane = ({ userId, visit, onVisit, onFollow }: Props) => {
  const t = useT();
  const { locale } = useI18n();
  const { date, dateKey } = useDateFormat();
  const { seen, deleted, deletedMarks } = useInboxState(userId);
  const news = useMemo(() => whatsNewList(), []);

  // Deleted before this visit: out of the lists. This visit's stay in place, with Undo.
  const hidden = useMemo(
    () => new Set([...deleted].filter((id) => !visit.has(id))),
    [deleted, visit],
  );
  const sections = newsSections(news, seen, hidden);
  const unreadNow = sections.unread.filter((item) => !visit.has(newsMarkId(item.id)));
  const readNow = sections.read.filter((item) => !visit.has(newsMarkId(item.id)));
  const away = restorableMarks(deletedMarks, new Set(news.map((item) => newsMarkId(item.id))));

  const toggleSeen = (item: WhatsNewItem) => {
    if (seen.has(item.id)) {
      markNewsUnseen([item.id]);
      announce(t('inbox.markedUnread'));
    } else {
      markNewsSeen([item.id]);
      announce(t('inbox.markedRead'));
    }
  };
  const remove = (item: WhatsNewItem) => {
    const id = newsMarkId(item.id);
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
    markNewsSeen(unreadNow.map((item) => item.id));
    announce(t('inbox.allRead'));
  };
  const deleteAllRead = () => {
    deleteItems(readNow.map((item) => newsMarkId(item.id)));
    announce(t('inbox.readDeleted'));
  };
  const clear = () => {
    const ids = away.map((mark) => mark.id);
    purgeItems(ids);
    // An Undo left in place for one of them would bring back nothing.
    onVisit(ids, false);
    announce(t('inbox.cleared'));
  };

  const meta = (item: WhatsNewItem) =>
    [
      item.kind === 'web' ? t('inbox.web') : '',
      item.version ? t('inbox.version', { version: item.version }) : '',
      dateKey(item.date),
    ]
      .filter(Boolean)
      .join(' · ');
  const glyph = (item: WhatsNewItem): InboxGlyph =>
    item.kind === 'web' ? ExternalLinkIcon : SparksIcon;

  const row = (item: WhatsNewItem) => {
    const id = newsMarkId(item.id);
    const { title, body } = item.copy[locale];
    if (visit.has(id)) return <DeletedRow key={id} title={title} onUndo={() => restore(id)} />;
    const link = newsLink(item, locale);
    const go = link
      ? () => {
          markNewsSeen([item.id]);
          onFollow(link);
        }
      : undefined;
    return (
      <InboxRow
        key={id}
        glyph={glyph(item)}
        meta={meta(item)}
        title={title}
        body={body}
        unread={!seen.has(item.id)}
        unreadLabel={t('inbox.new')}
        external={link != null && 'url' in link}
        onOpen={go}
        actions={go ? [goAction(t, false, title, go)] : []}
        icons={[
          readIcon(t, seen.has(item.id), title, () => toggleSeen(item)),
          deleteIcon(t, title, () => remove(item)),
        ]}
      />
    );
  };

  /** A row in Deleted: drawn as read, when it went, and Restore. */
  const awayRow = (mark: { id: string; at: number | null }) => {
    const item = news.find((n) => newsMarkId(n.id) === mark.id);
    if (!item) return null;
    const { title, body } = item.copy[locale];
    return (
      <InboxRow
        key={mark.id}
        glyph={glyph(item)}
        meta={
          mark.at == null
            ? meta(item)
            : `${t('inbox.kind.news')} · ${t('inbox.deletedOn', { date: date(new Date(mark.at)) })}`
        }
        title={title}
        body={body}
        unread={false}
        unreadLabel={t('inbox.new')}
        actions={[restoreAction(t, title, () => restore(mark.id))]}
      />
    );
  };

  return (
    <>
      {sections.unread.length ? (
        <InboxSection
          first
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
          {sections.unread.map(row)}
        </InboxSection>
      ) : null}
      {sections.read.length ? (
        <InboxSection
          first={!sections.unread.length}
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
          {sections.read.map(row)}
        </InboxSection>
      ) : null}
      {!sections.unread.length && !sections.read.length ? (
        <EmptyState hint={t('inbox.newsEmpty')} />
      ) : null}
      {away.length ? (
        <DeletedSection count={away.length} onClear={clear}>
          {away.map(awayRow)}
        </DeletedSection>
      ) : null}
      <View className="mt-4 min-h-11 justify-center">
        <TextLink
          label={t('inbox.allReleases')}
          onPress={() => openExternal(betaLinks.releases)}
          size="base"
        />
      </View>
    </>
  );
};
