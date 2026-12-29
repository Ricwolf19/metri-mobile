import type { TFunction } from '@/i18n';
import type { TranslationKey } from '@/i18n/en';

/**
 * Places metri can point someone to in person — a port of metrifitness.com's
 * `lib/nearby.ts`, plus `sporting-goods` for the home kit. A link is the keyless
 * Google Maps "Maps URLs" search: no API key, no location permission and no
 * request from the app. Google (or the Maps app, when installed) finds the
 * person on its own, so metri never sees or stores where they are, and the
 * results are Google's listings, not recommendations of ours. `legal/content.ts` says so
 * ("Find near you"): keep both true. Pure: the screens
 * draw it through `NearbyLinks`, and doc bodies link `/nearby/<place>`, which
 * `openContentLink` resolves here.
 */
export const NEARBY_PLACES = ['gym', 'sporting-goods', 'supplements', 'nutritionist'] as const;

export type NearbyPlace = (typeof NEARBY_PLACES)[number];

const PLACES: readonly string[] = NEARBY_PLACES;

export const isNearbyPlace = (value: unknown): value is NearbyPlace =>
  typeof value === 'string' && PLACES.includes(value);

/** A Google Maps search for `query`, which opens the Maps app on a phone that has it. */
export const mapsSearchUrl = (query: string): string =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;

/**
 * Each place's chip and search text. The query is worded for each language
 * ("cerca de mí", not a translation of "near me") and mirrors the web's, so
 * both surfaces search the same thing. A typed record: `t()` takes a
 * `TranslationKey`, which a template-string key would not be.
 */
export const NEARBY_COPY: Record<NearbyPlace, { label: TranslationKey; query: TranslationKey }> = {
  gym: { label: 'nearby.gym', query: 'nearby.gymQuery' },
  'sporting-goods': { label: 'nearby.sportingGoods', query: 'nearby.sportingGoodsQuery' },
  supplements: { label: 'nearby.supplements', query: 'nearby.supplementsQuery' },
  nutritionist: { label: 'nearby.nutritionist', query: 'nearby.nutritionistQuery' },
};

/** The Maps search for a place, in the app's language. */
export const nearbyUrl = (place: NearbyPlace, t: TFunction): string =>
  mapsSearchUrl(t(NEARBY_COPY[place].query));
