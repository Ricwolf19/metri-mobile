import { useCallback } from 'react';

import { useI18n } from '@/i18n';

import { compactNumberText, fieldText, numberText, type NumberOptions } from './number-format';

/**
 * The lifter's number format (Settings, beside the date preset) and the writers every screen
 * prints numbers through (docs/ui.md "Numbers, dates, units"). The i18n provider holds it, so `t`
 * writes a number var the same way and a change re-renders both.
 */
export const useNumberFormat = () => {
  const { numberFormat, setNumberFormat, numberStyle: style } = useI18n();

  /** "1,234.5" — grouped from 1,000, the style's decimal, the caller's rounding. */
  const num = useCallback(
    (n: number, options?: NumberOptions) => numberText(n, style, options),
    [style],
  );
  /** "+1,200", "−2.5", "0": a change. */
  const signed = useCallback(
    (n: number, options?: Omit<NumberOptions, 'sign'>) =>
      numberText(n, style, { ...options, sign: true }),
    [style],
  );
  /** "23.4k" — only where width is tight (a Metrics tile, a chart's axis). */
  const compact = useCallback((n: number) => compactNumberText(n, style), [style]);
  /** A field's text (a draft, a seed) with the style's decimal separator, never grouped. */
  const field = useCallback((text: string) => fieldText(text, style), [style]);

  return { format: numberFormat, setFormat: setNumberFormat, style, num, signed, compact, field };
};
