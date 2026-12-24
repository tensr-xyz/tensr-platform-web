/** @jest-environment jsdom */
import { render, screen } from '@testing-library/react';
import { renderAnalysisForm } from './analysis-setup-forms';
import { defaultFormFieldsFromSchema, type AnalysisFormState } from '@/lib/analysis-definitions';
import type { SchemaColumn } from '@/lib/analysis-report-types';

const SCHEMA: SchemaColumn[] = [
  { name: 'segments', type: 'categorical', missing_count: 0, label: 'Satisfaction segments (3)' },
  { name: 'sat_brewco', type: 'numeric', missing_count: 0, label: 'Satisfaction with Brew & Co' },
  { name: 'trust_brewco', type: 'numeric', missing_count: 0, label: 'Trust in Brew & Co' },
];

function typingForm(): AnalysisFormState {
  return {
    analysis: 'segment_typing',
    ...defaultFormFieldsFromSchema(SCHEMA),
    groupCol: 'segments',
    selectedCols: [],
    independentCols: ['sat_brewco', 'trust_brewco'],
  };
}

describe('TEN-168 C7 Segment Typing Tool dialog', () => {
  it('asks for candidate questions and lets the list be edited', () => {
    render(
      <>
        {renderAnalysisForm('segment_typing', {
          form: typingForm(),
          setForm: () => undefined,
          schema: SCHEMA as never,
          allNames: SCHEMA.map(c => c.name),
          errors: {},
        })}
      </>
    );
    expect(screen.getByText(/candidate questions/i)).toBeTruthy();
    expect(screen.queryByText(/^Predictors$/)).toBeNull();
    expect(screen.getAllByText('Satisfaction with Brew & Co').length).toBeGreaterThan(0);
    expect(screen.getByLabelText('Remove sat_brewco')).toBeTruthy();
  });
});
