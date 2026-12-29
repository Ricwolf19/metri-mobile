import { FORMAT_RATIO, type ShareFormat } from './formats';

/**
 * What a share card can say, as plain data: a feature's model fills it
 * (`sessionShareModel` in `features/share/models.ts`, the calculator's, the
 * food diary's, the body weight's…) and `ShareCard` draws it, so the copy is
 * tested without a view. @see docs/share.md "Share cards".
 */

/** The session card's styles: the session, its records, or a sticker for a photo. */
export type ShareLook = 'summary' | 'records' | 'sticker';

/** A share card's formats (the progress card adds a post). The sticker keeps its own shape. */
export type SessionFormat = Extract<ShareFormat, 'story' | 'square'>;

export type ShareMetric = { label: string; value: string };

type CardHead = {
  /** Small lime uppercase line above the title ("Workout complete", "What I ate today"). */
  eyebrow: string;
  /** The split's name, the calculator's, the day's date. */
  title: string;
  /** "Week 3"; absent outside a program. */
  subtitle?: string;
  /** The last line: "metrifitness.com · open source", or the web page that does the same. */
  footer: string;
};

/**
 * The number the card leads with: the top exercise's top set (`lift`, with its
 * name and the reason it is the top one), or the session's volume.
 */
type ShareHero =
  | { kind: 'lift'; label: string; name: string; value: string; note: string }
  | { kind: 'volume'; label: string; value: string };

export type SummaryCardModel = CardHead & {
  look: 'summary';
  hero: ShareHero;
  /** The top exercise, set apart, when the hero is the volume. */
  highlight?: { label: string; title: string; detail: string; note: string };
  /** Four stats two by two; three to a row beside a volume hero, which is the fourth. */
  metrics: ShareMetric[];
};

export type RecordsCardModel = CardHead & {
  look: 'records';
  /** As many as the format holds: the exercise, the record set, why it is one. */
  records: { name: string; set: string; reason: string }[];
  /** "+2 more" when the session set more records than the format holds. */
  more?: string;
};

export type StickerCardModel = {
  look: 'sticker';
  title: string;
  subtitle?: string;
  metrics: ShareMetric[];
};

/**
 * The big number a panel card leads with (the calculator's result, the day's
 * calories, this week's average): its name, the number, its unit, and one line
 * under it in lime that says what it means.
 */
export type CardHero = { label: string; value: string; unit?: string; note?: string };

/** A bar's fill, 0–1, in a series colour (a macro, a meal, water: tokens resolved to hex). */
export type CardGauge = {
  label: string;
  value: string;
  /** "/ 160 g": what the value is read against; absent without a target. */
  target?: string;
  share: number;
  color: string;
};

/** A calculator's result (`features/calculators/share-model.ts`), as metrifitness.com's card says it. */
export type CalcCardModel = CardHead & {
  look: 'calc';
  hero: CardHero;
  /** What went in, as the calculator shows it, three to a row, under `inputsLabel`. */
  inputs: ShareMetric[];
  inputsLabel: string;
  /** The result's other rows, as many as the format holds. */
  rows: ShareMetric[];
};

/** A day of food (`features/nutrition/share/models.ts`). */
export type DayCardModel = CardHead & {
  look: 'day';
  hero: CardHero;
  /** The calories' share of the target, 0–1; absent without a target. */
  energy?: number;
  /** Protein, carbs and fat, then water: one gauge each. */
  gauges: CardGauge[];
  /** The meals eaten, in the day's order, each with its share of the day's calories. */
  meals: CardGauge[];
  mealsLabel: string;
};

/** A week of food: the calories per day against the goal, the macros' averages. */
export type FoodWeekCardModel = CardHead & {
  look: 'foodWeek';
  hero: CardHero;
  /** Monday first: each day's calories as a share of the tallest bar, null if unlogged. */
  days: { label: string; share: number | null }[];
  /** The goal's height on the same scale; absent without a target. */
  goal?: number;
  gauges: CardGauge[];
};

/**
 * A number over time (the body weight's weekly average, a lift's estimated
 * max): the hero is the latest, the line the series, the tiles its changes.
 */
export type TrendCardModel = CardHead & {
  look: 'trend';
  hero: CardHero;
  /** Oldest first, 0–1 between the series' own lowest and highest; null is a gap. */
  points: (number | null)[];
  /** Under the line: where it starts and where it ends. */
  axis: { from: string; to: string };
  metrics: ShareMetric[];
};

/** The week's sets per muscle against the weekly target. */
export type MusclesCardModel = CardHead & {
  look: 'muscles';
  hero: CardHero;
  /** Most sets first; `share` is the bar's fill and `color` its status' fill. */
  rows: CardGauge[];
  /** Where the target band sits along every bar, 0–1. */
  band: { start: number; end: number };
  more?: string;
};

export type ShareCardModel =
  | SummaryCardModel
  | RecordsCardModel
  | StickerCardModel
  | CalcCardModel
  | DayCardModel
  | FoodWeekCardModel
  | TrendCardModel
  | MusclesCardModel;

/** A session's card, in each of its three styles (`sessionShareModel`). */
export type SessionCardModel = SummaryCardModel | RecordsCardModel | StickerCardModel;

/** Every card in the metri frame (the mark, a head, a body, the footer): all but the sticker. */
export type FramedCardModel = Exclude<ShareCardModel, StickerCardModel>;

/** What a card is: the session's three styles and every other card. */
export type CardLook = ShareCardModel['look'];

/** The sticker's own shape (height ÷ width): a block laid over a photo, never a frame. */
export const STICKER_RATIO = 3 / 4;

/** A card's shape, height ÷ width. */
export const cardRatio = (look: CardLook, format: SessionFormat): number =>
  look === 'sticker' ? STICKER_RATIO : FORMAT_RATIO[format];

/** Rows of stats: up to three share a row, four go two by two (never four to a row). */
export const tileRows = (metrics: readonly ShareMetric[]): ShareMetric[][] => {
  const perRow = metrics.length > 3 ? 2 : Math.max(1, metrics.length);
  const rows: ShareMetric[][] = [];
  for (let i = 0; i < metrics.length; i += perRow) rows.push(metrics.slice(i, i + perRow));
  return rows;
};
