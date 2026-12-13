import {
  buildBodyFromForm,
  defaultFormFieldsFromSchema,
  savedVariablesPayload,
  type AnalysisFormState,
  type SaveModelVariableKey,
} from './analysis-definitions';
import type { SchemaColumn } from './analysis-report-types';

function col(name: string, type: string): SchemaColumn {
  return { name, type, missing_count: 0 };
}

function regressionForm(
  analysis: 'linear_regression' | 'logistic_regression',
  schema: SchemaColumn[],
  overrides: Partial<AnalysisFormState>
): AnalysisFormState {
  return { analysis, ...defaultFormFieldsFromSchema(schema), ...overrides };
}

const NUMERIC = [col('score', 'numeric'), col('age', 'numeric'), col('tenure', 'numeric')];
const BINARY = [col('refers', 'categorical'), col('age', 'numeric'), col('region', 'categorical')];

describe('regression extras in the setup form', () => {
  it.each([
    ['linear_regression', NUMERIC, 'score', ['age']],
    ['linear_regression', NUMERIC, 'tenure', ['age', 'score']],
    ['logistic_regression', BINARY, 'refers', ['age', 'region']],
  ] as const)('sends nothing extra by default (%s, %s)', (analysis, schema, dep, inds) => {
    const body = buildBodyFromForm(
      regressionForm(analysis, [...schema], { depCol: dep, independentCols: [...inds] })
    );
    expect(body).not.toHaveProperty('robust_se');
    expect(body).not.toHaveProperty('save_variables');
  });

  it.each([
    ['linear_regression', NUMERIC, 'score', ['age', 'tenure']],
    ['logistic_regression', BINARY, 'refers', ['age']],
  ] as const)('sends robust standard errors when asked (%s)', (analysis, schema, dep, inds) => {
    const body = buildBodyFromForm(
      regressionForm(analysis, [...schema], {
        depCol: dep,
        independentCols: [...inds],
        regressionRobustSe: 'HC3',
      })
    );
    expect(body.robust_se).toBe('HC3');
  });

  it.each(['HC0', 'HC1', 'HC2', 'HC3'] as const)(
    'sends the chosen HC type %s for linear regression',
    hc => {
      const body = buildBodyFromForm(
        regressionForm('linear_regression', NUMERIC, {
          depCol: 'score',
          independentCols: ['age'],
          regressionRobustSe: hc,
        })
      );
      expect(body.robust_se).toBe(hc);
    }
  );

  it('never sends robust errors together with clustered errors', () => {
    const body = buildBodyFromForm(
      regressionForm('linear_regression', NUMERIC, {
        depCol: 'score',
        independentCols: ['age'],
        regressionRobustSe: 'HC3',
        clusterByCol: 'tenure',
      })
    );
    expect(body.cluster_by).toBe('tenure');
    expect(body).not.toHaveProperty('robust_se');
  });

  it('sends the all-diagnostics plot choice for a linear model', () => {
    const body = buildBodyFromForm(
      regressionForm('linear_regression', NUMERIC, {
        depCol: 'score',
        independentCols: ['age'],
        regressionResidualPlots: 'all',
      })
    );
    expect(body.residual_plots).toBe('all');
  });

  it('keeps only the variables each model can save, in a stable order', () => {
    const chosen: SaveModelVariableKey[] = ['residuals', 'probability', 'fitted', 'predicted'];
    expect(
      buildBodyFromForm(
        regressionForm('linear_regression', NUMERIC, {
          depCol: 'score',
          independentCols: ['age'],
          saveModelVariables: chosen,
        })
      ).save_variables
    ).toEqual(['fitted', 'predicted', 'residuals']);
    expect(
      buildBodyFromForm(
        regressionForm('logistic_regression', BINARY, {
          depCol: 'refers',
          independentCols: ['age'],
          saveModelVariables: chosen,
        })
      ).save_variables
    ).toEqual(['probability', 'residuals']);
  });

  it('savedVariablesPayload sends nothing when nothing allowed was chosen', () => {
    expect(savedVariablesPayload([], ['fitted', 'residuals'])).toEqual({});
    expect(savedVariablesPayload(['probability'], ['fitted', 'residuals'])).toEqual({});
    expect(savedVariablesPayload(['predicted_class'], ['predicted_class'])).toEqual({
      save_variables: ['predicted_class'],
    });
  });
});
