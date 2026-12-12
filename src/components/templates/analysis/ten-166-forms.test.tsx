/** @jest-environment jsdom */
import { render, screen } from '@testing-library/react';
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
});
