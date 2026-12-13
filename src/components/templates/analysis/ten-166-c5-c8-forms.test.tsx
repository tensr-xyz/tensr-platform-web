/** @jest-environment jsdom */
import fs from 'node:fs';
import path from 'node:path';
import { ACTIVE_PALETTE_TABS, getAllAnalysisItems } from '@/configs/analysis-config/utils';
import {
  buildBodyFromForm,
  defaultFormFieldsFromSchema,
  type AnalysisFormState,
} from '@/lib/analysis-definitions';
import type { SchemaColumn } from '@/lib/analysis-report-types';

const SCHEMA: SchemaColumn[] = [
  { name: 'sat', type: 'numeric', missing_count: 0 },
  { name: 'spend', type: 'numeric', missing_count: 0 },
  { name: 'trust', type: 'numeric', missing_count: 0 },
];

function formFor(overrides: Partial<AnalysisFormState> = {}): AnalysisFormState {
  return {
    analysis: 'linear_regression',
    ...defaultFormFieldsFromSchema(SCHEMA),
    depCol: 'sat',
    independentCols: ['spend', 'trust'],
    ...overrides,
  };
}

describe('TEN-166 C5–C8 forms and menu reach', () => {
  it.each([
    ['multiple_imputation', false],
    ['dummy_adjustment', false],
    ['listwise', true],
  ] as const)('body sends missing_values=%s remove_outliers=%s', (missing, outliers) => {
    const body = buildBodyFromForm(
      formFor({
        regressionMissingValues: missing,
        removeOutliers: outliers,
      })
    );
    expect(body.missing_values).toBe(missing);
    if (outliers) {
      expect(body.remove_outliers).toBe(true);
    } else {
      expect(body).not.toHaveProperty('remove_outliers');
    }
  });

  it('setup form source exposes imputation, dummy adjustment and outlier removal', () => {
    const src = fs.readFileSync(path.join(__dirname, 'analysis-setup-forms.tsx'), 'utf8');
    expect(src).toContain('multiple_imputation');
    expect(src).toContain('dummy_adjustment');
    expect(src).toContain('regression-missing-values');
    expect(src).toContain('Automatic outlier removal');
  });

  it('Driver Analysis dialog source lists Shapley among methods', () => {
    const src = fs.readFileSync(path.join(__dirname, 'agency-dialogs.tsx'), 'utf8');
    expect(src).toContain("value: 'shapley'");
    expect(src).toContain("value: 'pls'");
    expect(src).toContain("value: 'ridge'");
    expect(src).toContain("value: 'random_forest'");
  });

  it('Machine Learning palette tab exposes RF, GB, SVM and deep learning', () => {
    expect(ACTIVE_PALETTE_TABS).toContain('ml_ai');
    const names = getAllAnalysisItems().map(item => item.name);
    expect(names).toContain('Random Forest Regression');
    expect(names).toContain('Gradient Boosting (Classification)');
    expect(names).toContain('Support Vector Machines (Classification)');
    expect(names).toContain('Neural Network MLP (Classification)');
    expect(names).toContain('Driver Analysis');
    expect(names).toContain('Shapley Drivers');
    expect(names).toContain('Kaplan–Meier');
  });

  it('model warnings panel is labelled in the report view', () => {
    const src = fs.readFileSync(
      path.join(__dirname, '../../organisms/analysis-report-view/index.tsx'),
      'utf8'
    );
    expect(src).toContain('model-warnings-panel');
    expect(src).toContain('Model warnings');
  });
});
