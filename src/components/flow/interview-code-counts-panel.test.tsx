import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { InterviewCodeCountsPanel } from './interview-code-counts-panel';

const flowJson = jest.fn();

jest.mock('@/lib/flow-api', () => ({
  flowJson: (...args: unknown[]) => flowJson(...args),
}));

describe('InterviewCodeCountsPanel (3c / TEN-303 C8)', () => {
  beforeEach(() => {
    flowJson.mockReset();
  });

  it('lists person-once counts as Also in interviews x of N', async () => {
    flowJson.mockResolvedValue({
      interview_count: 12,
      codes: [
        { label: 'Bill trust', person_count: 4, also_in_interviews: '4 of 12' },
        { label: 'Price', person_count: 3, also_in_interviews: '3 of 12' },
      ],
    });

    render(<InterviewCodeCountsPanel projectId="proj-1" />);

    await waitFor(() => {
      expect(screen.getByText('Bill trust')).toBeInTheDocument();
    });
    expect(screen.getByText('4 of 12')).toBeInTheDocument();
    expect(screen.getByText('3 of 12')).toBeInTheDocument();
    expect(screen.getByText(/12 interviews · person once per code/i)).toBeInTheDocument();
    expect(flowJson).toHaveBeenCalledWith('/api/projects/proj-1/interview-code-counts');
  });

  it('codes with the project frame on click and refreshes counts', async () => {
    flowJson
      .mockResolvedValueOnce({
        interview_count: 2,
        codes: [{ label: 'Speed / queue', person_count: 1, also_in_interviews: '1 of 2' }],
      })
      .mockResolvedValueOnce({ ok: true, interview_count: 2 })
      .mockResolvedValueOnce({
        interview_count: 2,
        codes: [{ label: 'Speed / queue', person_count: 2, also_in_interviews: '2 of 2' }],
      });

    const onCoded = jest.fn();
    render(<InterviewCodeCountsPanel projectId="proj-9" onCoded={onCoded} />);

    await waitFor(() => {
      expect(screen.getByText('1 of 2')).toBeInTheDocument();
    });

    fireEvent.pointerDown(screen.getByRole('button', { name: /Code with project frame/i }));
    fireEvent.click(screen.getByRole('button', { name: /Code with project frame/i }));

    await waitFor(() => {
      expect(screen.getByText('2 of 2')).toBeInTheDocument();
    });
    expect(flowJson).toHaveBeenCalledWith('/api/projects/proj-9/interviews/code-with-frame', {
      method: 'POST',
      body: JSON.stringify({}),
    });
    expect(onCoded).toHaveBeenCalled();
  });

  it('shows empty state when there are no codes yet', async () => {
    flowJson.mockResolvedValue({ interview_count: 0, codes: [] });
    render(<InterviewCodeCountsPanel projectId="proj-empty" />);
    await waitFor(() => {
      expect(screen.getByText(/No interview codes yet/i)).toBeInTheDocument();
    });
  });

  it('shows a plain sentence when the coding API returns FastAPI JSON', async () => {
    flowJson.mockRejectedValue(new Error('Not Found'));
    render(<InterviewCodeCountsPanel projectId="proj-missing" />);
    await waitFor(() => {
      expect(screen.getByText('Not Found')).toBeInTheDocument();
    });
    expect(screen.queryByText(/\{"detail"/)).not.toBeInTheDocument();
  });
});
