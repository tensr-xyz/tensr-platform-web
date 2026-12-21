import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import { ChoiceModellingDialog } from './index';
import { apiClient } from '@/lib/api-client';
import { openAnalysisResultTab } from '@/lib/open-analysis-result-tab';

jest.mock('@/lib/api-client', () => ({
  apiClient: {
    datasets: { analyze: { run: jest.fn() } },
  },
}));

jest.mock('@/lib/open-analysis-result-tab', () => ({
  openAnalysisResultTab: jest.fn(),
}));

const MAXDIFF_COLUMNS = [
  'md_t1_best',
  'md_t1_worst',
  'md_t1_shown1',
  'md_t2_best',
  'md_t2_worst',
  'md_t2_shown1',
  'weight',
];

jest.mock('@/hooks/use-workspace-dataset', () => ({
  useWorkspaceDataset: () => ({
    datasetId: 'ds-maxdiff',
    columns: MAXDIFF_COLUMNS,
    schema: MAXDIFF_COLUMNS.map(name => ({
      name,
      column_kind: name === 'weight' ? 'weight' : 'raw_question',
    })),
    tabName: 'Data',
  }),
}));

async function markRole(column: string, role: string) {
  fireEvent.click(screen.getByRole('combobox', { name: `Role for ${column}` }));
  fireEvent.click(await screen.findByRole('option', { name: role }));
}

jest.mock('@/stores/analysis-setup-store', () => ({
  useAnalysisSetupStore: (select: (state: { setupInitialBody: null }) => unknown) =>
    select({ setupInitialBody: null }),
}));

describe('choice modelling dialog', () => {
  beforeAll(() => {
    Element.prototype.hasPointerCapture = () => false;
    Element.prototype.setPointerCapture = () => {};
    Element.prototype.releasePointerCapture = () => {};
    Element.prototype.scrollIntoView = () => {};
  });

  it('explains MaxDiff from the best, worst, and set columns', () => {
    render(
      <ChoiceModellingDialog mode="maxdiff">
        <button type="button">Open MaxDiff</button>
      </ChoiceModellingDialog>
    );
    fireEvent.click(screen.getByRole('button', { name: 'Open MaxDiff' }));
    expect(screen.getByText(/Item codes are read from those columns/)).toBeInTheDocument();
    expect(screen.queryByText(/Long choice data/)).not.toBeInTheDocument();
  });

  it.each([
    {
      name: 'features grid',
      envelope: {
        result: {
          rank: ['2', '1'],
          preference_shares: [0.55, 0.45],
          item_labels: { '2': 'Taste', '1': 'Price' },
        },
        report: {
          tables: [
            { title: 'Preference share', columns: ['Item', 'Share'], rows: [['Taste', '55.0%']] },
          ],
        },
        run_id: 'run-a',
      },
    },
    {
      name: 'apps grid',
      envelope: {
        result: {
          rank: ['Maps', 'Music'],
          preference_shares: [0.6, 0.4],
          item_labels: {},
        },
        report: { tables: [] },
        run_id: 'run-b',
      },
    },
    {
      name: 'snacks grid',
      envelope: {
        result: { method_note: 'Counting MaxDiff on snacks' },
        report: { tables: [] },
        run_id: 'run-c',
      },
    },
  ])('MaxDiff Analyse run opens the result card ($name)', async ({ envelope }) => {
    (apiClient.datasets.analyze.run as jest.Mock).mockResolvedValue(envelope);
    render(
      <ChoiceModellingDialog mode="maxdiff">
        <button type="button">Open MaxDiff</button>
      </ChoiceModellingDialog>
    );
    fireEvent.click(screen.getByRole('button', { name: 'Open MaxDiff' }));
    // Method defaults to Counting — same as chat preference-share MaxDiff.
    expect(screen.getByRole('combobox', { name: /Method/i })).toHaveTextContent('Counting');
    expect(screen.getByRole('button', { name: 'Run' })).toBeDisabled();
    await markRole('md_t1_best', 'best');
    await markRole('md_t1_worst', 'worst');
    await markRole('md_t1_shown1', 'shown');
    await markRole('md_t2_best', 'best');
    await markRole('md_t2_worst', 'worst');
    await markRole('md_t2_shown1', 'shown');
    fireEvent.click(screen.getByRole('button', { name: 'Run' }));
    await waitFor(() => expect(apiClient.datasets.analyze.run).toHaveBeenCalled());
    expect(openAnalysisResultTab).toHaveBeenCalledWith(
      expect.objectContaining({
        op: 'maxdiff_count',
        activate: true,
        sourceDatasetId: 'ds-maxdiff',
      })
    );
    const body = (apiClient.datasets.analyze.run as jest.Mock).mock.calls[0][2];
    expect(body.best_column).toBe('md_t1_best');
    expect(body.worst_column).toBe('md_t1_worst');
    expect(body.weight_column).toBe('weight');
    expect(body.set_columns).toEqual(['md_t1_shown1', 'md_t2_shown1']);
  });

  it('offers every CBC design algorithm and partial-profile size on Design', () => {
    const fs = require('node:fs') as typeof import('node:fs');
    const path = require('node:path') as typeof import('node:path');
    const source = fs.readFileSync(path.join(__dirname, 'index.tsx'), 'utf8');
    expect(source).toContain('balanced_overlap');
    expect(source).toContain('shortcut');
    expect(source).toContain('orthogonal');
    expect(source).toContain('random');
    expect(source).toContain('attributes_per_task');
    expect(source).toContain('Attributes per task (partial profile)');

    render(
      <ChoiceModellingDialog mode="cbc">
        <button type="button">Open Conjoint</button>
      </ChoiceModellingDialog>
    );
    fireEvent.click(screen.getByRole('button', { name: 'Open Conjoint' }));
    fireEvent.click(screen.getByRole('button', { name: /^Design$/ }));
    expect(screen.getByText(/Attributes per task \(partial profile\)/i)).toBeInTheDocument();
    expect(screen.getByText('Balanced overlap')).toBeInTheDocument();
  });

  it.each(['maxdiff', 'cbc'] as const)(
    'keeps save as variables out of the %s dialog until individual utilities are chosen',
    mode => {
      render(
        <ChoiceModellingDialog mode={mode}>
          <button type="button">Open</button>
        </ChoiceModellingDialog>
      );
      fireEvent.click(screen.getByRole('button', { name: 'Open' }));
      expect(screen.queryByTestId('save-choice-variables')).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Save variables' })).not.toBeInTheDocument();
    }
  );
});
