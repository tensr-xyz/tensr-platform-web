import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';

import {
  installAnalysisSpecs,
  resetAnalysisSpecs,
  valuesFromSpec,
} from '@/lib/analysis-spec-setup';
import type { AnalysisSpec } from '@/lib/analysis-spec-setup';
import type { SchemaColumn } from '@/lib/analysis-report-types';

import { SpecDrivenSetup } from './spec-driven-setup';

const SCHEMA: SchemaColumn[] = [
  { name: 'spend_month', type: 'numeric', missing_count: 0 },
  { name: 'sat_brewco', type: 'numeric', missing_count: 0 },
];

/** Live Linear Regression spec options from the analyze route, including "all". */
const LIVE_LINEAR_SPEC: AnalysisSpec = {
  key: 'linear_regression',
  family: 'regression',
  rReference: 'stats::lm',
  outputs: ['coefficients'],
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
      name: 'residual_plots',
      type: 'enum',
      role: 'advanced',
      default: 'none',
      label: 'Residual plot',
      enum: ['none', 'residuals_fitted', 'qq', 'both', 'all'],
    },
  ],
};

describe('TEN-166 C2 residual plot picker labels', () => {
  beforeAll(() => {
    installAnalysisSpecs([LIVE_LINEAR_SPEC]);
  });
  afterAll(() => {
    resetAnalysisSpecs();
  });

  it('shows plain residual plot labels instead of raw ids', () => {
    const values = valuesFromSpec(LIVE_LINEAR_SPEC, null, null, SCHEMA);
    render(
      <SpecDrivenSetup
        spec={LIVE_LINEAR_SPEC}
        values={values}
        onChange={() => undefined}
        schema={SCHEMA}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: /advanced options/i }));
    fireEvent.click(screen.getByRole('combobox', { name: 'Residual plot' }));
    expect(screen.getByRole('option', { name: 'None' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Residuals vs fitted' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Q-Q plot' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Both' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'All eight diagnostic plots' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'residuals_fitted' })).not.toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'qq' })).not.toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'both' })).not.toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'all' })).not.toBeInTheDocument();
  });
});
