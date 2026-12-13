import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { InterviewCodeVariablesPanel } from './interview-code-variables-panel';

jest.mock('@/lib/flow-api', () => ({
  flowJson: jest.fn(),
}));

const { flowJson } = jest.requireMock('@/lib/flow-api') as {
  flowJson: jest.Mock;
};

describe('InterviewCodeVariablesPanel (I6 / TEN-303 C9)', () => {
  beforeEach(() => {
    flowJson.mockReset();
  });

  it('lists interview code variable labels and internal names', async () => {
    flowJson.mockResolvedValueOnce({
      linked_respondent_count: 10,
      variables: [
        { label: 'Bill clarity (interview)', name: 'int_bill_clarity', code_label: 'Bill clarity' },
        {
          label: 'Price concern (interview)',
          name: 'int_price_concern',
          code_label: 'Price concern',
        },
      ],
      how_it_works: 'Each code is a yes/no per person.',
    });
    render(<InterviewCodeVariablesPanel projectId="proj-1" />);
    await waitFor(() => {
      expect(screen.getByText('Bill clarity (interview)')).toBeInTheDocument();
    });
    expect(screen.getByText('int_bill_clarity')).toBeInTheDocument();
    expect(screen.getByText(/Base: 10 interviewees linked/i)).toBeInTheDocument();
    expect(screen.getByText(/How codes become variables/i)).toBeInTheDocument();
    expect(screen.getByText(/Included in \.sav and Excel data exports/i)).toBeInTheDocument();
    expect(flowJson).toHaveBeenCalledWith('/api/projects/proj-1/interview-code-variables');
  });

  it('writes onto the survey without activating; Use newer confirms before switch', async () => {
    const onUseNewer = jest.fn();
    flowJson
      .mockResolvedValueOnce({ linked_respondent_count: 2, variables: [] })
      .mockResolvedValueOnce({
        ok: true,
        activated: false,
        dataset_id: 'ds-interview-codes',
        linked_respondent_count: 2,
        variables: [
          {
            label: 'Trust signal (interview)',
            name: 'int_trust_signal',
            code_label: 'Trust signal',
          },
        ],
        how_it_works: 'Each code is a yes/no per person.',
        message: 'Interview code variables are ready. Switch when you want Tables to use them.',
      });
    render(<InterviewCodeVariablesPanel projectId="proj-2" onUseNewer={onUseNewer} />);
    await waitFor(() => {
      expect(screen.getByTestId('interview-code-variables-write')).toBeInTheDocument();
    });
    fireEvent.pointerDown(screen.getByTestId('interview-code-variables-write'));
    fireEvent.click(screen.getByTestId('interview-code-variables-write'));
    await waitFor(() => {
      expect(screen.getByText('Trust signal (interview)')).toBeInTheDocument();
    });
    expect(flowJson).toHaveBeenCalledWith('/api/projects/proj-2/interview-code-variables', {
      method: 'POST',
      body: JSON.stringify({ activate: false }),
    });
    expect(onUseNewer).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /^Use newer$/i }));
    expect(onUseNewer).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /Switch to newer/i }));
    expect(onUseNewer).toHaveBeenCalledWith('ds-interview-codes');
  });

  it('shows empty copy when no variables yet', async () => {
    flowJson.mockResolvedValueOnce({ linked_respondent_count: 0, variables: [] });
    render(<InterviewCodeVariablesPanel projectId="proj-3" />);
    await waitFor(() => {
      expect(screen.getByText(/Code interviews with a linked survey/i)).toBeInTheDocument();
    });
  });

  it('shows a plain sentence when the variables API returns FastAPI JSON', async () => {
    flowJson.mockRejectedValue(new Error('Not Found'));
    render(<InterviewCodeVariablesPanel projectId="proj-missing" />);
    await waitFor(() => {
      expect(screen.getByText('Not Found')).toBeInTheDocument();
    });
    expect(screen.queryByText(/\{"detail"/)).not.toBeInTheDocument();
  });
});
