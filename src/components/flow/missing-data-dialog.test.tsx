import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MissingDataDialog } from './missing-data-dialog';

jest.mock('@/lib/flow-api', () => ({
  flowJson: jest.fn(),
}));

import { flowJson } from '@/lib/flow-api';

const mockedFlowJson = flowJson as jest.MockedFunction<typeof flowJson>;

describe('MissingDataDialog (TEN-161 C7)', () => {
  beforeEach(() => {
    mockedFlowJson.mockReset();
  });

  it('shows MCAR χ²/df/p and Save complete-cases filter from the summary', async () => {
    mockedFlowJson.mockResolvedValueOnce({
      n_rows: 800,
      n_complete: 500,
      mcar_line: "Little's MCAR: χ²(3) = 266.7, p < .001",
      complete_line: '500 of 800 respondents answered every question they were asked.',
    });

    const onSaved = jest.fn();
    render(
      <MissingDataDialog datasetId="ds-1" open onOpenChange={() => undefined} onSaved={onSaved} />
    );

    expect(screen.getByText('Responses → Missing data')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByTestId('missing-data-mcar')).toHaveTextContent(/χ²\(3\)/);
    });
    expect(screen.getByTestId('missing-data-complete')).toHaveTextContent(/500 of 800/);
    expect(screen.getByRole('button', { name: 'Save complete-cases filter' })).toBeEnabled();

    mockedFlowJson.mockResolvedValueOnce({
      dataset_id: 'ds-2',
      parent_dataset_id: 'ds-1',
      summary: 'Added Complete cases',
      column: 'Complete cases',
      n_complete: 500,
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save complete-cases filter' }));
    await waitFor(() => {
      expect(onSaved).toHaveBeenCalledWith(
        expect.objectContaining({ dataset_id: 'ds-2', parent_dataset_id: 'ds-1' })
      );
    });
    expect(mockedFlowJson).toHaveBeenCalledWith(
      '/datasets/ds-1/complete-cases-filter',
      expect.objectContaining({ method: 'POST' })
    );
  });

  it('disables save when every respondent is complete', async () => {
    mockedFlowJson.mockResolvedValueOnce({
      n_rows: 40,
      n_complete: 40,
      mcar_line:
        "Little's MCAR test not run. Needs at least two numeric questions with missing answers.",
      complete_line: '40 of 40 respondents answered every question they were asked.',
    });

    render(<MissingDataDialog datasetId="ds-1" open onOpenChange={() => undefined} />);
    await waitFor(() => {
      expect(screen.getByTestId('missing-data-mcar')).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: 'Save complete-cases filter' })).toBeDisabled();
  });
});
