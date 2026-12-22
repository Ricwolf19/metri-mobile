import { describe, expect, it } from 'vitest';

import { scrubBreadcrumb, scrubSpan, stripQuery } from './telemetry-scrub';

describe('stripQuery', () => {
  it('cuts a URL at its query or fragment', () => {
    expect(stripQuery('https://metrifitness.com/api/foods/search?q=greek+yogurt&page=0')).toBe(
      'https://metrifitness.com/api/foods/search',
    );
    expect(stripQuery('https://world.openfoodfacts.org/cgi/search.pl#x')).toBe(
      'https://world.openfoodfacts.org/cgi/search.pl',
    );
    expect(stripQuery('https://metrifitness.com/api/foods/171287')).toBe(
      'https://metrifitness.com/api/foods/171287',
    );
  });

  it('leaves anything that is not a string alone', () => {
    expect(stripQuery(404)).toBe(404);
    expect(stripQuery(undefined)).toBeUndefined();
  });
});

describe('scrubBreadcrumb', () => {
  it('never lets the search words through a fetch breadcrumb', () => {
    const crumb = scrubBreadcrumb({
      category: 'fetch',
      data: {
        method: 'GET',
        url: 'https://metrifitness.com/api/foods/search?q=pan+integral',
        status_code: 500,
        'http.query': '?q=pan+integral',
      },
    });
    expect(JSON.stringify(crumb)).not.toContain('pan');
    expect(crumb.data).toEqual({
      method: 'GET',
      url: 'https://metrifitness.com/api/foods/search',
      status_code: 500,
    });
  });

  it('cuts a navigation crumb’s from and to', () => {
    const crumb = scrubBreadcrumb({
      category: 'navigation',
      data: { from: '/food/add?q=avena', to: '/food/123?from=search' },
    });
    expect(crumb.data).toEqual({ from: '/food/add', to: '/food/123' });
  });

  it('keeps a crumb without data as it is', () => {
    expect(scrubBreadcrumb({ message: 'tap' })).toEqual({ message: 'tap', data: undefined });
  });
});

describe('scrubSpan', () => {
  it('strips the query from an http.client span’s description and data', () => {
    const span = scrubSpan({
      description: 'GET https://world.openfoodfacts.org/cgi/search.pl?search_terms=leche&json=1',
      data: { url: 'https://world.openfoodfacts.org/cgi/search.pl?search_terms=leche' },
    });
    expect(JSON.stringify(span)).not.toContain('leche');
    expect(span.description).toBe('GET https://world.openfoodfacts.org/cgi/search.pl');
  });
});
