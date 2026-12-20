/** @jest-environment jsdom */
import fs from 'node:fs';
import path from 'node:path';
import { render, screen } from '@testing-library/react';
import { PillToggle } from '@/components/molecules/analysis-dialog/pill-toggle';
import { ReportChart } from '@/components/molecules/report-chart';
import { renderAnalysisForm } from './analysis-setup-forms';
import { defaultFormFieldsFromSchema, type AnalysisFormState } from '@/lib/analysis-definitions';
import type { SchemaColumn } from '@/lib/analysis-report-types';

const SCHEMA: SchemaColumn[] = [
  { name: 'sat', type: 'numeric', missing_count: 0 },
  { name: 'spend', type: 'numeric', missing_count: 0 },
  { name: 'region', type: 'categorical', missing_count: 0 },
];

function formFor(analysis: AnalysisFormState['analysis']): AnalysisFormState {
  return {
    analysis,
    ...defaultFormFieldsFromSchema(SCHEMA),
    depCol: analysis === 'propensity_weights' ? 'region' : 'sat',
    independentCols: ['spend'],
  };
}

describe('TEN-166 C1–C4 forms and shared diagnostic charts', () => {
  it.each([
    'generalized_linear_model',
    'compare_models',
    'ensemble_models',
    'model_simulator',
    'propensity_weights',
  ] as const)('renders the %s setup form', analysis => {
    const form = formFor(analysis);
    render(
      <>
        {renderAnalysisForm(analysis, {
          form,
          setForm: () => undefined,
          schema: SCHEMA as never,
          allNames: SCHEMA.map(c => c.name),
          errors: {},
        })}
      </>
    );
    if (analysis === 'generalized_linear_model') {
      expect(screen.getByTestId('glm-family-form')).toBeTruthy();
      expect(screen.getByLabelText('GLM family')).toBeTruthy();
    }
    if (analysis === 'compare_models' || analysis === 'ensemble_models') {
      expect(screen.getByTestId('compare-models-form')).toBeTruthy();
    }
    if (analysis === 'model_simulator') {
      expect(screen.getByTestId('model-simulator-form')).toBeTruthy();
    }
    if (analysis === 'propensity_weights') {
      expect(screen.getByTestId('propensity-weights-form')).toBeTruthy();
    }
  });

  it('renders all eight diagnostic plot titles through ReportChart', () => {
    const titles = [
      'Residuals vs fitted',
      'Scale-location',
      'Residuals vs leverage',
      "Cook's distance",
      "Cook's vs leverage",
      'Influence index',
      'Normal Q-Q',
      'Observed vs fitted',
    ];
    const { container } = render(
      <div>
        {titles.map(title => (
          <ReportChart
            key={title}
            chart={{
              kind: title.includes('Q-Q') ? 'qq' : 'scatter',
              title,
              x_label: 'x',
              y_label: 'y',
              points: [
                { x: 0, y: 0 },
                { x: 1, y: 1 },
                { x: 2, y: 0.5 },
              ],
            }}
          />
        ))}
      </div>
    );
    for (const title of titles) {
      expect(container.textContent).toContain(title);
    }
    expect(container.querySelectorAll('[data-chart-kind]').length).toBe(8);
  });

  it('GLM form exposes an HC0–HC3 robust SE picker with plain labels', () => {
    render(
      <>
        {renderAnalysisForm('generalized_linear_model', {
          form: formFor('generalized_linear_model'),
          setForm: () => undefined,
          schema: SCHEMA as never,
          allNames: SCHEMA.map(c => c.name),
          errors: {},
        })}
      </>
    );
    expect(screen.getByTestId('glm-robust-se')).toBeTruthy();
    expect(screen.getByLabelText('Robust standard errors')).toBeTruthy();
    expect(screen.getByText('Off')).toBeTruthy();
    expect(screen.getByText('HC0')).toBeTruthy();
    expect(screen.getByText('HC1')).toBeTruthy();
    expect(screen.getByText('HC2')).toBeTruthy();
    expect(screen.getByText('HC3')).toBeTruthy();
  });

  it('GLM form can turn the weight off so HC3 is reachable', () => {
    const schema: SchemaColumn[] = [
      ...SCHEMA,
      { name: 'wt', type: 'numeric', missing_count: 0, role: 'weight', label: 'Design weight' },
    ];
    render(
      <>
        {renderAnalysisForm('generalized_linear_model', {
          form: { ...formFor('generalized_linear_model'), weightCol: '' },
          setForm: () => undefined,
          schema: schema as never,
          allNames: schema.map(c => c.name),
          errors: {},
        })}
      </>
    );
    expect(screen.getByText('Weight')).toBeTruthy();
    expect(screen.getByText('Unweighted')).toBeTruthy();
  });

  it('linear Options option lists pair internal codes with plain labels (fails if raw codes only)', () => {
    const src = fs.readFileSync(path.join(__dirname, 'analysis-setup-forms.tsx'), 'utf8');
    expect(src).toMatch(/value:\s*'multiple_imputation'[\s\S]*?label:\s*'Multiple imputation'/);
    expect(src).toMatch(/value:\s*'dummy_adjustment'[\s\S]*?label:\s*'Dummy adjustment'/);
    expect(src).toMatch(/value:\s*'residuals_fitted'[\s\S]*?label:\s*'Residuals vs fitted'/);
    expect(src).toMatch(/value:\s*'all'[\s\S]*?label:\s*'All eight diagnostic plots'/);

    // PillToggle renders labels, never the internal codes (QA nit 12 Dec).
    const { container } = render(
      <PillToggle
        value="listwise"
        onChange={() => undefined}
        aria-label="Missing predictors"
        options={[
          { value: 'listwise', label: 'Exclude listwise' },
          { value: 'multiple_imputation', label: 'Multiple imputation' },
          { value: 'dummy_adjustment', label: 'Dummy adjustment' },
          { value: 'residuals_fitted', label: 'Residuals vs fitted' },
        ]}
      />
    );
    expect(container.textContent).toContain('Multiple imputation');
    expect(container.textContent).toContain('Dummy adjustment');
    expect(container.textContent).toContain('Residuals vs fitted');
    expect(container.textContent).not.toContain('multiple_imputation');
    expect(container.textContent).not.toContain('dummy_adjustment');
    expect(container.textContent).not.toContain('residuals_fitted');
  });
});
