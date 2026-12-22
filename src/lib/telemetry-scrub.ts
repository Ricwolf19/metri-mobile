/**
 * What a Sentry event may carry about a request: never its query string. The SDK records every
 * `fetch` as an `http` breadcrumb and an `http.client` span with the full URL, and a search's
 * URL holds the lifter's words (`/api/foods/search?q=…`, Open Food Facts' `search_terms=…`) —
 * which the legal copy promises are never logged (`features/legal/content.ts`). Pure, so it is
 * tested without the SDK; `telemetry.ts` hands these to `beforeBreadcrumb` / `beforeSendSpan`.
 */

/** A URL without its query string or fragment; anything that isn't a string is left alone. */
export const stripQuery = (value: unknown): unknown => {
  if (typeof value !== 'string') return value;
  const cut = value.search(/[?#]/);
  return cut === -1 ? value : value.slice(0, cut);
};

/** Data keys that hold a URL (`url`, a navigation's `from` / `to`) or the query on its own. */
const URL_KEYS = ['url', 'from', 'to'] as const;
const QUERY_KEYS = ['http.query', 'http.fragment'] as const;

const scrubData = <T extends Record<string, unknown>>(data: T | undefined): T | undefined => {
  if (!data) return data;
  const next: Record<string, unknown> = { ...data };
  for (const key of URL_KEYS) if (key in next) next[key] = stripQuery(next[key]);
  for (const key of QUERY_KEYS) delete next[key];
  return next as T;
};

type Crumb = { data?: Record<string, unknown>; message?: string };

/** A breadcrumb with every URL in it cut at its query. */
export const scrubBreadcrumb = <T extends Crumb>(crumb: T): T => ({
  ...crumb,
  data: scrubData(crumb.data),
});

type SpanLike = { description?: string; data?: Record<string, unknown> };

/** A span whose description ("GET https://…?q=…") and data carry no query string. */
export const scrubSpan = <T extends SpanLike>(span: T): T => ({
  ...span,
  description:
    typeof span.description === 'string'
      ? span.description.replace(/(\S+?)[?#]\S*/g, '$1')
      : span.description,
  data: scrubData(span.data),
});
