import { render, screen } from '@testing-library/react';

import { defaultFormFieldsFromSchema, type AnalysisFormState } from '@/lib/analysis-definitions';
import type { SchemaColumn } from '@/lib/analysis-report-types';
import { DistanceMatrixForm, McaForm, TsneForm } from './analysis-setup-forms.mapping';

const SCHEMA: SchemaColumn[] = [
  { name: 'a', type: 'numeric', missing_count: 0 },
  { name: 'b', type: 'numeric', missing_count: 0 },
  { name: 'g', type: 'categorical', missing_count: 0 },
  { name: 'h', type: 'categorical', missing_count: 0 },
];

function form(analysis: AnalysisFormState['analysis']): AnalysisFormState {
  return {
    analysis,
    ...defaultFormFieldsFromSchema(SCHEMA),
    selectedCols: analysis === 'mca' ? ['g', 'h'] : ['a', 'b'],
  };
}

describe('TEN-168 mapping setup forms', () => {
  it('Distance Matrix exposes metric and variables', () => {
    const state = form('distance_matrix');
    render(
      <DistanceMatrixForm
        form={state}
        setForm={() => undefined}
        schema={SCHEMA}
        notices={{}}
        errors={{}}
      />
    );
    expect(screen.getByTestId('distance-matrix-form')).toBeInTheDocument();
    expect(screen.getByText('Metric')).toBeInTheDocument();
  });

  it('MCA offers save scores', () => {
    render(
      <McaForm
        form={form('mca')}
        setForm={() => undefined}
        schema={SCHEMA}
        notices={{}}
        errors={{}}
      />
    );
    expect(screen.getByTestId('mca-form')).toBeInTheDocument();
    expect(screen.getByTestId('save-scores')).toBeInTheDocument();
  });

  it('t-SNE offers perplexity and save scores', () => {
    render(
      <TsneForm
        form={form('tsne')}
        setForm={() => undefined}
        schema={SCHEMA}
        notices={{}}
        errors={{}}
      />
    );
    expect(screen.getByTestId('tsne-form')).toBeInTheDocument();
    expect(screen.getByText('Perplexity')).toBeInTheDocument();
    expect(screen.getByTestId('save-scores')).toBeInTheDocument();
  });
});
