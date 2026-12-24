/** @jest-environment jsdom */
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';

import { SpecDrivenSetup, specEnumLabel } from './spec-driven-setup';
import {
  namesForParam,
  specRunBlockers,
  valuesFromSpec,
  type AnalysisSpec,
} from '@/lib/analysis-spec-setup';
import type { SchemaColumn } from '@/lib/analysis-report-types';
import { adoptMenuSavedVariables } from '@/lib/adopt-menu-segment-version';
import { adoptDerivedDataset } from '@/lib/adopt-derived-dataset';
import { flowJson } from '@/lib/flow-api';
import { useAnalysisSetupStore } from '@/stores/analysis-setup-store';

jest.mock('@/lib/adopt-derived-dataset', () => {
  const actual = jest.requireActual('@/lib/adopt-derived-dataset');
  return {
    ...actual,
    adoptDerivedDataset: jest.fn(() => true),
  };
});

jest.mock('@/lib/dataset-version-undo', () => ({
  announceProjectVersionRestored: jest.fn(),
  showDatasetVersionUndoToast: jest.fn(),
}));

jest.mock('@/lib/flow-api', () => ({
  flowJson: jest.fn(() => Promise.resolve({})),
}));

const SCHEMA: SchemaColumn[] = [
  {
    name: 'region',
    type: 'numeric',
    missing_count: 0,
    measure: 'nominal',
    label: 'Region',
  },
  {
    name: 'spend_month',
    type: 'numeric',
    missing_count: 0,
    measure: 'scale',
    label: 'Spend last month',
  },
  {
    name: 'age_band',
    type: 'numeric',
    missing_count: 0,
    measure: 'ordinal',
    label: 'Age band',
  },
  {
    name: 'sat_brewco',
    type: 'numeric',
    missing_count: 0,
    measure: 'ordinal',
    label: 'How satisfied with Brew & Co',
  },
];

const GLM_SPEC: AnalysisSpec = {
  key: 'generalized_linear_model',
  family: 'regression',
  rReference: 'stats::glm',
  outputs: ['coefficients'],
  params: [
    {
      name: 'dependent',
      type: 'column',
      role: 'required',
      default: null,
      label: 'Dependent variable',
      columnTypes: ['any'],
    },
    {
      name: 'independents',
      type: 'columns',
      role: 'required',
      default: null,
      label: 'Independent variables',
      columnTypes: ['numeric'],
    },
    {
      name: 'family',
      type: 'enum',
      role: 'default',
      default: 'gaussian',
      label: 'Family',
      enum: ['gaussian', 'binomial', 'poisson', 'quasipoisson', 'gamma', 'multinomial'],
    },
    {
      name: 'robust_se',
      type: 'enum',
      role: 'advanced',
      default: 'none',
      label: 'Robust standard errors',
      enum: ['none', 'HC0', 'HC1', 'HC2', 'HC3'],
    },
    {
      name: 'save_variables',
      type: 'columns',
      role: 'advanced',
      default: null,
      label: 'Save as variables',
      columnTypes: ['any'],
    },
  ],
};

const COMPARE_SPEC: AnalysisSpec = {
  key: 'compare_models',
  family: 'machine learning',
  rReference: 'stats::lm',
  outputs: ['r_squared'],
  params: [
    {
      name: 'dependent',
      type: 'column',
      role: 'required',
      default: null,
      label: 'Dependent variable',
      columnTypes: ['numeric'],
    },
    {
      name: 'independents',
      type: 'columns',
      role: 'required',
      default: null,
      label: 'Independent variables',
      columnTypes: ['numeric'],
    },
    {
      name: 'models',
      type: 'columns',
      role: 'advanced',
      default: null,
      label: 'Models',
      columnTypes: ['any'],
    },
  ],
};

const KM_SPEC: AnalysisSpec = {
  key: 'kaplan_meier',
  family: 'survival',
  rReference: 'survival::survfit',
  outputs: ['survival'],
  params: [
    {
      name: 'duration_column',
      type: 'column',
      role: 'required',
      default: null,
      label: 'Duration',
      columnTypes: ['numeric'],
    },
    {
      name: 'event_column',
      type: 'column',
      role: 'required',
      default: null,
      label: 'Event',
      columnTypes: ['categorical'],
    },
    {
      name: 'group_column',
      type: 'column',
      role: 'required',
      default: null,
      label: 'Group',
      columnTypes: ['categorical'],
    },
    {
      name: 'subject_column',
      type: 'column',
      role: 'advanced',
      default: null,
      label: 'Subject',
      columnTypes: ['any'],
    },
  ],
};

