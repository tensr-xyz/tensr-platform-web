import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';

import { schemaColumnSlotType } from '@/lib/analysis-column-types';
import {
  advancedChanged,
  installAnalysisSpecs,
  namesForParam,
  resetAnalysisSpecs,
  specFor,
  valuesFromSpec,
  type AnalysisSpec,
} from '@/lib/analysis-spec-setup';
import type { SchemaColumn } from '@/lib/analysis-report-types';

import { SpecDrivenSetup } from './spec-driven-setup';

/** Coffee columns as the sheet fallback sends them: no measure and no weight kind. */
const SHEET: SchemaColumn[] = [
  { name: 'sat_brewco', type: 'categorical', missing_count: 0, label: 'Satisfaction' },
  {
    name: 'nps_brewco',
    type: 'categorical',
    missing_count: 0,
    label: 'How likely are you to recommend Brew & Co to a friend? (0-10)',
  },
  { name: 'spend_month', type: 'numeric', missing_count: 0, label: 'Monthly spend' },
  { name: 'design_weight', type: 'numeric', missing_count: 0, label: 'Design weight' },
];

/** The same columns after GET /schema, with the survey weight stamped. */
const API: SchemaColumn[] = [
  {
    name: 'sat_brewco',
    type: 'categorical',
    missing_count: 0,
    measure: 'ordinal',
    label: 'Satisfaction',
  },
  {
    name: 'nps_brewco',
    type: 'numeric',
    missing_count: 0,
    measure: 'scale',
    label: 'How likely are you to recommend Brew & Co to a friend? (0-10)',
  },
  {
    name: 'spend_month',
    type: 'numeric',
    missing_count: 0,
    measure: 'scale',
    label: 'Monthly spend',
  },
  {
    name: 'design_weight',
    type: 'numeric',
    missing_count: 0,
    measure: 'scale',
    role: 'weight',
    column_kind: 'weight',
    label: 'Design weight',
  },
];

const SPEC: AnalysisSpec = {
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
      name: 'include_constant',
      type: 'boolean',
      role: 'default',
      default: true,
      label: 'constant',
    },
    {
      name: 'weight',
      type: 'string',
      role: 'advanced',
      default: null,
      label: 'Weight',
    },
  ],
};

describe('TEN-166 linear regression dialog', () => {
  beforeAll(() => {
    installAnalysisSpecs([SPEC]);
  });
  afterAll(() => {
    resetAnalysisSpecs();
  });

  it('offers NPS as a numeric predictor and keeps the survey weight out', () => {
    const spec = specFor('linear_regression')!;
    const independents = spec.params.find(param => param.name === 'independents')!;
    const offered = namesForParam(API, independents);
    expect(offered).toContain('nps_brewco');
    expect(offered).toContain('spend_month');
    expect(offered).not.toContain('design_weight');
    expect(schemaColumnSlotType(API.find(column => column.name === 'nps_brewco'))).toBe('numeric');
  });

  it('treats a scale NPS as numeric even when the sheet typed it categorical', () => {
    const nps = { ...SHEET[1], measure: 'scale' };
    expect(schemaColumnSlotType(nps)).toBe('numeric');
    const spec = specFor('linear_regression')!;
    const independents = spec.params.find(param => param.name === 'independents')!;
    expect(namesForParam([nps, SHEET[2]], independents)).toContain('nps_brewco');
  });

  it('does not mark Changed when a fresh dialog prefills the active weight', () => {
    const spec = specFor('linear_regression')!;
    const values = valuesFromSpec(spec, null, 'design_weight', API);
    expect(values.weight).toBe('design_weight');
    const seeded = valuesFromSpec(spec, null, 'design_weight', API);
    expect(advancedChanged(spec, values, seeded)).toBe(false);

    render(
      <SpecDrivenSetup
        spec={spec}
        values={values}
        onChange={() => undefined}
        schema={API}
        activeWeight="design_weight"
      />
    );
    expect(screen.queryByLabelText('Changed')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /advanced options/i }));
    expect(screen.getByText('Weight')).toBeInTheDocument();
    expect(screen.queryByLabelText('Changed')).not.toBeInTheDocument();
  });
});
