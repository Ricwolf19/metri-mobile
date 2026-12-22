import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import {
  CheckCircleIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  ChevronUpIcon,
} from '@/components/icons';
import { PICKER_STOPS, ScrollArea, Sheet } from '@/components/ui';
import { LEAD_TEXT, META_TEXT } from '@/components/ui/typography';
import { CATEGORY_LABEL } from '@/features/explore/topics';
import { useI18n, useT } from '@/i18n';
import { useNumberFormat } from '@/lib/useNumberFormat';
import { useTheme } from '@/theme/theme-context';
import { PRESS_RIPPLE } from '@/theme/tokens';

import { docsByCategory } from './catalog';
import { docOutline } from './doc-sections';
import { getDocs } from './index';
import { useReadDocs } from './read-marks';
import type { DocCategory, DocSection } from './types';

const RIPPLE = { color: PRESS_RIPPLE };

type Props = {
  visible: boolean;
  onClose: () => void;
  /** The guide on screen: its section and its own sections open first, and it is marked. */
  currentId?: string;
  /** Scroll the guide on screen to one of its sections (its `slug`). */
  onJump?: (slug: string) => void;
};

/** A set with `value` flipped. */
const toggled = <T,>(set: ReadonlySet<T>, value: T): Set<T> => {
  const next = new Set(set);
  if (next.has(value)) next.delete(value);
  else next.add(value);
  return next;
};

/**
 * Every guide as a tree, like the website's docs sidebar: the sections fold
 * open, then their guides, then a guide's own `##` sections, and a tap on any
 * of them goes there — the guide on screen just scrolls. Opened from the book
 * of Guides & tools and from every guide's top bar.
 */
export const TopicBrowser = ({ visible, onClose, currentId, onJump }: Props) => {
  const t = useT();
  const { locale } = useI18n();
  const router = useRouter();
  const { brand, muted } = useTheme();
  const { num } = useNumberFormat();
  const read = useReadDocs();
  const docs = getDocs(locale);
  const groups = useMemo(() => docsByCategory(docs), [docs]);
  const current = docs.find((d) => d.id === currentId);

  const [openSections, setOpenSections] = useState<ReadonlySet<DocCategory>>(
    () => new Set(current ? [current.category] : []),
  );
  const [openGuides, setOpenGuides] = useState<ReadonlySet<string>>(
    () => new Set(current ? [current.id] : []),
  );

  // The sheet closes first: a Modal stays drawn over a pushed screen.
  const go = (doc: DocSection, slug?: string) => {
    onClose();
    if (doc.id === currentId && onJump) onJump(slug ?? '');
    else
      router.push({
        pathname: '/docs/[id]',
        params: slug ? { id: doc.id, section: slug } : { id: doc.id },
      });
  };

  return (
    <Sheet visible={visible} onClose={onClose} snapPoints={PICKER_STOPS} openFull>
      <ScrollArea inSheet>
        <Text accessibilityRole="header" className="mb-2 text-xl font-sans-bold text-ink-50">
          {t('docs.browseTitle')}
        </Text>
        {groups.map(({ category, docs: guides }) => {
          const open = openSections.has(category);
          const Chevron = open ? ChevronUpIcon : ChevronDownIcon;
          return (
            <View key={category} className="border-b border-ink-700">
              <Pressable
                onPress={() => setOpenSections((s) => toggled(s, category))}
                android_ripple={RIPPLE}
                accessibilityRole="button"
                accessibilityLabel={t(CATEGORY_LABEL[category])}
                accessibilityState={{ expanded: open }}
                className="min-h-12 flex-row items-center gap-3 py-3"
              >
                <Text className="flex-1 text-lg font-sans-semibold text-ink-50">
                  {t(CATEGORY_LABEL[category])}
                </Text>
                <Text className={`font-mono ${META_TEXT}`}>{num(guides.length)}</Text>
                <Chevron color={muted} size={18} />
              </Pressable>
              {open ? (
                <View className="pb-2">
                  {guides.map((doc) => {
                    const outline = docOutline(doc.body);
                    const guideOpen = openGuides.has(doc.id);
                    const here = doc.id === currentId;
                    const GuideChevron = guideOpen ? ChevronUpIcon : ChevronDownIcon;
                    return (
                      <View key={doc.id}>
                        <View className="flex-row items-center">
                          <Pressable
                            onPress={() => go(doc)}
                            android_ripple={RIPPLE}
                            accessibilityRole="button"
                            accessibilityState={{ selected: here }}
                            accessibilityLabel={[doc.title, read.has(doc.id) ? t('docs.read') : '']
                              .filter(Boolean)
                              .join('. ')}
                            className="min-h-11 flex-1 flex-row items-center gap-2 py-2.5 pl-3"
                          >
                            <View
                              className={[
                                'h-5 w-0.5 rounded-full',
                                here ? 'bg-lime-400' : 'bg-ink-700',
                              ].join(' ')}
                            />
                            <Text
                              className={[
                                'flex-1 text-base',
                                here ? 'font-sans-semibold text-accent' : 'text-ink-200',
                              ].join(' ')}
                            >
                              {doc.title}
                            </Text>
                            {read.has(doc.id) ? <CheckCircleIcon color={brand} size={16} /> : null}
                          </Pressable>
                          {outline.length ? (
                            <Pressable
                              onPress={() => setOpenGuides((s) => toggled(s, doc.id))}
                              hitSlop={6}
                              accessibilityRole="button"
                              accessibilityLabel={t('docs.sectionsOf', { title: doc.title })}
                              accessibilityState={{ expanded: guideOpen }}
                              className="h-11 w-11 items-center justify-center"
                            >
                              <GuideChevron color={muted} size={16} />
                            </Pressable>
                          ) : (
                            <View className="w-11" />
                          )}
                        </View>
                        {guideOpen
                          ? outline.map((heading) => (
                              <Pressable
                                key={heading.slug}
                                onPress={() => go(doc, heading.slug)}
                                android_ripple={RIPPLE}
                                accessibilityRole="button"
                                className="ml-6 min-h-11 flex-row items-center gap-2 border-l border-ink-700 py-2 pl-4"
                              >
                                <Text className={`flex-1 ${LEAD_TEXT}`}>{heading.title}</Text>
                                <ChevronRightIcon color={muted} size={14} />
                              </Pressable>
                            ))
                          : null}
                      </View>
                    );
                  })}
                </View>
              ) : null}
            </View>
          );
        })}
      </ScrollArea>
    </Sheet>
  );
};
