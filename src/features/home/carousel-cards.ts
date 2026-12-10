import type { BodyPhase } from '@/db/schema';
import type { Announcement } from '@/features/announcements/data';

import { guidesFor } from './guides';

/** The promos the lifter can put away for a while (each keeps its own snooze in MMKV). */
export type SnoozableCard = 'account' | 'widget' | 'guides';

/**
 * One card of Home's carousel. The ids are React keys and nothing more: none
 * is stored, so a card can be renamed freely.
 */
export type HomeCard =
  | { kind: 'announcement'; id: string; announcement: Announcement }
  | { kind: 'account'; id: string }
  | { kind: 'widget'; id: string }
  | { kind: 'guide'; id: string; docId: string }
  | { kind: 'tip'; id: string }
  | { kind: 'guides'; id: string };

export type HomeCardInput = {
  /** Every announcement shipped (`announcements/data`): the modal shows one once, the card stays. */
  announcements: readonly Announcement[];
  /** A device-only lifter (`users.authKind` 'local'): the account card is theirs alone. */
  localOnly: boolean;
  /** The widget is KNOWN absent (Android said so) — never pitched on an unknown state. */
  widgetAbsent: boolean;
  /** The promos the lifter put away, while their snooze runs. */
  snoozed: ReadonlySet<SnoozableCard>;
  /** The running phase (`body_goals`), which picks the guides. */
  phase: BodyPhase | null;
  /** A running day count (`dayNumber`, `lib/date`): the guides and the tip move on once a day. */
  day: number;
};

/**
 * Home's carousel, in the order it rotates: what is news first (an
 * announcement), then the promos the lifter can put away, then the reading —
 * the guides for their phase, a tip, and the knowledge base itself. Nothing
 * here gates anything: each card is a way in to something reachable elsewhere.
 * The evening nudge for an empty diary left it for Home's "Days to fill in"
 * card (owner's call, 2026-12-10), which asks about today from the same hour.
 */
export const homeCards = (input: HomeCardInput): HomeCard[] => {
  const cards: HomeCard[] = input.announcements.map((announcement) => ({
    kind: 'announcement',
    id: `announcement-${announcement.id}`,
    announcement,
  }));
  if (input.localOnly && !input.snoozed.has('account'))
    cards.push({ kind: 'account', id: 'account' });
  if (input.widgetAbsent && !input.snoozed.has('widget'))
    cards.push({ kind: 'widget', id: 'widget' });
  for (const docId of guidesFor(input.phase, input.day)) {
    cards.push({ kind: 'guide', id: `guide-${docId}`, docId });
  }
  cards.push({ kind: 'tip', id: 'tip' });
  if (!input.snoozed.has('guides')) cards.push({ kind: 'guides', id: 'guides' });
  return cards;
};
