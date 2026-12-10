import { describe, expect, it } from 'vitest';

import {
  formatDate,
  formatDateKey,
  formatDateKeyForms,
  formatDayMonth,
  formatMonth,
  formatMonthYear,
} from './date-format';

const D = new Date(2026, 8, 16); // 16 Sep 2026 (Wednesday)

describe('formatDate', () => {
  it.each([
    ['dmy', '16/09/2026'],
    ['mdy', '09/16/2026'],
    ['ymd', '2026-09-16'],
  ] as const)('%s is locale-independent', (format, expected) => {
    expect(formatDate(D, format, 'en')).toBe(expected);
    expect(formatDate(D, format, 'es')).toBe(expected);
  });

  it('localizes month names for the short and full presets', () => {
    expect(formatDate(D, 'dmmmy', 'en')).toMatch(/Sep.*2026/);
    expect(formatDate(D, 'dmmmy', 'es')).toMatch(/sep.*2026/i);
    expect(formatDate(D, 'full', 'en')).toMatch(/Wednesday.*September.*2026/);
    expect(formatDate(D, 'full', 'es')).toMatch(/miércoles.*septiembre.*2026/i);
  });

  it('formats a storage key without timezone drift', () => {
    expect(formatDateKey('2026-09-16', 'ymd', 'en')).toBe('2026-09-16');
    expect(formatDateKey('2026-01-01', 'dmy', 'en')).toBe('01/01/2026');
  });

  // A heading beside its stepper holds one line (2026-12-10): a long day steps down to shorter
  // forms, each still naming the day beyond doubt.
  it('writes a day as a heading longest first, each form with its year and month', () => {
    const en = formatDateKeyForms('2026-11-26', 'full', 'en');
    expect(en[0]).toBe('Thursday, November 26, 2026');
    expect(en).toHaveLength(3);
    expect(en[1]).toMatch(/^Thu, Nov 26, 2026$/);
    expect(en[2]).toMatch(/^Nov 26, 2026$/);
    const es = formatDateKeyForms('2026-11-26', 'full', 'es');
    expect(es[0]).toMatch(/^jueves, 26 de noviembre de 2026$/);
    for (const forms of [en, es]) {
      for (let i = 1; i < forms.length; i += 1) {
        expect(forms[i].length).toBeLessThan(forms[i - 1].length);
        expect(forms[i]).toMatch(/2026/);
        expect(forms[i]).toMatch(/nov/i);
      }
    }
  });

  it('keeps a short preset as its one form', () => {
    expect(formatDateKeyForms('2026-11-26', 'dmy', 'es')).toEqual(['26/11/2026']);
    expect(formatDateKeyForms('2026-11-26', 'dmmmy', 'en')).toHaveLength(1);
    expect(formatDateKeyForms('2026-11-26', 'system', 'en')).toEqual(['11/26/2026']);
  });

  it('keeps the day/month order in the compact form', () => {
    expect(formatDayMonth(D, 'dmy', 'en')).toBe('16/09');
    expect(formatDayMonth(D, 'mdy', 'en')).toBe('09/16');
    expect(formatDayMonth(D, 'dmmmy', 'en')).toMatch(/Sep/);
  });

  // Bar charts labelled months "06", "07": a number reads as a day in half the presets.
  it('names a month in the app language', () => {
    expect(formatMonth(D, 'en')).toMatch(/^Sep/);
    expect(formatMonth(D, 'es', 'long')).toMatch(/^sept/i);
  });
});

describe('formatMonthYear', () => {
  it('words a month with its year the way each language does', () => {
    const nov = new Date(2026, 10, 17);
    expect(formatMonthYear(nov, 'en')).toBe('November 2026');
    expect(formatMonthYear(nov, 'es')).toBe('noviembre de 2026');
  });
});
