import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';

import { BookIcon, HelpIcon, ListIcon } from '@/components/icons';
import { TopBar } from '@/components/TopBar';
import {
  EmptyState,
  IconButton,
  Input,
  Screen,
  SectionLabel,
  SegmentedControl,
} from '@/components/ui';
import { CALC_CONTENT } from '@/features/calculators/content';
import { CALC_META } from '@/features/calculators/registry';
import type { CalcId } from '@/features/calculators/types';
import { getDocs, searchDocs, type DocSection } from '@/features/docs';
import { docsByCategory } from '@/features/docs/catalog';
import { DocRow } from '@/features/docs/DocRow';
import { useReadDocs } from '@/features/docs/read-marks';
import { TopicBrowser } from '@/features/docs/TopicBrowser';
import { HowItWorksCard } from '@/features/explore/HowItWorksCard';
import { KnowledgeCheckCard } from '@/features/explore/KnowledgeCheckCard';
import { QuickAnswersCard } from '@/features/explore/QuickAnswersCard';
import { ToolCard, type Tool } from '@/features/explore/ToolCard';
import { CATEGORY_LABEL, TOOL_GROUPS } from '@/features/explore/topics';
import { useI18n, useT } from '@/i18n';
import { FRESH_LIST } from '@/lib/fresh-list';
import { fold } from '@/lib/text';
import { tokenHex } from '@/theme/tokens';

/** The browse glyph, as strong as the bar's back chevron. */
const BAR_GLYPH = tokenHex('--ink-100');

type Shelf = 'guides' | 'tools';

/** One line of the virtualized page: whatever sits between two others. */
type Row =
  | { kind: 'intro'; key: string }
  | { kind: 'label'; key: string; label: string; first: boolean; hint?: string }
  | { kind: 'doc'; key: string; doc: DocSection; index: number; count: number }
  | { kind: 'tool'; key: string; tool: Tool }
  | { kind: 'empty'; key: string };

/** Tools a card a line: a name and what it works out wrap at any size. */
const toolRows = (key: string, tools: Tool[]): Row[] =>
  tools.map((tool) => ({ kind: 'tool' as const, key: `${key}-${tool.id}`, tool }));

/** A section of guides: its label, then its guides as slices of one card. */
const docRows = (key: string, label: string, first: boolean, docs: DocSection[]): Row[] => [
  { kind: 'label', key: `label-${key}`, label, first },
  ...docs.map((doc, index) => ({
    kind: 'doc' as const,
    key: `doc-${doc.id}`,
    doc,
    index,
    count: docs.length,
  })),
];

/**
 * The knowledge base, split as metrifitness.com splits it (owner's call,
 * 2026-12-01): Guides — the quick answers, the knowledge check and the
 * roadmap, then every guide under the web's docs sections, each with its
 * one-line description and a read mark — and Tools, the calculators in the
 * web's three groups with the exercise library. The search above both finds
 * anything; the bar's list glyph opens every guide as a tree. A nested screen
 * since 2026-12-01, still at `/explore` so every link that names it lands.
 */
