import { useRouter } from 'expo-router';
import { useState, type ReactNode } from 'react';

import { BookIcon, SmartphoneIcon, SparksIcon, StarIcon } from '@/components/icons';
import { Carousel, SCREEN_GUTTER, SectionLabel, type CarouselPage } from '@/components/ui';
import type { BodyPhase } from '@/db/schema';
import { ANNOUNCEMENT_ICON } from '@/features/announcements/AnnouncementModal';
import { ANNOUNCEMENTS } from '@/features/announcements/data';
import { useAuth } from '@/features/auth/auth-context';
import { getDocById } from '@/features/docs';
import { tipForDay } from '@/features/notifications/tips';
import { pinWidget } from '@/features/widget/pin';
import { useWidgetInstalled } from '@/features/widget/useWidgetInstalled';
import { useI18n, useT, type TranslationKey } from '@/i18n';
import { settings } from '@/lib/storage';
import { useFocusRead } from '@/lib/useFocusRead';

import { homeCards, type HomeCard, type SnoozableCard } from '../carousel-cards';
import { docTeaser } from '../guides';
import { CarouselCard } from './CarouselCard';

type Props = {
  phase: BodyPhase | null;
  /** A running day count (`dayNumber`): the guides and the tip move on once a day. */
  day: number;
};

/** Each promo's snooze, kept where its banner kept it (the ids outlive the banners). */
const SNOOZES: Record<SnoozableCard, { until: () => number; snooze: () => void }> = {
  account: {
    until: () => settings.getLocalBannerSnoozedUntil(),
    snooze: () => settings.snoozeLocalBanner(),
  },
  widget: {
    until: () => settings.getWidgetPromoSnoozedUntil(),
    snooze: () => settings.snoozeWidgetPromo(),
  },
  guides: {
    until: () => settings.getDocsPromoSnoozedUntil(),
    snooze: () => settings.snoozeDocsPromo(),
  },
};

/** The promos whose snooze is still running. */
const readSnoozed = (): ReadonlySet<SnoozableCard> => {
  const now = Date.now();
  return new Set(
    (Object.keys(SNOOZES) as SnoozableCard[]).filter((card) => now < SNOOZES[card].until()),
  );
};

/** Why a guide is on Home: the phase it was picked for, or the start. */
const GUIDE_KICKER: Record<BodyPhase | 'none', TranslationKey> = {
  cut: 'home.guideForCut',
  bulk: 'home.guideForBulk',
  maintain: 'home.guideForMaintain',
  recomp: 'home.guideForRecomp',
  none: 'home.guideToStart',
};

/**
 * The end of Home: a carousel of what is worth a look today — an announcement,
 * the promos that used to be banners (an account
 * for a device-only lifter, the widget, the knowledge base), the guides for
 * the phase running and a tip. Which cards, and in what order, is
 * `homeCards`'; this only draws them, under their "For you" heading, and runs
 * their actions.
 */
export const HomeCarousel = ({ phase, day }: Props) => {
  const t = useT();
  const { locale } = useI18n();
  const router = useRouter();
  const { isLocalOnly } = useAuth();
  const widgetInstalled = useWidgetInstalled();
  // Re-read on each return to Home, so a snooze that ran out brings its card back.
  const snoozedStored = useFocusRead(readSnoozed);
  // Put away here, on this visit: gone at once, before the next read.
  const [putAway, setPutAway] = useState<ReadonlySet<SnoozableCard>>(new Set());
  const [pinUnsupported, setPinUnsupported] = useState(false);

  const putAwayCard = (card: SnoozableCard) => {
    SNOOZES[card].snooze();
    setPutAway((prev) => new Set([...prev, card]));
  };

  const cards = homeCards({
    announcements: ANNOUNCEMENTS,
    localOnly: isLocalOnly,
    widgetAbsent: widgetInstalled === false,
    snoozed: new Set([...snoozedStored, ...putAway]),
    phase,
    day,
  });

  const page = (card: HomeCard): ReactNode => {
    switch (card.kind) {
      case 'announcement': {
        const { announcement } = card;
        const href = announcement.href;
        return (
          <CarouselCard
            kicker={t('home.cardNews')}
            Icon={ANNOUNCEMENT_ICON[announcement.kind]}
            title={t(announcement.titleKey)}
            body={t(announcement.bodyKey)}
            action={
              href ? { label: t('ann.seeMore'), onPress: () => router.push(href) } : undefined
            }
          />
        );
      }
      case 'account':
        return (
          <CarouselCard
            kicker={t('home.cardAccount')}
            Icon={StarIcon}
            title={t('banner.localTitle')}
            body={t('banner.localBody')}
            action={{ label: t('banner.localCta'), onPress: () => router.push('/(auth)/sign-up') }}
            onDismiss={() => putAwayCard('account')}
          />
        );
      case 'widget':
        return (
          <CarouselCard
            kicker={t('home.cardWidget')}
            Icon={SmartphoneIcon}
            title={t('home.widgetPromoTitle')}
            body={t(pinUnsupported ? 'home.widgetPromoManual' : 'home.widgetPromoBody')}
            // A launcher that cannot pin from the app gets the long-press way, not a dead button.
            action={
              pinUnsupported
                ? undefined
                : {
                    label: t('home.widgetPromoAdd'),
                    onPress: () =>
                      void pinWidget().then((accepted) => {
                        if (!accepted) setPinUnsupported(true);
                      }),
                  }
            }
            onDismiss={() => putAwayCard('widget')}
          />
        );
      case 'guide': {
        const doc = getDocById(locale, card.docId);
        if (!doc) return null;
        return (
          <CarouselCard
            kicker={t(GUIDE_KICKER[phase ?? 'none'])}
            Icon={BookIcon}
            title={doc.title}
            body={docTeaser(doc.body)}
            action={{
              label: t('home.readGuide'),
              onPress: () => router.push({ pathname: '/docs/[id]', params: { id: doc.id } }),
            }}
          />
        );
      }
      case 'tip': {
        // The day's notification tip: the pool in turn, one a day.
        const tip = tipForDay(locale, day);
        return (
          <CarouselCard
            kicker={t('home.cardTip')}
            Icon={SparksIcon}
            title={tip.title}
            body={tip.body}
          />
        );
      }
      case 'guides':
        return (
          <CarouselCard
            kicker={t('explore.title')}
            Icon={BookIcon}
            title={t('home.docsPromoTitle')}
            body={t('home.docsPromoBody')}
            // Opened, it has done its job: it rests as long as a dismissal would.
            action={{
              label: t('home.docsPromoCta'),
              onPress: () => {
                putAwayCard('guides');
                router.push('/explore');
              },
            }}
            onDismiss={() => putAwayCard('guides')}
          />
        );
    }
  };

  const pages: CarouselPage[] = cards.flatMap((card) => {
    const node = page(card);
    return node ? [{ key: card.id, node }] : [];
  });

  // Nothing to show is no section at all: never a heading over an empty space.
  if (!pages.length) return null;

  return (
    <>
      {/* Ruled: it follows History's lone row on the bare page. */}
      <SectionLabel label={t('home.forYou')} rule />
      {/* Keyed by its cards: a set that changes (a card put away, the evening's nudge,
          a new day's guides) starts a fresh row on its first page. Android's horizontal
          scroll view keeps its offset when its content shrinks, so putting away the
          last card — "Open the guides" does, on the way out — left the row scrolled
          past its end: "For you" over an empty page. */}
      <Carousel key={pages.map((page) => page.key).join('|')} pages={pages} bleed={SCREEN_GUTTER} />
    </>
  );
};
