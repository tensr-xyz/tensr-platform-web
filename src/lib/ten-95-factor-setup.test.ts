import { defaultsLine, specRunBlockers, type AnalysisSpec } from '@/lib/analysis-spec-setup';
import { factorModelSpec } from '@/lib/factor-model-spec';

const efa: AnalysisSpec = {
  key: 'efa',
  family: 'other',
  rReference: 'psych::fa',
  outputs: [],
  params: [
    { name: 'columns', type: 'columns', role: 'required', default: null, label: 'Variables' },
    { name: 'weight_column', type: 'column', role: 'required', default: null, label: 'Weight' },
  ],
};

describe('TEN-95 factor setup', () => {
  it('builds a one-factor structure from the chosen indicators', () => {
    expect(factorModelSpec(['sat_brewco', 'trust_brewco', 'value_for_money'])).toBe(
      'F1 =~ sat_brewco + trust_brewco + value_for_money'
    );
  });

  it('tells EFA to use ordered ratings and the active weight', () => {
    const line = defaultsLine(efa, { columns: [], weight_column: 'design_weight' });
    expect(line.toLowerCase()).toContain('ordered');
    expect(line.toLowerCase()).toContain('weight');
  });

  it('lets CFA run when the specification is left blank', () => {
    const cfa: AnalysisSpec = {
      key: 'confirmatory_factor_analysis',
      family: 'other',
      rReference: 'lavaan::cfa',
      outputs: [],
      params: [
        {
          name: 'indicators',
          type: 'columns',
          role: 'required',
          default: null,
          label: 'Indicators',
        },
        {
          name: 'model_spec',
          type: 'string',
          role: 'required',
          default: null,
          label: 'Model specification',
          allowEmpty: true,
        },
      ],
    };
    expect(
      specRunBlockers(cfa, { indicators: ['sat_brewco', 'trust_brewco'], model_spec: '' })
    ).toEqual([]);
  });
});
