import {
  decimalPlaceOptions,
  loadResultDecimals,
  saveResultDecimals,
} from '@/lib/output-preferences';
import { OUTPUT_STYLE_ORDER } from '@/lib/output-styles';

describe('per-result decimals (TEN-251:C5)', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it.each(['run-a', 'run-b', 'run-c'])('remembers an override for %s across reopen', runId => {
    expect(loadResultDecimals(runId)).toBeUndefined();
    saveResultDecimals(runId, 1);
    expect(loadResultDecimals(runId)).toBe(1);
    saveResultDecimals(runId, null);
    expect(loadResultDecimals(runId)).toBeNull();
  });

  it('keeps separate overrides for different results', () => {
    saveResultDecimals('east', 0);
    saveResultDecimals('west', 3);
    expect(loadResultDecimals('east')).toBe(0);
    expect(loadResultDecimals('west')).toBe(3);
    expect(loadResultDecimals('unknown')).toBeUndefined();
  });

  it.each(OUTPUT_STYLE_ORDER)('%s decimal options start with the style default', styleId => {
    const options = decimalPlaceOptions(styleId);
    expect(options[0].value).toBe('');
    expect(options[0].label).toMatch(/default \(\d\)/);
    expect(options.map(option => option.value)).toEqual(['', '0', '1', '2', '3', '4']);
  });
});
