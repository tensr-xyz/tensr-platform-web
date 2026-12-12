import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import { apiClient } from '@/lib/api-client';

import { ChoiceModellingDialog } from './index';

jest.mock('@/lib/api-client', () => ({
  apiClient: {
    datasets: { analyze: { run: jest.fn() } },
  },
}));

jest.mock('@/lib/open-analysis-result-tab', () => ({
  openAnalysisResultTab: jest.fn(),
}));

jest.mock('@/hooks/use-workspace-dataset', () => ({
  useWorkspaceDataset: () => ({
    datasetId: 'ds-preview',
    columns: ['respondent', 'task', 'chosen'],
    tabName: 'Data',
  }),
}));

const run = apiClient.datasets.analyze.run as jest.Mock;

describe('choice questionnaire preview and qsf (TEN-167 C9/C10)', () => {
  beforeEach(() => {
    run.mockReset();
  });

  it.each([
    {
      mode: 'cbc' as const,
      op: 'cbc_design',
      preview: {
        kind: 'cbc',
        tasks: [
          {
            task: 1,
            prompt: 'Which option do you prefer?',
            alternatives: [
              {
                label: 'Option 1',
                attributes: [
                  { name: 'Brand', level: 'West' },
                  { name: 'Price', level: '2' },
                ],
              },
              {
                label: 'Option 2',
                attributes: [
                  { name: 'Brand', level: 'North' },
                  { name: 'Price', level: '4' },
                ],
              },
            ],
          },
        ],
      },
      expectText: ['Option 1', 'Brand: West', 'Option 2', 'Brand: North'],
    },
    {
      mode: 'maxdiff' as const,
      op: 'maxdiff_design',
      preview: {
        kind: 'maxdiff',
        tasks: [
          {
            task: 1,
            prompt: 'Which is most important, and which is least important?',
            alternatives: [
              { label: 'Price', item: 'Price' },
              { label: 'Quality', item: 'Quality' },
              { label: 'Brand', item: 'Brand' },
            ],
          },
        ],
      },
      expectText: ['Price', 'Quality', 'Brand'],
    },
    {
      mode: 'cbc' as const,
      op: 'cbc_design',
      preview: {
        kind: 'cbc',
        tasks: [
          {
            task: 1,
            alternatives: [
              { label: 'None of these', none: true, attributes: [] },
              {
                label: 'Option 1',
                attributes: [{ name: 'Colour', level: 'Red' }],
              },
            ],
          },
        ],
      },
      expectText: ['None of these', 'Colour: Red'],
    },
  ])(
    'shows task 1 alternatives after Generate design ($mode)',
    async ({ mode, op, preview, expectText }) => {
      run.mockResolvedValue({
        result: {
          csv: 'version,task\n1,1\n',
          qualtrics_csv: 'version,task\n1,1\n',
          qualtrics_qsf: JSON.stringify({
            SurveyEntry: { SurveyName: 'test', SurveyID: 'SV_tensrChoice01' },
            SurveyElements: [],
          }),
          questionnaire_preview: preview,
          method: 'balanced_overlap',
          d_efficiency: 80,
        },
      });

      render(
        <ChoiceModellingDialog mode={mode}>
          <button type="button">Open</button>
        </ChoiceModellingDialog>
      );
      fireEvent.click(screen.getByRole('button', { name: 'Open' }));
      fireEvent.click(screen.getByRole('button', { name: /^Design$/ }));
      if (mode === 'cbc') {
        // Fill minimal attributes so Generate is useful in the dialog state.
        const attributeInputs = screen.getAllByPlaceholderText('Attribute');
        fireEvent.change(attributeInputs[0]!, { target: { value: 'Brand' } });
        const levelInputs = screen.getAllByPlaceholderText('Levels, comma separated');
        fireEvent.change(levelInputs[0]!, { target: { value: 'A, B' } });
        // Need a second attribute for CBC validation on the server; client still posts.
        fireEvent.click(screen.getByRole('button', { name: 'Add attribute' }));
        const attrsAfter = screen.getAllByPlaceholderText('Attribute');
        fireEvent.change(attrsAfter[1]!, { target: { value: 'Price' } });
        const levelsAfter = screen.getAllByPlaceholderText('Levels, comma separated');
        fireEvent.change(levelsAfter[1]!, { target: { value: '1, 2' } });
      }
      fireEvent.click(screen.getByRole('button', { name: 'Generate design' }));

      await waitFor(() => expect(run).toHaveBeenCalled());
      expect(run.mock.calls[0][1]).toBe(op);
      // run() resolving is not enough — wait for setPreview / setShowPreview to paint.
      await waitFor(() =>
        expect(screen.getByTestId('choice-questionnaire-preview')).toBeInTheDocument()
      );
      expect(screen.getByText(/^Task 1( ·|$)/)).toBeInTheDocument();
      const previewRoot = screen.getByTestId('choice-questionnaire-preview');
      for (const text of expectText) {
        expect(previewRoot.textContent).toContain(text);
      }
      expect(screen.getAllByTestId('choice-preview-alternative').length).toBeGreaterThanOrEqual(2);
      expect(screen.getByRole('button', { name: 'Download Qualtrics (.qsf)' })).toBeInTheDocument();
    }
  );

  it('keeps Preview questionnaire and .qsf download in the Design pane source', () => {
    const fs = require('node:fs') as typeof import('node:fs');
    const path = require('node:path') as typeof import('node:path');
    const source = fs.readFileSync(path.join(__dirname, 'index.tsx'), 'utf8');
    expect(source).toContain('Preview questionnaire');
    expect(source).toContain('Download Qualtrics (.qsf)');
    expect(source).toContain('qualtrics_qsf');
    expect(source).toContain('questionnaire_preview');
    expect(source).toContain('choice-questionnaire-preview');
  });
});
