import { DoubleCheckIcon, MailIcon, TrashIcon } from '@/components/icons';
import type { TFunction } from '@/i18n';

import type { RowAction, RowIcon } from './InboxRow';

/**
 * The buttons every row of the inbox carries (owner's call), named with the row's title so a
 * screen reader knows which row each acts on. Pure: the panes pass what runs.
 */

/** Do it (a step to do, a reminder) or Open (an insight, a page, a done step): the row's own tap. */
export const goAction = (
  t: TFunction,
  doIt: boolean,
  title: string,
  onPress: () => void,
): RowAction => ({
  label: t(doIt ? 'inbox.doIt' : 'inbox.open'),
  accessibilityLabel: t(doIt ? 'inbox.doItNamed' : 'inbox.openNamed', { title }),
  onPress,
  primary: true,
});

/** A deleted row's way back. */
export const restoreAction = (t: TFunction, title: string, onPress: () => void): RowAction => ({
  label: t('inbox.restore'),
  accessibilityLabel: t('inbox.restoreNamed', { title }),
  onPress,
  primary: true,
});

/** The double check while unread, the closed envelope once read ("Mark as unread"). */
export const readIcon = (
  t: TFunction,
  read: boolean,
  title: string,
  onPress: () => void,
): RowIcon =>
  read
    ? {
        key: 'unread',
        icon: MailIcon,
        accessibilityLabel: t('inbox.markUnreadNamed', { title }),
        onPress,
      }
    : {
        key: 'read',
        icon: DoubleCheckIcon,
        accessibilityLabel: t('inbox.markReadNamed', { title }),
        onPress,
      };

/** The bin: to Deleted, from where it can be restored (a tap: nothing is lost yet). */
export const deleteIcon = (t: TFunction, title: string, onPress: () => void): RowIcon => ({
  key: 'delete',
  icon: TrashIcon,
  accessibilityLabel: t('inbox.deleteNamed', { title }),
  onPress,
});
