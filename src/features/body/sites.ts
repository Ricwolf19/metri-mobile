import type { Sex } from '@/db/schema';
import type { TranslationKey } from '@/i18n/en';
import { tokenHex } from '@/theme/tokens';

/** Where on the body a site sits: the check-in groups its fields by it. */
export type SiteRegion = 'upper' | 'middle' | 'legs';

/**
 * The tape-measurement catalogue. Sites are DATA: `body_measurements.site`
 * stores the id as plain text, so adding a site is one entry here — never a
 * migration, and never a rename (ids are a sync wire format).
 *
 * ONE check-in for everyone (owner's request, 2026-12-21: the core set plus
 * opt-in "pro" sites was two ways to measure): `checkin` marks the eight it
 * asks for — neck, shoulders, chest, the right arm relaxed, waist, hips, the
 * right thigh and the calf. Neck + waist (+ hips for women) give Navy body fat;
 * the rest are where a lifter's training shows. Limbs are measured on ONE side,
 * the right, every time: the side-to-side difference is not what a check-in
 * tracks, and switching sides reads as change that is not there.
 *
 * The others stay in the catalogue for good: what was measured with them
 * still names itself in history, the charts, the timeline and every export,
 * and a day that holds one shows it on the check-in (`checkinSites`).
 *
 * Catalogue order is head to toe, region by region; it is display order only.
 */
export const MEASUREMENT_SITES = [
  { id: 'neck', region: 'upper', checkin: true },
  { id: 'shoulders', region: 'upper', checkin: true },
  { id: 'chest', region: 'upper', checkin: true },
  { id: 'arm_right', region: 'upper', checkin: true },
  { id: 'arm_left', region: 'upper', checkin: false },
  { id: 'arm_flexed', region: 'upper', checkin: false },
  { id: 'forearm', region: 'upper', checkin: false },
  { id: 'waist', region: 'middle', checkin: true },
  { id: 'hips', region: 'middle', checkin: true },
  { id: 'leg_right', region: 'legs', checkin: true },
  { id: 'leg_left', region: 'legs', checkin: false },
  { id: 'calf', region: 'legs', checkin: true },
] as const satisfies readonly { id: string; region: SiteRegion; checkin: boolean }[];

export type SiteId = (typeof MEASUREMENT_SITES)[number]['id'];

export const REGIONS: readonly SiteRegion[] = ['upper', 'middle', 'legs'];

const BY_ID = new Map<string, (typeof MEASUREMENT_SITES)[number]>(
  MEASUREMENT_SITES.map((s) => [s.id, s]),
);

const siteRegion = (id: SiteId): SiteRegion => BY_ID.get(id)!.region;

/** A site the check-in no longer asks for: its readings are kept, never offered for a new day. */
export const isRetiredSite = (id: SiteId): boolean => !BY_ID.get(id)!.checkin;

/**
 * The fields a day's check-in shows: the eight it asks for, plus any other
 * catalogue site that day already holds a reading for — so an old day's left
 * arm or forearm can still be read, corrected or cleared, and deleting the day
 * removes it too. Catalogue order; ids outside the catalogue are left alone.
 */
export const checkinSites = (recorded: readonly string[]): SiteId[] =>
  MEASUREMENT_SITES.filter((s) => s.checkin || recorded.includes(s.id)).map((s) => s.id);

/** The sites grouped by region, regions in body order, empty regions dropped. */
export const sitesByRegion = (
  sites: readonly SiteId[],
): { region: SiteRegion; sites: SiteId[] }[] =>
  REGIONS.map((region) => ({
    region,
    sites: sites.filter((s) => siteRegion(s) === region),
  })).filter((group) => group.sites.length > 0);

export const siteLabelKey = (id: SiteId): TranslationKey => `site.${id}`;
/** Where exactly the tape goes — the landmark that keeps readings comparable. */
export const siteHintKey = (id: SiteId): TranslationKey => `siteHint.${id}`;
/** How to stand (relaxed or flexed, breathing) for the reading — the how-to sheet. */
export const sitePoseKey = (id: SiteId): TranslationKey => `sitePose.${id}`;
/** The usual mistake at that site — the how-to sheet. */
export const siteTipKey = (id: SiteId): TranslationKey => `siteTip.${id}`;
export const regionLabelKey = (region: SiteRegion): TranslationKey => `region.${region}`;

/**
 * Each region's colour, from the tokens (`--region-*`): a series, never a state, and never
 * alone — every swatch sits beside the site's or the region's name.
 */
export const REGION_TOKEN: Record<SiteRegion, string> = {
  upper: '--region-upper',
  middle: '--region-middle',
  legs: '--region-legs',
};

export const regionColor = (region: SiteRegion): string => tokenHex(REGION_TOKEN[region]);

/** A site's region colour (the marker on its diagram). */
export const siteColor = (id: SiteId): string => regionColor(siteRegion(id));

/**
 * The site that tells the truth about a phase: fat is gained and lost first
 * where each sex stores it, so that is where a bulk going wrong (or a cut
 * working) shows before the scale can say so.
 */
export const keySiteFor = (sex: Sex | null): SiteId => (sex === 'female' ? 'hips' : 'waist');