describe('TEN-166 remaining live-dialog criteria', () => {
  it('offers Region for a GLM dependent when the spec allows any column', () => {
    const offered = namesForParam(SCHEMA, GLM_SPEC.params[0], null, 'generalized_linear_model');
    expect(offered).toContain('region');
  });

  it('labels GLM family and robust SE options in plain words', () => {
    expect(specEnumLabel('family', 'gaussian')).toBe('Gaussian');
    expect(specEnumLabel('family', 'quasipoisson')).toBe('Quasi-Poisson');
    expect(specEnumLabel('family', 'multinomial')).toBe('Multinomial logit');
    expect(specEnumLabel('robust_se', 'HC1')).toBe('HC1');
    const values = valuesFromSpec(GLM_SPEC, null, null, SCHEMA);
    render(
      <SpecDrivenSetup spec={GLM_SPEC} values={values} onChange={() => undefined} schema={SCHEMA} />
    );
    fireEvent.click(screen.getByRole('button', { name: /advanced options/i }));
    fireEvent.click(screen.getByRole('combobox', { name: 'Family' }));
    expect(screen.getByRole('option', { name: 'Gaussian' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Quasi-Poisson' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'quasipoisson' })).not.toBeInTheDocument();
  });

  it('offers labelled save-as-variable choices instead of raw ids', () => {
    const values = valuesFromSpec(GLM_SPEC, null, null, SCHEMA);
    render(
      <SpecDrivenSetup spec={GLM_SPEC} values={values} onChange={() => undefined} schema={SCHEMA} />
    );
    fireEvent.click(screen.getByRole('button', { name: /advanced options/i }));
    expect(screen.getByLabelText('Fitted values')).toBeInTheDocument();
    expect(screen.getByLabelText('Predicted values')).toBeInTheDocument();
    expect(screen.getByLabelText('Class probabilities')).toBeInTheDocument();
    expect(screen.queryByPlaceholderText('None')).not.toBeInTheDocument();
  });

  it('offers class-probability saves on multinomial and random forest classification', () => {
    const multi: AnalysisSpec = {
      ...GLM_SPEC,
      key: 'multinomial_logit',
      params: [
        GLM_SPEC.params[0],
        GLM_SPEC.params[1],
        {
          name: 'save_variables',
          type: 'columns',
          role: 'advanced',
          default: null,
          label: 'Save as variables',
          columnTypes: ['any'],
        },
      ],
    };
    const forest: AnalysisSpec = {
      ...multi,
      key: 'random_forest_classification',
    };
    const { unmount } = render(
      <SpecDrivenSetup
        spec={multi}
        values={valuesFromSpec(multi, null, null, SCHEMA)}
        onChange={() => undefined}
        schema={SCHEMA}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: /advanced options/i }));
    expect(screen.getByLabelText('Class probabilities')).toBeInTheDocument();
    expect(screen.getByLabelText('Predicted class')).toBeInTheDocument();
    expect(screen.queryByLabelText('Fitted values')).not.toBeInTheDocument();
    unmount();
    render(
      <SpecDrivenSetup
        spec={forest}
        values={valuesFromSpec(forest, null, null, SCHEMA)}
        onChange={() => undefined}
        schema={SCHEMA}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: /advanced options/i }));
    expect(screen.getByLabelText('Class probabilities')).toBeInTheDocument();
    expect(screen.getByLabelText('Predicted class')).toBeInTheDocument();
  });

  it('offers labelled compare-model choices', () => {
    const values = valuesFromSpec(COMPARE_SPEC, null, null, SCHEMA);
    render(
      <SpecDrivenSetup
        spec={COMPARE_SPEC}
        values={values}
        onChange={() => undefined}
        schema={SCHEMA}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: /advanced options/i }));
    expect(screen.getByLabelText('Linear regression (OLS)')).toBeInTheDocument();
    expect(screen.getByLabelText('Random forest')).toBeInTheDocument();
    expect(screen.queryByDisplayValue(/linear_regression/)).not.toBeInTheDocument();
  });

  it('lets Kaplan–Meier run without a subject column', () => {
    const values = {
      duration_column: 'spend_month',
      event_column: 'region',
      group_column: 'age_band',
      subject_column: '',
    };
    expect(specRunBlockers(KM_SPEC, values)).toEqual([]);
  });
});

describe('TEN-166 C3 menu save switches to the derived file', () => {
  beforeEach(() => {
    (adoptDerivedDataset as jest.Mock).mockClear();
    (flowJson as jest.Mock).mockClear();
    useAnalysisSetupStore.setState({ workspaceDatasetId: 'parent-file' });
  });

  it('adopts the envelope derived dataset so Responses can show saved columns', async () => {
    expect(
      adoptMenuSavedVariables({
        projectId: 'proj-1',
        previousDatasetId: 'parent-file',
        envelope: {
          derived_dataset_id: 'child-fitted',
          saved_variables: [{ column: 'sat_fitted', label: 'Fitted values for How satisfied' }],
        },
      })
    ).toBe(true);
    expect(flowJson).toHaveBeenCalledWith('/api/projects/proj-1', {
      method: 'PATCH',
      body: JSON.stringify({ active_dataset_id: 'child-fitted' }),
    });
    await Promise.resolve();
    await Promise.resolve();
    expect(useAnalysisSetupStore.getState().workspaceDatasetId).toBe('child-fitted');
    expect(adoptDerivedDataset).toHaveBeenCalledWith({ dataset_id: 'child-fitted' });
  });
});
