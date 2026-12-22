import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import {
  EnrichedMarkdownText,
  type AccessibilityLabels,
  type Md4cFlags,
} from 'react-native-enriched-markdown';

import { useT, type TFunction } from '@/i18n';

import { DocDemo } from './demos/DocDemo';
import { markdownBlocks } from './markdown-blocks';
import { MarkdownTable } from './MarkdownTable';
import { MARKDOWN_STYLE } from './markdownStyles';
import { openContentLink } from './openContentLink';

/**
 * md4c's flags beyond CommonMark. Only `latexMath` is on by default, and it
 * is turned off: a `$` in a price or a changelog would open a formula (the
 * math engine is compiled out anyway, `package.json` → `enriched-markdown`).
 * Strikethrough stays off so the docs' "~10%" never pairs into a strike, and
 * soft breaks stay soft: a source line break reads as a space, as the
 * 80-column bodies need. A module constant, so the flags never re-send.
 */
const FLAGS: Md4cFlags = { latexMath: false };

/**
 * What a screen reader says around lists, quotes and tables, in the app's
 * language: a label left out is spoken in the library's English. A table is
 * set too though `markdownBlocks` lifts every top-level one out (one inside a
 * quote still reaches the renderer). Math and the code block's wrap toggle are
 * compiled or flagged out, so they have no words here.
 */
const spokenLabels = (t: TFunction): AccessibilityLabels => ({
  list: {
    bulletPoint: t('markdown.bulletPoint'),
    nestedBulletPoint: t('markdown.nestedBulletPoint'),
    orderedItem: t('markdown.orderedItem'),
    nestedOrderedItem: t('markdown.nestedOrderedItem'),
  },
  blockquote: { quote: t('markdown.quote'), nestedQuote: t('markdown.nestedQuote') },
  table: { row: t('markdown.tableRow') },
  rotor: {
    headings: t('markdown.headings'),
    links: t('markdown.links'),
    images: t('markdown.images'),
  },
});

/**
 * Markdown as the app renders it everywhere (docs, legal, release notes):
 * native text from react-native-enriched-markdown in the dark styles, its
 * tables as `MarkdownTable` cards, its `metri-demo` fences as live examples
 * (`DocDemo`), soft breaks as spaces, quotes curled. It is
 * the only module that imports the renderer.
 *
 * A link goes to `onLinkPress` when given — the renderer itself never opens
 * anything — and through `openContentLink` otherwise (in-app routes,
 * calculators, `/nearby/<place>`, the web for the rest). Text is not
 * selectable, as before: the native selection menu adds English-only items.
 */
export const DocMarkdown = ({
  children,
  onLinkPress,
}: {
  children: string;
  onLinkPress?: (url: string) => void;
}) => {
  const t = useT();
  const router = useRouter();
  const blocks = useMemo(() => markdownBlocks(children), [children]);
  const labels = useMemo(() => spokenLabels(t), [t]);

  const open = (url: string) => {
    if (onLinkPress) onLinkPress(url);
    else openContentLink(url, router, t);
  };

  return (
    <>
      {blocks.map((block, i) =>
        block.kind === 'demo' ? (
          // A guide's live example (`demos/`); an id this build lacks draws nothing.
          <DocDemo key={i} id={block.id} params={block.params} />
        ) : block.kind === 'table' ? (
          <MarkdownTable key={i} headers={block.headers} rows={block.rows} onLinkPress={open} />
        ) : (
          <EnrichedMarkdownText
            key={i}
            markdown={block.markdown}
            markdownStyle={MARKDOWN_STYLE}
            md4cFlags={FLAGS}
            accessibilityLabels={labels}
            onLinkPress={({ url }) => open(url)}
            selectable={false}
            // Every block keeps its bottom margin, as before: it is the gap
            // above a table that follows, and above whatever ends the screen.
            allowTrailingMargin
          />
        ),
      )}
    </>
  );
};