const Explore = () => {
  const t = useT();
  const { locale } = useI18n();
  const { q } = useLocalSearchParams<{ q?: string }>();
  const [query, setQuery] = useState(q ?? '');
  const [shelf, setShelf] = useState<Shelf>('guides');
  const [browsing, setBrowsing] = useState(false);
  const read = useReadDocs();

  // Adopt an incoming ?q= (doc tag taps) even after first mount.
  const [prevQ, setPrevQ] = useState(q);
  if (q !== prevQ) {
    setPrevQ(q);
    setQuery(q ?? '');
  }

  const docs = useMemo(() => getDocs(locale), [locale]);

  // Tools keep their identity across renders (the search re-renders this
  // screen per keystroke), so the memoised `ToolCard` actually skips. A
  // calculator reads as on metrifitness.com's tools index: its name and its tagline.
  const { calcTool, libraryTool, answersTool } = useMemo(() => {
    const calcTools = new Map<CalcId, Tool>(
      CALC_META.map((m) => [
        m.id,
        {
          id: `calc-${m.id}`,
          title: CALC_CONTENT[m.id][locale].h1,
          body: CALC_CONTENT[m.id][locale].tagline,
          href: { pathname: '/calculators/[id]', params: { id: m.id } },
          icon: m.icon,
        },
      ]),
    );
    // The exercise library is consultable knowledge, so it lives here too.
    const library: Tool = {
      id: 'exercise-library',
      title: t('exercise.library'),
      body: t('explore.libraryBody'),
      href: '/training/exercises',
      icon: BookIcon,
    };
    // The quick answers' own card heads the guides; a search finds them as a tool.
    const answers: Tool = {
      id: 'faq',
      title: t('faq.title'),
      body: t('explore.faqBody'),
      href: '/faq',
      icon: HelpIcon,
    };
    return {
      // Every id passed in is a CALC_META id; the fallback only keeps the type honest.
      calcTool: (id: CalcId): Tool => calcTools.get(id) ?? library,
      libraryTool: library,
      answersTool: answers,
    };
  }, [locale, t]);

  // Accents folded, as `searchDocs` folds the guides: "proteina" finds "Proteína".
  const needle = fold(query.trim());

  // A new word or shelf is a new list: it starts at its first rows (`FRESH_LIST` keeps it there).
  const list = useRef<FlashListRef<Row>>(null);
  useEffect(() => {
    list.current?.scrollToOffset({ offset: 0, animated: false });
  }, [needle, shelf]);

  const rows = useMemo<Row[]>(() => {
    if (needle) {
      const guides = searchDocs(docs, needle);
      // A tool is found by its name or by what it works out, accents aside.
      const tools = [answersTool, libraryTool, ...CALC_META.map((m) => calcTool(m.id))].filter(
        (tool) => fold(`${tool.title} ${tool.body}`).includes(needle),
      );
      if (!guides.length && !tools.length) return [{ kind: 'empty', key: 'empty' }];
      return [
        ...(guides.length ? docRows('results', t('explore.tabGuides'), true, guides) : []),
        ...(tools.length
          ? [
              {
                kind: 'label' as const,
                key: 'label-tools',
                label: t('explore.tabTools'),
                first: !guides.length,
              },
              ...toolRows('tools', tools),
            ]
          : []),
      ];
    }
    // The web's three groups, each named and said in a line, its tools a card each;
    // the exercise library opens Training.
    if (shelf === 'tools') {
      return TOOL_GROUPS.flatMap((group, i) => [
        {
          kind: 'label' as const,
          key: `label-${group.key}`,
          label: t(group.key),
          hint: t(group.hint),
          first: i === 0,
        },
        ...toolRows(group.key, [
          ...(group.library ? [libraryTool] : []),
          ...group.calcs.map(calcTool),
        ]),
      ]);
    }
    return [
      { kind: 'intro', key: 'intro' },
      ...docsByCategory(docs).flatMap(({ category, docs: guides }) =>
        docRows(category, t(CATEGORY_LABEL[category]), false, guides),
      ),
    ];
  }, [needle, shelf, docs, t, calcTool, libraryTool, answersTool]);

  const renderRow = ({ item }: { item: Row }) => {
    switch (item.kind) {
      case 'intro':
        return (
          <View className="mt-5 gap-3">
            <QuickAnswersCard />
            <HowItWorksCard read={read} />
            <KnowledgeCheckCard />
          </View>
        );
      case 'label':
        return (
          <SectionLabel
            label={item.label}
            hint={item.hint}
            className={item.first ? 'mt-5' : 'mt-7'}
          />
        );
      case 'doc':
        return (
          <DocRow
            doc={item.doc}
            index={item.index}
            count={item.count}
            read={read.has(item.doc.id)}
          />
        );
      case 'tool':
        return <ToolCard tool={item.tool} />;
      case 'empty':
        return (
          <View className="mt-10">
            <EmptyState hint={t('explore.noResults')} />
          </View>
        );
    }
  };

  return (
    // The search and the split stay put under the bar, so the room above them
    // does too (`pt-2`: TOP_BAR_GAP); the list scrolls beneath them.
    <Screen
      contentClassName="px-5 pt-2"
      header={
        <TopBar
          showBack
          title={t('explore.title')}
          right={
            <IconButton
              icon={<ListIcon color={BAR_GLYPH} size={18} />}
              onPress={() => setBrowsing(true)}
              accessibilityLabel={t('docs.browse')}
            />
          }
        />
      }
    >
      <Input
        value={query}
        onChangeText={setQuery}
        search={t('explore.searchPh')}
        autoCapitalize="none"
        autoCorrect={false}
      />
      {needle ? null : (
        <View className="mt-3">
          <SegmentedControl<Shelf>
            segments={[
              { value: 'guides', label: t('explore.tabGuides') },
              { value: 'tools', label: t('explore.tabTools') },
            ]}
            value={shelf}
            onChange={setShelf}
          />
        </View>
      )}
      <FlashList
        ref={list}
        data={rows}
        maintainVisibleContentPosition={FRESH_LIST}
        renderItem={renderRow}
        keyExtractor={(row) => row.key}
        getItemType={(row) => row.kind}
        extraData={read}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
        // Android 12+'s stretch overscroll takes the next touch while it relaxes
        // (AGENTS "No overscroll stretch").
        overScrollMode="never"
        contentContainerStyle={{ paddingBottom: 48 }}
      />
      <TopicBrowser visible={browsing} onClose={() => setBrowsing(false)} />
    </Screen>
  );
};

export default Explore;
