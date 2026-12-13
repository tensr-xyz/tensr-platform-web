import { readFileSync } from 'node:fs';
import { join } from 'node:path';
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

  it('styles count numbers with a readable muted ink, not the canvas --muted tint', () => {
    // Fails if (C8 panel / C11): "4 of 12" uses var(--muted) which is #f6f6f3.
    const css = readFileSync(join(__dirname, 'interview-code-counts-panel.css'), 'utf8');
    const nRule = css.match(/\.interview-code-counts-n\s*\{[^}]+\}/);
    expect(nRule?.[0] || '').toMatch(/--color-muted|#6a6b66/);
    expect(nRule?.[0] || '').not.toMatch(/var\(--muted[,)\s]/);
    expect(css).toMatch(/z-index:\s*2/);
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
        opts?.onProgress?.('4 of 12 interviews coded');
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
        /4 of 12 interviews coded/i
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

  it('leaves Coding… at 12 of 12 and shows the job result counts, not the prior run', async () => {
    // Fails if (C8): at 12 of 12 the panel stays on Coding… or keeps old counts.
    flowJson.mockResolvedValue({
      interview_count: 12,
      codes: [
        { label: 'Taste / consistency', person_count: 4, also_in_interviews: '4 of 12' },
        { label: 'Speed / queue', person_count: 1, also_in_interviews: '1 of 12' },
      ],
    });
    let resolveCoding: (value: Record<string, unknown>) => void = () => undefined;
    runCodeWithFrameAndWait.mockImplementation(
      (_projectId: string, opts?: { onProgress?: (m: string) => void }) => {
        opts?.onProgress?.('12 of 12 interviews coded');
        return new Promise(resolve => {
          resolveCoding = resolve;
        });
      }
    );

    render(<InterviewCodeCountsPanel projectId="proj-refresh" />);
    await waitFor(() => {
      expect(screen.getByText('4 of 12')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Code with project frame/i }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Coding…/i })).toBeDisabled();
      expect(screen.getByTestId('interview-code-progress')).toHaveTextContent(
        /12 of 12 interviews coded/i
      );
    });

    flowJson.mockResolvedValueOnce({
      interview_count: 12,
      codes: [
        { label: 'Trust / freshness', person_count: 3, also_in_interviews: '3 of 12' },
        { label: 'Promotions / loyalty', person_count: 2, also_in_interviews: '2 of 12' },
        { label: 'Speed / queue', person_count: 3, also_in_interviews: '3 of 12' },
      ],
    });
    resolveCoding({
      ok: true,
      interview_count: 12,
      codes: [
        { label: 'Trust / freshness', person_count: 3, also_in_interviews: '3 of 12' },
        { label: 'Promotions / loyalty', person_count: 2, also_in_interviews: '2 of 12' },
        { label: 'Speed / queue', person_count: 3, also_in_interviews: '3 of 12' },
      ],
    });

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Code with project frame/i })).toBeEnabled();
    });
    expect(screen.getByText('Trust / freshness')).toBeInTheDocument();
    expect(screen.getByText('Promotions / loyalty')).toBeInTheDocument();
    expect(screen.getAllByText('3 of 12').length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText('Taste / consistency')).not.toBeInTheDocument();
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

  it.each([
    {
      dataset_id: 'ds-vars-a',
      message:
        'Interview code variables are ready. Switch to them when you want Tables and Themes to use that file.',
    },
    {
      dataset_id: 'ds-vars-b',
      message: 'Interview code variables are ready. Switch when you want Tables to use them.',
    },
    { dataset_id: 'ds-vars-c', message: undefined },
  ])(
    'after coding shows Use newer and confirms before switching ($dataset_id)',
    async ({ dataset_id, message }) => {
      flowJson
        .mockResolvedValueOnce({ interview_count: 1, codes: [] })
        .mockResolvedValueOnce({
          interview_count: 1,
          codes: [{ label: 'Trust', person_count: 1, also_in_interviews: '1 of 1' }],
        })
        .mockResolvedValueOnce({});
      runCodeWithFrameAndWait.mockResolvedValue({
        ok: true,
        interview_count: 1,
        respondent_variables: {
          ok: true,
          activated: false,
          dataset_id,
          message,
        },
      });
      const onUseNewer = jest.fn();
      render(<InterviewCodeCountsPanel projectId="proj-switch" onUseNewer={onUseNewer} />);
      await waitFor(() => {
        expect(
          screen.getByRole('button', { name: /Code with project frame/i })
        ).toBeInTheDocument();
      });
      fireEvent.click(screen.getByRole('button', { name: /Code with project frame/i }));
      await waitFor(() => {
        expect(screen.getByTestId('interview-code-vars-ready')).toBeInTheDocument();
      });
      expect(onUseNewer).not.toHaveBeenCalled();
      fireEvent.click(screen.getByRole('button', { name: /^Use newer$/i }));
      expect(onUseNewer).not.toHaveBeenCalled();
      fireEvent.click(screen.getByRole('button', { name: /Switch to newer/i }));
      expect(onUseNewer).toHaveBeenCalledWith(dataset_id);
    }
  );

  it('does not offer Use newer when coding activated nothing', async () => {
    flowJson.mockResolvedValue({ interview_count: 0, codes: [] });
    runCodeWithFrameAndWait.mockResolvedValue({
      ok: true,
      interview_count: 2,
      respondent_variables: { ok: true, activated: true, dataset_id: 'ds-already' },
    });
    render(<InterviewCodeCountsPanel projectId="proj-active" />);
    fireEvent.click(screen.getByRole('button', { name: /Code with project frame/i }));
    await waitFor(() => {
      expect(runCodeWithFrameAndWait).toHaveBeenCalled();
    });
    expect(screen.queryByTestId('interview-code-vars-ready')).not.toBeInTheDocument();
  });
});
