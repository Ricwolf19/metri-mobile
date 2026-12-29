import { useRouter } from 'expo-router';

import { TextLink } from '@/components/ui';
import { useI18n, useT } from '@/i18n';

import { docRoute, parseDocLink, type DocLink } from './doc-link';
import { getDocById } from './index';

type Props = {
  /** `'<id>'` or `'<id>#<section>'` (English slug); `app-links.test.ts` holds it to a real guide. */
  docId: DocLink;
  center?: boolean;
  className?: string;
};

/**
 * An empty state's secondary way on (docs/guides.md "Links into a guide"): "How it
 * works", opening the "How metri works" guide that walks through the screen,
 * at its section in the reader's language. Never the empty state's main
 * action — that stays the button that fills it.
 */
export const HowItWorksLink = ({ docId, center, className }: Props) => {
  const t = useT();
  const { locale } = useI18n();
  const router = useRouter();
  const guide = getDocById(locale, parseDocLink(docId).id);
  if (!guide) return null;
  return (
    <TextLink
      label={t('docs.howItWorks')}
      accessibilityLabel={t('docs.howItWorksA11y', { name: guide.title })}
      onPress={() => router.push(docRoute(locale, docId))}
      center={center}
      // A 44 dp row: the link's own line is a small target.
      className={['min-h-11 justify-center', className ?? ''].join(' ')}
    />
  );
};
