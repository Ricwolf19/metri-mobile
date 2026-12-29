/**
 * Display-only number formatting by the lifter's style (docs/ui.md "Numbers, dates, units"): thousands
 * grouped from 1,000 and the decimal separator of the style. Rounding stays with each caller (a
 * weight to its plate step, a body weight to its decimal): this only writes the number it is given.
 * Exported files and stored strings keep machine numbers, and a text field holds the decimal
 * separator alone (`fieldText`).
 */
export type NumberFormat = 'system' | 'comma-point' | 'point-comma' | 'space-comma';

/** A style as written: the group separator, then the decimal one ("1,234.5", "1.234,5", "1 234,5"). */
export type NumberStyle = Exclude<NumberFormat, 'system'>;

export const NUMBER_FORMATS: readonly NumberFormat[] = [
  'system',
  'comma-point',
  'point-comma',
  'space-comma',
];

type LocaleTag = 'en' | 'es';

/**
 * What 'system' writes in each app language. Spanish reads the Mexican way, like the dates
 * (es-MX): there 23,000 is twenty-three thousand and 23.000 reads as 23.
 */
const SYSTEM_STYLE: Record<LocaleTag, NumberStyle> = { en: 'comma-point', es: 'comma-point' };

export const resolveNumberStyle = (format: NumberFormat, locale: LocaleTag): NumberStyle =>
  format === 'system' ? SYSTEM_STYLE[locale] : format;

/** A stored format this build knows, else 'system': an MMKV value outlives app updates. */
export const parseNumberFormat = (raw: string | null | undefined): NumberFormat =>
  NUMBER_FORMATS.find((f) => f === raw) ?? 'system';

const SEPARATORS: Record<NumberStyle, { group: string; decimal: string }> = {
  'comma-point': { group: ',', decimal: '.' },
  'point-comma': { group: '.', decimal: ',' },
  // A no-break space: a number never wraps between its groups.
  'space-comma': { group: '\u00a0', decimal: ',' },
};

export type NumberOptions = {
  /** At most this many decimals, trailing zeros dropped. Default: the number's own. */
  maxDecimals?: number;
  /** Exactly this many decimals ("18.0"), for a value read at a fixed precision. */
  decimals?: number;
  /** A change: "+" before a positive number. A zero carries no sign either way. */
  sign?: boolean;
};

/** The typographic minus, as every signed change in the app already writes it. */
const MINUS = '−';

/** Six decimals: past any number the app means to show, short of float noise (0.1 + 0.2). */
const NOISE_DECIMALS = 6;

const groupThousands = (digits: string, separator: string): string =>
  digits.replace(/\B(?=(\d{3})+(?!\d))/g, separator);

/** A number as the lifter's style writes it: "1,234.5", "1.234,5", "1 234,5", "+1,200", "−0.5". */
export const numberText = (n: number, style: NumberStyle, options: NumberOptions = {}): string => {
  if (!Number.isFinite(n)) return String(n);
  const { group, decimal } = SEPARATORS[style];
  const abs = Math.abs(n);
  const plain =
    options.decimals != null
      ? abs.toFixed(options.decimals)
      : String(Number(abs.toFixed(options.maxDecimals ?? NOISE_DECIMALS)));
  const [whole, fraction] = plain.split('.');
  const body = groupThousands(whole, group) + (fraction ? decimal + fraction : '');
  // The sign of what is SHOWN: a value that rounds to zero is "0", never "−0" or "+0".
  if (Number(plain) === 0) return body;
  if (n < 0) return MINUS + body;
  return options.sign ? `+${body}` : body;
};

/**
 * Between whole numbers written as a list (an import's unreadable rows, "4, 9–12, 17"): a comma
 * only where the decimal is a point. Where the decimal is a comma, "4, 9" reads as four point
 * nine, so the list takes a semicolon ("4; 9–12; 17"), as those styles' spreadsheets do. Numbers
 * that add up are summed instead ("2×(20 + 2.5)", `describeLoad`).
 */
export const listSeparator = (style: NumberStyle): string =>
  SEPARATORS[style].decimal === ',' ? '; ' : ', ';

/**
 * Where width is tight — a Metrics tile, a chart's axis — four digits become "23.4k", with the
 * style's decimal ("23,4k"); anything smaller reads in full.
 */
export const compactNumberText = (n: number, style: NumberStyle): string =>
  Math.abs(n) >= 1000 ? `${numberText(n / 1000, style, { decimals: 1 })}k` : numberText(n, style);

/**
 * A text field's number with the style's decimal separator ("62,5"), whatever it was typed or
 * seeded with. A field never holds a group separator: `parseDecimal` reads either decimal back,
 * and a group would read as one.
 */
export const fieldText = (text: string, style: NumberStyle): string =>
  text.replace(/[.,]/g, SEPARATORS[style].decimal);
