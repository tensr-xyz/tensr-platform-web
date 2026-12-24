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

const CHOICE_SCHEMA = [
  { name: 'resp_id', label: 'Respondent ID' },
  { name: 'segment', label: 'Shopper segment' },
  { name: 'weight', label: 'Weight', column_kind: 'weight' },
  { name: 'md_t1_shown1', label: 'MaxDiff task 1: item 1 shown' },
  { name: 'md_t1_shown2', label: 'MaxDiff task 1: item 2 shown' },
  { name: 'md_t1_best', label: 'MaxDiff task 1: most important' },
  { name: 'md_t1_worst', label: 'MaxDiff task 1: least important' },
  { name: 'md_t2_shown1', label: 'MaxDiff task 2: item 1 shown' },
  { name: 'md_t2_shown2', label: 'MaxDiff task 2: item 2 shown' },
  { name: 'md_t2_best', label: 'MaxDiff task 2: most important' },
  { name: 'md_t2_worst', label: 'MaxDiff task 2: least important' },
  { name: 'cbc_t1_choice', label: 'CBC task 1: which option would you choose?' },
  { name: 'pi_concept_A', label: 'How likely would you be to buy Concept A?' },
];

jest.mock('@/hooks/use-workspace-dataset', () => ({
  useWorkspaceDataset: () => ({
    datasetId: 'ds-choice',
    columns: CHOICE_SCHEMA.map(column => column.name),
    schema: CHOICE_SCHEMA,
    tabName: 'Data',
  }),
}));

jest.mock('@/stores/analysis-setup-store', () => ({
  useAnalysisSetupStore: (select: (state: { setupInitialBody: null }) => unknown) =>
    select({ setupInitialBody: null }),
}));

async function markRole(column: string, role: string) {
  fireEvent.click(screen.getByRole('combobox', { name: `Role for ${column}` }));
  fireEvent.click(await screen.findByRole('option', { name: role }));
}

describe('TEN-279 MaxDiff Analyse dialog', () => {
  beforeAll(() => {
    Element.prototype.hasPointerCapture = () => false;
    Element.prototype.setPointerCapture = () => {};
    Element.prototype.releasePointerCapture = () => {};
    Element.prototype.scrollIntoView = () => {};
  });

  beforeEach(() => {
    (apiClient.datasets.analyze.run as jest.Mock).mockReset();
    (openAnalysisResultTab as jest.Mock).mockReset();
  });

  it('shows question labels, marks every task, and keeps best and worst first', () => {
    render(
      <ChoiceModellingDialog mode="maxdiff">
        <button type="button">Open MaxDiff</button>
      </ChoiceModellingDialog>
    );
    fireEvent.click(screen.getByRole('button', { name: 'Open MaxDiff' }));
    expect(screen.getByText('MaxDiff task 1: most important')).toBeInTheDocument();
    expect(screen.getByText('MaxDiff task 2: least important')).toBeInTheDocument();
    expect(screen.getByText('Shopper segment')).toBeInTheDocument();
    expect(screen.getByText('Weight')).toBeInTheDocument();
    expect(screen.queryByText('md_t1_best')).not.toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Role for md_t1_best' })).toHaveTextContent('best');
    expect(screen.getByRole('combobox', { name: 'Role for md_t2_worst' })).toHaveTextContent(
      'worst'
    );
    expect(screen.getByRole('combobox', { name: 'Role for weight' })).toHaveTextContent('weight');
    expect(screen.getByRole('combobox', { name: 'Role for segment' })).toHaveTextContent('segment');
    expect(screen.getByRole('combobox', { name: 'Role for cbc_t1_choice' })).toHaveTextContent(
      'ignore'
    );
    const roles = screen
      .getAllByRole('combobox')
      .filter(node => (node.getAttribute('aria-label') || '').startsWith('Role for '));
    expect(roles[0]).toHaveAttribute('aria-label', 'Role for md_t1_best');
    expect(roles[1]).toHaveAttribute('aria-label', 'Role for md_t2_best');
    expect(roles[2]).toHaveAttribute('aria-label', 'Role for md_t1_worst');
    expect(screen.getByRole('button', { name: 'Run' })).toBeEnabled();
  });

  it('keeps Run off when a later task is unmarked', async () => {
    render(
      <ChoiceModellingDialog mode="maxdiff">
        <button type="button">Open MaxDiff</button>
      </ChoiceModellingDialog>
    );
    fireEvent.click(screen.getByRole('button', { name: 'Open MaxDiff' }));
    await markRole('md_t2_best', 'attribute');
    expect(screen.getByRole('button', { name: 'Run' })).toBeDisabled();
    expect(screen.getByText('Mark every MaxDiff task as best')).toBeInTheDocument();
  });

  it('opens one MaxDiff card and does not leave a second summary line', async () => {
    (apiClient.datasets.analyze.run as jest.Mock).mockResolvedValue({
      result: {
        rank: ['1', '2'],
        preference_shares: [0.186, 0.16],
        item_labels: { '1': 'Price', '2': 'Taste' },
        lead: 'Price leads with preference share 18.6%',
      },
      report: { tables: [] },
      run_id: 'run-maxdiff',
    });
    render(
      <ChoiceModellingDialog mode="maxdiff">
        <button type="button">Open MaxDiff</button>
      </ChoiceModellingDialog>
    );
    fireEvent.click(screen.getByRole('button', { name: 'Open MaxDiff' }));
    fireEvent.click(screen.getByRole('button', { name: 'Run' }));
    await waitFor(() => expect(apiClient.datasets.analyze.run).toHaveBeenCalledTimes(1));
    expect(openAnalysisResultTab).toHaveBeenCalledTimes(1);
    expect(openAnalysisResultTab).toHaveBeenCalledWith(
      expect.objectContaining({ op: 'maxdiff_count', activate: true })
    );
    expect(screen.queryByText(/Price leads with preference share/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Ranked /)).not.toBeInTheDocument();
    const body = (apiClient.datasets.analyze.run as jest.Mock).mock.calls[0][2];
    expect(body.best_column).toBe('md_t1_best');
    expect(body.worst_column).toBe('md_t1_worst');
    expect(body.weight_column).toBe('weight');
    expect(body.segment_column).toBe('segment');
    expect(body.set_columns).toEqual([
      'md_t1_shown1',
      'md_t1_shown2',
      'md_t2_shown1',
      'md_t2_shown2',
    ]);
  });
});
