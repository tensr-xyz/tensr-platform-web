import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { SummaryTablesDialog } from './summary-tables-dialog';

jest.mock('@/lib/flow-api', () => ({
  flowJson: jest.fn(),
}));

import { flowJson } from '@/lib/flow-api';

const mockedFlowJson = flowJson as jest.MockedFunction<typeof flowJson>;

describe('SummaryTablesDialog', () => {
  beforeEach(() => mockedFlowJson.mockReset());

  it('posts summary-tables/save and shows how many were saved', async () => {
    mockedFlowJson.mockResolvedValueOnce({ n_saved: 12, truncated: false, limit: 80 });
    const onSaved = jest.fn();
    render(
      <SummaryTablesDialog datasetId="ds-1" open onOpenChange={() => undefined} onSaved={onSaved} />
    );
    expect(screen.getByText('Summary tables')).toBeInTheDocument();
    expect(screen.getByText(/summary report/i)).toBeInTheDocument();
    expect(screen.queryByText(/can go on a report page/i)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Run summary tables' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(mockedFlowJson).toHaveBeenCalledWith(
      '/datasets/ds-1/data-checks/summary-tables/save',
      expect.objectContaining({ method: 'POST' })
    );
    expect(screen.getByText(/Saved 12 summary tables/i)).toBeInTheDocument();
  });
});
