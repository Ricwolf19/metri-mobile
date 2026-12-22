import { useRouter, type Href } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { ChevronRightIcon } from '@/components/icons';
import { cardSlice, SectionLabel } from '@/components/ui';
import { CARD_TITLE, LEAD_TEXT, META_TEXT } from '@/components/ui/typography';
import type { Equipment, ExerciseCategory } from '@/db/schema';
import { CALC_CONTENT } from '@/features/calculators/content';
import { getDocById } from '@/features/docs';
import { exerciseDisplayName } from '@/features/training/labels';
import { exerciseHeads, muscleHeadKey } from '@/features/training/muscles';
import { exerciseLinks, relatedExercises } from '@/features/training/related-exercises';
import { useI18n, useT } from '@/i18n';
import { useTheme } from '@/theme/theme-context';
import { PRESS_RIPPLE } from '@/theme/tokens';

const RIPPLE = { color: PRESS_RIPPLE };

/** `meta`: the line is data (the muscles), not a sentence. */
type Link = { key: string; title: string; body: string; href: Href; meta?: true };

/** One slice of a card: a title, a line under it, a chevron (the knowledge base's `DocRow`). */
const LinkRow = ({ link, index, count }: { link: Link; index: number; count: number }) => {
  const router = useRouter();
  const { muted } = useTheme();
  return (
    <View className={cardSlice(index, count)}>
      <Pressable
        onPress={() => router.push(link.href)}
        android_ripple={RIPPLE}
        accessibilityRole="button"
        accessibilityLabel={`${link.title}. ${link.body}`}
        className={[
          'min-h-11 flex-row items-center gap-3 py-3.5',
          index > 0 ? 'border-t border-ink-700' : '',
        ].join(' ')}
      >
        <View className="min-w-0 flex-1">
          <Text className={CARD_TITLE} numberOfLines={2}>
            {link.title}
          </Text>
          <Text numberOfLines={2} className={`mt-0.5 ${link.meta ? META_TEXT : LEAD_TEXT}`}>
            {link.body}
          </Text>
        </View>
        <ChevronRightIcon color={muted} size={18} />
      </Pressable>
    </View>
  );
};

const LinkList = ({ links }: { links: Link[] }) => (
  <View className="mt-3">
    {links.map((link, i) => (
      <LinkRow key={link.key} link={link} index={i} count={links.length} />
    ))}
  </View>
);

type Props = {
  exercise: {
    id: string;
    category: ExerciseCategory;
    primaryMuscles: string[] | null;
    secondaryMuscles: string[] | null;
    equipment: Equipment | null;
  };
};

/**
 * The end of an exercise's page, as on metrifitness.com's: the catalogue exercises that train
 * what it trains most ("Similar exercises", `relatedExercises`), each opening its own page, then
 * the guides and calculators to read next (`exerciseLinks`). A guide missing in the language
 * shown is left out rather than opened empty.
 */
export const ExerciseReadNext = ({ exercise }: Props) => {
  const t = useT();
  const { locale } = useI18n();

  const similar: Link[] = relatedExercises(exercise).map((e) => ({
    key: e.id,
    title: exerciseDisplayName(e, locale),
    body: exerciseHeads(e)
      .slice(0, 3)
      .map((h) => t(muscleHeadKey(h)))
      .join(' · '),
    href: { pathname: '/training/exercise/[id]', params: { id: e.id } },
    meta: true,
  }));

  const { docs, calcs } = exerciseLinks(exercise);
  const next: Link[] = [
    ...docs.flatMap((id) => {
      const doc = getDocById(locale, id);
      return doc
        ? [
            {
              key: `doc-${id}`,
              title: doc.title,
              body: doc.description,
              href: { pathname: '/docs/[id]', params: { id } } as const,
            },
          ]
        : [];
    }),
    ...calcs.map((id) => ({
      key: `calc-${id}`,
      title: CALC_CONTENT[id][locale].h1,
      body: CALC_CONTENT[id][locale].tagline,
      href: { pathname: '/calculators/[id]', params: { id } } as const,
    })),
  ];

  return (
    <>
      {similar.length ? (
        <>
          <SectionLabel label={t('exercise.similar')} hint={t('exercise.similarHint')} />
          <LinkList links={similar} />
        </>
      ) : null}
      {next.length ? (
        <>
          <SectionLabel label={t('exercise.readNext')} />
          <LinkList links={next} />
        </>
      ) : null}
    </>
  );
};
