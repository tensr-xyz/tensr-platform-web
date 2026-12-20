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

const WIDE_COLUMNS = [
  'person',
  'wide_t1_choice',
  'wide_t1_opt1_brand',
  'wide_t1_opt1_price',
  'wide_t1_opt2_brand',
  'wide_t1_opt2_price',
  'wide_t2_choice',
  'wide_t2_opt1_brand',
  'wide_t2_opt1_price',
  'wide_t2_opt2_brand',
  'wide_t2_opt2_price',
];

jest.mock('@/hooks/use-workspace-dataset', () => ({
  useWorkspaceDataset: () => ({
    datasetId: 'ds-wide-cbc',
    columns: WIDE_COLUMNS,
    tabName: 'Data',
  }),
}));

jest.mock('@/stores/analysis-setup-store', () => ({
  useAnalysisSetupStore: (select: (state: { setupInitialBody: null }) => unknown) =>
    select({ setupInitialBody: null }),
}));

describe('choice modelling dialog on a wide conjoint file', () => {
  it('runs without marking a long chosen and task column', async () => {
    (apiClient.datasets.analyze.run as jest.Mock).mockResolvedValue({
      result: { attribute_importance: [{ attribute: 'brand', importance: 40 }] },
      report: { tables: [] },
      run_id: 'run-wide',
    });
    render(
      <ChoiceModellingDialog mode="cbc">
        <button type="button">Open conjoint</button>
      </ChoiceModellingDialog>
    );
    fireEvent.click(screen.getByRole('button', { name: 'Open conjoint' }));
    fireEvent.click(screen.getByRole('button', { name: 'Run' }));
    await waitFor(() => expect(apiClient.datasets.analyze.run).toHaveBeenCalled());
    const body = (apiClient.datasets.analyze.run as jest.Mock).mock.calls[0][2];
    expect(body.chosen_column).toBe('wide_t1_choice');
    expect(body.attribute_columns).toEqual(['wide_t1_opt1_brand', 'wide_t1_opt1_price']);
    expect(openAnalysisResultTab).toHaveBeenCalledWith(
      expect.objectContaining({ op: 'conjoint_mnl', activate: true })
    );
  });
});
