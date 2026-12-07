import { decimalPlaceOptions, setupFormKind } from './analysis-setup-modal';
import { OUTPUT_STYLES, OUTPUT_STYLE_ORDER } from '@/lib/output-styles';

describe('setup form kind', () => {
  it('shows no form until the catalog settles, so Run cannot swap forms', () => {
    expect(setupFormKind('loading', false)).toBe('loading');
    expect(setupFormKind('loading', true)).toBe('loading');
    expect(setupFormKind('ready', true, true)).toBe('loading');
  });

  it('uses the spec form only when the catalog is ready and has the op', () => {
    expect(setupFormKind('ready', true)).toBe('spec');
    expect(setupFormKind('ready', false)).toBe('legacy');
    expect(setupFormKind('failed', true)).toBe('legacy');
  });
});

describe('Report output · Decimal places follows the style (TEN-251)', () => {
  it.each(OUTPUT_STYLE_ORDER)('lists %s default first, then 0–4 overrides', styleId => {
    const options = decimalPlaceOptions(styleId);
    const style = OUTPUT_STYLES[styleId];
    expect(options[0]).toEqual({
      value: '',
      label: `${style.label} default (${style.defaultDecimals})`,
    });
    expect(options.slice(1).map(option => option.value)).toEqual(['0', '1', '2', '3', '4']);
  });

  it('APA 7 and SPSS-style start on different defaults', () => {
    expect(decimalPlaceOptions('apa7')[0].label).toBe('APA 7 default (2)');
    expect(decimalPlaceOptions('spss')[0].label).toBe('SPSS-style table default (3)');
  });
});
