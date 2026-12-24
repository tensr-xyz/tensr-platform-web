import { fireEvent, render, screen } from '@testing-library/react';
import { RunBlock } from '@/components/flow/public-share-viewer';
import { AnalysisReportView } from '@/components/organisms/analysis-report-view';
import type { AnalysisReport } from '@/lib/analysis-report-types';

const shortForm = {
  questions: [
    {
      name: 'sat_brewco',
      label: 'How satisfied are you with Brew & Co overall?',
      answers: [
        { value: 1, label: 'Very dissatisfied' },
        { value: 5, label: 'Very satisfied' },
      ],
    },
    {
      name: 'trust_brewco',
      label: 'Brew & Co is a brand I trust',
      answers: [
        { value: 1, label: 'Strongly disagree' },
        { value: 5, label: 'Strongly agree' },
      ],
    },
  ],
  classes: ['0', '1'],
  class_labels: ['Low satisfaction', 'High satisfaction'],
  coef: [
    [-2, -1],
    [2, 1],
  ],
  intercept: [8, -8],
};

const typingReport: AnalysisReport = {
  meta: {
    analysis_key: 'segment_typing',
    title: 'Segment Typing Tool',
    subtitle: 'Satisfaction segments (3)',
    generated_at: '2026-01-01T00:00:00.000Z',
    rows_dataset: 500,
  },
  summary: 'Segment typing tool: 100.0% hit rate.',
  metrics: [],
  tables: [
    {
      id: 'typing-questions',
      title: 'Typing questions',
      columns: ['Question'],
      rows: [['How satisfied are you with Brew & Co overall?'], ['Brew & Co is a brand I trust']],
    },
  ],
  trust: { notes: [], warnings: [] },
};

function answerAndClassify() {
  fireEvent.change(screen.getByLabelText('How satisfied are you with Brew & Co overall?'), {
    target: { value: '5' },
  });
  fireEvent.change(screen.getByLabelText('Brew & Co is a brand I trust'), {
    target: { value: '5' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Get segment' }));
}

describe('TEN-168 C7 published typing short form', () => {
  it('lets a published-report reader answer the questions and get a labelled segment', () => {
    render(
      <RunBlock
        run={{
          id: 'typing-run',
          op: 'segment_typing',
          result: { test: 'segment_typing', short_form: shortForm },
          report: {
            meta: typingReport.meta,
            tables: typingReport.tables,
            summary: typingReport.summary,
          },
        }}
      />
    );
    expect(screen.getByText('Typing questions')).toBeInTheDocument();
    expect(
      screen.getByLabelText('How satisfied are you with Brew & Co overall?')
    ).toBeInTheDocument();
    answerAndClassify();
    expect(screen.getByText('High satisfaction')).toBeInTheDocument();
  });

  it('shows the same short form on the analysis report, not only the question list', () => {
    render(
      <AnalysisReportView
        report={typingReport}
        rawResult={{ test: 'segment_typing', short_form: shortForm }}
      />
    );
    expect(
      screen.getByLabelText('How satisfied are you with Brew & Co overall?')
    ).toBeInTheDocument();
    answerAndClassify();
    expect(screen.getByText('High satisfaction')).toBeInTheDocument();
  });
});
