import {
  buildBodyFromForm,
  defaultFormFieldsFromSchema,
  type AnalysisFormState,
} from './analysis-definitions';
import type { SchemaColumn } from './analysis-report-types';

const SCHEMA: SchemaColumn[] = [
  {
    name: 'aware_brewco',
    type: 'categorical',
    missing_count: 0,
    label: 'Have you heard of Brew & Co?',
  },
  { name: 'age_band', type: 'numeric', missing_count: 0, label: 'Age band' },
  { name: 'wt', type: 'numeric', missing_count: 0, role: 'weight', label: 'Design weight' },
];

function glmForm(overrides: Partial<AnalysisFormState> = {}): AnalysisFormState {
  return {
    analysis: 'generalized_linear_model',
    ...defaultFormFieldsFromSchema(SCHEMA),
    depCol: 'aware_brewco',
    independentCols: ['age_band'],
    glmFamily: 'binomial',
    regressionRobustSe: 'HC3',
    ...overrides,
  };
}

describe('TEN-166 C1 GLM weight', () => {
  it('sends weight none so Coffee HC3 is not left on Design weight', () => {
    const body = buildBodyFromForm(glmForm({ weightCol: '' }));
    expect(body.weight === 'none' || body.weight_column === 'none').toBe(true);
    expect(body.robust_se).toBe('HC3');
    expect(body.family).toBe('binomial');
  });
});
