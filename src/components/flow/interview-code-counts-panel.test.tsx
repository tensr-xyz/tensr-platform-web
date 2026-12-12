import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { InterviewCodeCountsPanel } from './interview-code-counts-panel';

const flowJson = jest.fn();
const runCodeWithFrameAndWait = jest.fn();

jest.mock('@/lib/flow-api', () => ({
  flowJson: (...args: unknown[]) => flowJson(...args),
}));

jest.mock('./interview-code-with-frame-job', () => ({
  runCodeWithFrameAndWait: (...args: unknown[]) => runCodeWithFrameAndWait(...args),
}));

describe('InterviewCodeCountsPanel (3c / TEN-303 C8)', () => {
  beforeEach(() => {
    flowJson.mockReset();
    runCodeWithFrameAndWait.mockReset();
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
      .mockResolvedValueOnce({
        interview_count: 2,
        codes: [{ label: 'Speed / queue', person_count: 2, also_in_interviews: '2 of 2' }],
      });
    runCodeWithFrameAndWait.mockImplementation(
      async (_projectId: string, opts?: { onProgress?: (m: string) => void }) => {
        opts?.onProgress?.('Coding interviews with the shared frame');
        return { ok: true, interview_count: 2 };
      }
    );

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
    expect(runCodeWithFrameAndWait).toHaveBeenCalledWith(
      'proj-9',
      expect.objectContaining({ onProgress: expect.any(Function) })
    );
    expect(onCoded).toHaveBeenCalled();
  });

  it('shows progress while a background coding job runs', async () => {
    flowJson.mockResolvedValue({ interview_count: 0, codes: [] });
    let resolveCoding: (value: Record<string, unknown>) => void = () => undefined;
    runCodeWithFrameAndWait.mockImplementation(
      (_projectId: string, opts?: { onProgress?: (m: string) => void }) => {
        opts?.onProgress?.('Coding interviews with the shared frame');
        return new Promise(resolve => {
          resolveCoding = resolve;
        });
      }
    );

    render(<InterviewCodeCountsPanel projectId="proj-job" />);
    await waitFor(() => {
      expect(screen.getByText(/No interview codes yet/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Code with project frame/i }));
    await waitFor(() => {
      expect(screen.getByTestId('interview-code-progress')).toHaveTextContent(
        /Coding interviews with the shared frame/i
      );
    });
    expect(screen.getByRole('button', { name: /Coding…/i })).toBeDisabled();

    flowJson.mockResolvedValueOnce({
      interview_count: 12,
      codes: [{ label: 'Value / price', person_count: 4, also_in_interviews: '4 of 12' }],
    });
    resolveCoding({ ok: true, interview_count: 12 });
    await waitFor(() => {
      expect(screen.getByText('4 of 12')).toBeInTheDocument();
    });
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
