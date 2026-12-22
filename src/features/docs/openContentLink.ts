import type { useRouter } from 'expo-router';

import { isCalcId } from '@/features/calculators/types';
import { isNearbyPlace, nearbyUrl } from '@/features/nearby/nearby';
import type { TFunction } from '@/i18n';
import { WEB_URL } from '@/lib/env';
import { openExternal } from '@/lib/open-external';

type Router = ReturnType<typeof useRouter>;

/**
 * Doc bodies are prose shared with the website, so a markdown link is a path
 * — and Android has no Activity for a bare path, so handing one to
 * `Linking.openURL` throws.
 *
 * Resolution order: `/docs/<id>` (with an optional `#<section>`) opens the
 * guide in-app, `/food/<id>` the food card, `/calculators/<id>` the calculator,
 * `/nearby/<place>` a Google Maps search; anything else opens the website page
 * in the browser. `scripts/sync-docs.ts` writes a web guide's calculator links
 * as `/calculators/<id>` from the web's own routes, so no slug table lives
 * here; a web calculator the app lacked would stay a web link and open the
 * site (the app has them all today).
 * Never throws. The translator is a parameter, not an import, so this module
 * stays free of the i18n provider's React Native imports.
 */
export const openContentLink = (href: string, router: Router, t: TFunction): void => {
  if (/^https?:\/\//.test(href) || !href.startsWith('/')) {
    // A full URL, or mailto:, tel:, anchors — hand to the OS as-is, guarded.
    openExternal(href);
    return;
  }

  // Strip the web locale prefix: /es/docs/x → /docs/x, /es/herramientas → /herramientas.
  const path = href.replace(/^\/es(\/|$)/, '/');
  const [route, hash = ''] = path.split('#');
  const [, section, slug] = route.split('/');

  if (section === 'docs' && slug) {
    router.push({
      pathname: '/docs/[id]',
      params: hash ? { id: slug, section: hash } : { id: slug },
    });
    return;
  }
  // The knowledge base's food tables link straight to the in-app food card.
  if (section === 'food' && slug) {
    router.push({ pathname: '/food/[id]', params: { id: slug } });
    return;
  }
  // An app route: a calculator it does not have opens nothing (the site has
  // no /calculators), and docs.test keeps one from shipping.
  if (section === 'calculators') {
    if (isCalcId(slug)) router.push({ pathname: '/calculators/[id]', params: { id: slug } });
    return;
  }
  // "Near you": a Maps search in the app's language, which is the doc's too (the
  // docs screen renders the current locale). An unknown place opens nothing —
  // docs.test keeps one from shipping — and never the site, which has no /nearby.
  if (section === 'nearby') {
    if (isNearbyPlace(slug)) openExternal(nearbyUrl(slug, t));
    return;
  }

  // Any other web path — open the real page on the site.
  openExternal(`${WEB_URL}${href}`);
};
