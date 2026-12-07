/**
 * Setup decimals follow the chosen academic style until the person overrides
 * them (TEN-251). Null means "style default"; an explicit number still wins.
 */

import {
  analyzeRunBody,
  resolvedDecimalPlaces,
  type OutputPreferences,
} from '@/lib/output-preferences';
import { OUTPUT_STYLES, type OutputStyleId } from '@/lib/output-styles';

const BASE: Omit<OutputPreferences, 'decimalPlaces'> = {
  apaFormat: true,
  includeCharts: true,
};

describe('decimals follow the style until overridden', () => {
  it.each([
    ['apa7', 2],
    ['harvard', 2],
    ['mla', 2],
    ['chicago', 2],
    ['spss', 3],
  ] as const)(
    'a %s run with no decimal override posts no decimalPlaces (style default %i)',
    (style, expected) => {
      const prefs: OutputPreferences = { ...BASE, decimalPlaces: null };
      const body = analyzeRunBody({ column_a: 'a', column_b: 'b' }, prefs);
      expect(body).not.toHaveProperty('decimalPlaces');
      expect(body).not.toHaveProperty('decimal_places');
      expect(resolvedDecimalPlaces(prefs, style)).toBe(expected);
      expect(resolvedDecimalPlaces(prefs, style)).toBe(OUTPUT_STYLES[style].defaultDecimals);
    }
  );

  it.each([
    [0, 'apa7'],
    [1, 'harvard'],
    [4, 'spss'],
  ] as const)('an explicit %i still posts for a %s run', (places, style) => {
    const prefs: OutputPreferences = { ...BASE, decimalPlaces: places };
    const body = analyzeRunBody({}, prefs);
    expect(body.decimalPlaces).toBe(places);
    expect(resolvedDecimalPlaces(prefs, style as OutputStyleId)).toBe(places);
  });

  it('resolves a missing style to APA 7 decimals when following the style', () => {
    expect(resolvedDecimalPlaces({ ...BASE, decimalPlaces: null }, null)).toBe(2);
  });
});
