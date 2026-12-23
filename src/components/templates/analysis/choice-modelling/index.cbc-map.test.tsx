import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import { ChoiceModellingDialog } from './index';
import { apiClient } from '@/lib/api-client';

jest.mock('@/lib/api-client', () => ({
  apiClient: {
    datasets: { analyze: { run: jest.fn() } },
  },
}));

jest.mock('@/lib/open-analysis-result-tab', () => ({
  openAnalysisResultTab: jest.fn(),
}));

const CHOICE_COLUMNS = [
  { name: 'resp_id', label: 'Respondent ID', role: 'id' },
  { name: 'weight', label: 'Weight', column_kind: 'weight' },
  { name: 'md_t1_best', label: 'MaxDiff task 1: most important' },
  { name: 'pi_concept_A', label: 'How likely would you be to buy Concept A?' },
  { name: 'cbc_t1_alt1_brand', label: 'CBC task 1 option 1: brand' },
  { name: 'cbc_t1_alt1_price', label: 'CBC task 1 option 1: price' },
  { name: 'cbc_t1_alt2_brand', label: 'CBC task 1 option 2: brand' },
  { name: 'cbc_t1_alt2_price', label: 'CBC task 1 option 2: price' },
  { name: 'cbc_t1_choice', label: 'CBC task 1: which option would you choose?' },
  { name: 'cbc_t2_alt1_brand', label: 'CBC task 2 option 1: brand' },
  { name: 'cbc_t2_alt1_price', label: 'CBC task 2 option 1: price' },
  { name: 'cbc_t2_alt2_brand', label: 'CBC task 2 option 2: brand' },
  { name: 'cbc_t2_alt2_price', label: 'CBC task 2 option 2: price' },
  { name: 'cbc_t2_choice', label: 'CBC task 2: which option would you choose?' },
];

jest.mock('@/hooks/use-workspace-dataset', () => ({
  useWorkspaceDataset: () => ({
    datasetId: 'ds-choice',
    columns: CHOICE_COLUMNS.map(column => column.name),
    schema: CHOICE_COLUMNS,
    tabName: 'Choice',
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

describe('conjoint dialog on a wide choice file', () => {
  beforeAll(() => {
    Element.prototype.hasPointerCapture = () => false;
    Element.prototype.setPointerCapture = () => {};
    Element.prototype.releasePointerCapture = () => {};
    Element.prototype.scrollIntoView = () => {};
  });

  it('shows the full question label and does not mark MaxDiff or purchase intent', async () => {
    (apiClient.datasets.analyze.run as jest.Mock).mockResolvedValue({
      result: { method_note: 'Conditional logit' },
      report: { tables: [] },
      run_id: 'run-choice',
    });
    render(
      <ChoiceModellingDialog mode="cbc">
        <button type="button">Open Conjoint</button>
      </ChoiceModellingDialog>
    );
    fireEvent.click(screen.getByRole('button', { name: 'Open Conjoint' }));
    expect(screen.getByText('MaxDiff task 1: most important')).toBeInTheDocument();
    expect(screen.getByText('How likely would you be to buy Concept A?')).toBeInTheDocument();
    expect(screen.getByText('CBC task 1: which option would you choose?')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Role for md_t1_best' })).toHaveTextContent(
      'ignore'
    );
    expect(screen.getByRole('combobox', { name: 'Role for pi_concept_A' })).toHaveTextContent(
      'ignore'
    );
    expect(screen.getByRole('combobox', { name: 'Role for cbc_t1_choice' })).toHaveTextContent(
      'chosen'
    );
    expect(screen.getByRole('combobox', { name: 'Role for cbc_t2_choice' })).toHaveTextContent(
      'chosen'
    );
    expect(screen.getByRole('button', { name: 'Run' })).toBeEnabled();

    await markRole('pi_concept_A', 'attribute');
    expect(screen.getByRole('button', { name: 'Run' })).toBeDisabled();
    expect(screen.getByText('Only the choice attributes are attributes')).toBeInTheDocument();

    await markRole('pi_concept_A', 'ignore');
    fireEvent.click(screen.getByRole('button', { name: 'Run' }));
    await waitFor(() => expect(apiClient.datasets.analyze.run).toHaveBeenCalled());
    const body = (apiClient.datasets.analyze.run as jest.Mock).mock.calls[0][2];
    expect(body.attribute_columns).toEqual(['brand', 'price']);
    expect(body.chosen_column).toBe('chosen');
    expect(body.profile_id_column).toBe('task_key');
  });
});
