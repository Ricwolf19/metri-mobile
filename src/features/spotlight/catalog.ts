import type { Href } from 'expo-router';
import type { ComponentType } from 'react';

import {
  AppleIcon,
  BellIcon,
  BookIcon,
  CalculatorIcon,
  CameraIcon,
  CutleryIcon,
  DropletIcon,
  DumbbellIcon,
  FlameIcon,
  FlaskIcon,
  GalleryIcon,
  GearIcon,
  HelpIcon,
  HistoryIcon,
  HomeIcon,
  type IconProps,
  ListIcon,
  MapIcon,
  MetriIcon,
  PlayIcon,
  PlusIcon,
  ScaleIcon,
  ShieldIcon,
  SparksIcon,
  StarIcon,
} from '@/components/icons';
import { CALC_META, calcShortTitle } from '@/features/calculators/registry';
import { getDocs } from '@/features/docs';
import { exerciseDisplayName } from '@/features/training/labels';
import type { Locale, TFunction, TranslationKey } from '@/i18n';

import { GUIDE_TERMS } from './guide-terms';
import type { SpotlightHit, SpotlightSources } from './search';

type Entry = { id: string; key: TranslationKey; href: Href; icon: ComponentType<IconProps> };

/**
 * Quick actions: what the app-icon shortcuts and Home already start, one tap
 * away. A tab is switched to, never pushed (`isTabHref`): "Today's training"
 * opens the Train tab, whose one Play starts it (so it is not called "Start"),
 * and water is logged on the Nutrition tab's water card.
 */
const ACTIONS: Entry[] = [
  { id: 'train', key: 'spotlight.actionTrain', href: '/(tabs)/training', icon: PlayIcon },
  { id: 'food', key: 'quickActions.food', href: '/food/add', icon: CutleryIcon },
  { id: 'water', key: 'spotlight.actionWater', href: '/(tabs)/nutrition', icon: DropletIcon },
  { id: 'checkin', key: 'spotlight.actionCheckin', href: '/body/checkin', icon: ScaleIcon },
  { id: 'photo', key: 'spotlight.actionPhoto', href: '/progress/capture', icon: CameraIcon },
  { id: 'program', key: 'editor.newProgram', href: '/training/edit/new', icon: PlusIcon },
  // Guides & tools opens on its "How metri works" card, under the quick answers.
  { id: 'how', key: 'explore.howTitle', href: '/explore', icon: MapIcon },
];

/** Every screen a search can land on; the title keys already exist for each. */
const SCREENS: Entry[] = [
  { id: 'home', key: 'tab.home', href: '/(tabs)', icon: HomeIcon },
  { id: 'train', key: 'tab.train', href: '/(tabs)/training', icon: DumbbellIcon },
  { id: 'metrics', key: 'tab.metrics', href: '/(tabs)/metrics', icon: MetriIcon },
  { id: 'nutrition', key: 'tab.nutrition', href: '/(tabs)/nutrition', icon: AppleIcon },
  // The knowledge base: a nested screen since it left the tab bar (2026-12-01).
  { id: 'explore', key: 'explore.title', href: '/explore', icon: BookIcon },
  { id: 'programs', key: 'programs.title', href: '/training/programs', icon: SparksIcon },
  { id: 'library', key: 'exercise.library', href: '/training/exercises', icon: ListIcon },
  { id: 'warmups', key: 'warmup.title', href: '/training/warmups', icon: FlameIcon },
  { id: 'history', key: 'training.sessions', href: '/training/history', icon: HistoryIcon },
  { id: 'photos', key: 'photos.title', href: '/progress', icon: GalleryIcon },
  { id: 'goal', key: 'goal.title', href: '/body/goal', icon: ScaleIcon },
  { id: 'ideas', key: 'food.ideasTitle', href: '/food/ideas', icon: SparksIcon },
  { id: 'plan', key: 'plan.title', href: '/plan', icon: StarIcon },
  { id: 'profile', key: 'profile.title', href: '/profile', icon: GearIcon },
  { id: 'notifications', key: 'menu.notifications', href: '/notifications', icon: BellIcon },
  { id: 'faq', key: 'faq.title', href: '/faq', icon: HelpIcon },
  { id: 'beta', key: 'beta.title', href: '/beta', icon: FlaskIcon },
  { id: 'legal', key: 'legal.title', href: '/legal', icon: ShieldIcon },
];

/** The glyph of a hit that brings none of its own. */
export const KIND_ICON: Record<SpotlightHit['kind'], ComponentType<IconProps>> = {
  action: PlayIcon,
  screen: HomeIcon,
  exercise: DumbbellIcon,
  guide: BookIcon,
  calculator: CalculatorIcon,
};

const entries = (list: Entry[], kind: 'action' | 'screen', t: TFunction, other: TFunction) =>
  list.map((e): SpotlightHit => ({
    id: e.id,
    kind,
    title: t(e.key),
    // Found by its name in the other language too.
    terms: [other(e.key)],
    href: e.href,
    icon: e.icon,
  }));

/**
 * Everything the spotlight searches, read once per open — small tables and
 * static lists — so typing never touches SQLite.
 */
export const spotlightSources = (
  t: TFunction,
  other: TFunction,
  locale: Locale,
  exercises: readonly { id: string; name: string }[],
): SpotlightSources => ({
  actions: entries(ACTIONS, 'action', t, other),
  screens: entries(SCREENS, 'screen', t, other),
  exercises: exercises.map((e) => ({
    id: e.id,
    kind: 'exercise',
    title: exerciseDisplayName(e, locale),
    terms: [e.name, exerciseDisplayName(e, locale === 'es' ? 'en' : 'es')],
    href: { pathname: '/training/exercise/[id]', params: { id: e.id } },
  })),
  docs: getDocs(locale),
  guideTerms: GUIDE_TERMS,
  calculators: CALC_META.map((m) => ({
    id: m.id,
    kind: 'calculator',
    title: calcShortTitle(m.id, locale),
    terms: [calcShortTitle(m.id, locale === 'es' ? 'en' : 'es')],
    href: { pathname: '/calculators/[id]', params: { id: m.id } },
    icon: m.icon,
  })),
});
