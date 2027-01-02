import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  InterviewCodeCountsPanel,
  type InterviewCodeCountsPayload,
} from './interview-code-counts-panel';

const flowJson = jest.fn();
const runCodeWithFrameAndWait = jest.fn();

jest.mock('@/lib/flow-api', () => ({
  flowJson: (...args: unknown[]) => flowJson(...args),
}));

jest.mock('./interview-code-with-frame-job', () => ({
  runCodeWithFrameAndWait: (...args: unknown[]) => runCodeWithFrameAndWait(...args),
}));

function mockApi(counts: InterviewCodeCountsPayload, locked: unknown = { version: 1 }) {
  flowJson.mockImplementation((url: string) => {
    if (String(url).includes('/frame-versions')) return Promise.resolve({ locked });
    return Promise.resolve(counts);
  });
}

describe('InterviewCodeCountsPanel (3c / TEN-303 C8)', () => {
  beforeEach(() => {
    flowJson.mockReset();
    runCodeWithFrameAndWait.mockReset();
    mockApi({ interview_count: 0, codes: [] });
  });

  it('lists person-once counts as Also in interviews x of N', async () => {
    mockApi({
      interview_count: 12,
      codes: [
        { label: 'Bill trust', person_count: 4, also_in_interviews: '4 of 12' },
        { label: 'Price', person_count: 3, also_in_interviews: '3 of 12' },
      ],
    });
    render(<InterviewCodeCountsPanel projectId="proj-1" />);
    expect(await screen.findByText('Bill trust')).toBeInTheDocument();
    expect(screen.getByText('4 of 12')).toBeInTheDocument();
    expect(screen.getByText('3 of 12')).toBeInTheDocument();
    expect(screen.getByText(/12 interviews · person once per code/i)).toBeInTheDocument();
    expect(flowJson).toHaveBeenCalledWith('/api/projects/proj-1/interview-code-counts');
  });

  it('styles count numbers with a readable muted ink, not the canvas --muted tint', () => {
    const css = readFileSync(join(__dirname, 'interview-code-counts-panel.css'), 'utf8');
    const nRule = css.match(/\.interview-code-counts-n\s*\{[^}]+\}/);
    expect(nRule?.[0] || '').toMatch(/--color-muted|#6a6b66/);
    expect(nRule?.[0] || '').not.toMatch(/var\(--muted[,)\s]/);
    expect(css).toMatch(/z-index:\s*2/);
  });

  it('codes with the project frame on click and refreshes counts', async () => {
    let coded = false;
    flowJson.mockImplementation((url: string) => {
      if (String(url).includes('/frame-versions'))
        return Promise.resolve({ locked: { version: 1 } });
      return Promise.resolve({
        interview_count: 2,
        codes: [
          {
            label: 'Speed / queue',
            person_count: coded ? 2 : 1,
            also_in_interviews: coded ? '2 of 2' : '1 of 2',
          },
        ],
      });
    });
    runCodeWithFrameAndWait.mockImplementation(async () => {
      coded = true;
      return { ok: true, interview_count: 2 };
    });
    const onCoded = jest.fn();
    render(<InterviewCodeCountsPanel projectId="proj-9" onCoded={onCoded} />);
    expect(await screen.findByText('1 of 2')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Code with project frame/i }));
    expect(await screen.findByText('2 of 2')).toBeInTheDocument();
    expect(onCoded).toHaveBeenCalled();
  });

  it('shows progress while a background coding job runs', async () => {
    let coded = false;
    let resolveCoding: (value: Record<string, unknown>) => void = () => undefined;
    flowJson.mockImplementation((url: string) => {
      if (String(url).includes('/frame-versions'))
        return Promise.resolve({ locked: { version: 1 } });
      if (coded) {
        return Promise.resolve({
          interview_count: 12,
          codes: [{ label: 'Value / price', person_count: 4, also_in_interviews: '4 of 12' }],
        });
      }
      return Promise.resolve({ interview_count: 0, codes: [] });
    });
    runCodeWithFrameAndWait.mockImplementation(
      (_projectId: string, opts?: { onProgress?: (m: string) => void }) => {
        opts?.onProgress?.('4 of 12 interviews coded');
        return new Promise(resolve => {
          resolveCoding = resolve;
        });
      }
    );
    render(<InterviewCodeCountsPanel projectId="proj-job" />);
    expect(await screen.findByText(/No interview codes yet/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Code with project frame/i }));
    expect(await screen.findByTestId('interview-code-progress')).toHaveTextContent(
      /4 of 12 interviews coded/i
    );
    coded = true;
    resolveCoding({ ok: true, interview_count: 12 });
    expect(await screen.findByText('4 of 12')).toBeInTheDocument();
  });

  it('leaves Coding… at 12 of 12 and shows the job result counts, not the prior run', async () => {
    let coded = false;
    let resolveCoding: (value: Record<string, unknown>) => void = () => undefined;
    flowJson.mockImplementation((url: string) => {
      if (String(url).includes('/frame-versions'))
        return Promise.resolve({ locked: { version: 1 } });
      if (coded) {
        return Promise.resolve({
          interview_count: 12,
          codes: [
            { label: 'Trust / freshness', person_count: 3, also_in_interviews: '3 of 12' },
            { label: 'Promotions / loyalty', person_count: 2, also_in_interviews: '2 of 12' },
            { label: 'Speed / queue', person_count: 3, also_in_interviews: '3 of 12' },
          ],
        });
      }
      return Promise.resolve({
        interview_count: 12,
        codes: [
          { label: 'Taste / consistency', person_count: 4, also_in_interviews: '4 of 12' },
          { label: 'Speed / queue', person_count: 1, also_in_interviews: '1 of 12' },
        ],
      });
    });
    runCodeWithFrameAndWait.mockImplementation(
      (_projectId: string, opts?: { onProgress?: (m: string) => void }) => {
        opts?.onProgress?.('12 of 12 interviews coded');
        return new Promise(resolve => {
          resolveCoding = resolve;
        });
      }
    );
    render(<InterviewCodeCountsPanel projectId="proj-refresh" />);
    expect(await screen.findByText('4 of 12')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Code with project frame/i }));
    expect(await screen.findByRole('button', { name: /Coding…/i })).toBeDisabled();
    coded = true;
    resolveCoding({
      ok: true,
      interview_count: 12,
      codes: [
        { label: 'Trust / freshness', person_count: 3, also_in_interviews: '3 of 12' },
        { label: 'Promotions / loyalty', person_count: 2, also_in_interviews: '2 of 12' },
        { label: 'Speed / queue', person_count: 3, also_in_interviews: '3 of 12' },
      ],
    });
    expect(await screen.findByText('Trust / freshness')).toBeInTheDocument();
    expect(screen.queryByText('Taste / consistency')).not.toBeInTheDocument();
  });

  it('shows empty state when there are no codes yet', async () => {
    render(<InterviewCodeCountsPanel projectId="proj-empty" />);
    expect(await screen.findByText(/No interview codes yet/i)).toBeInTheDocument();
  });

  it('shows a plain sentence when the coding API returns FastAPI JSON', async () => {
    flowJson.mockRejectedValue(new Error('Not Found'));
    render(<InterviewCodeCountsPanel projectId="proj-missing" />);
    expect(await screen.findByText('Not Found')).toBeInTheDocument();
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
      runCodeWithFrameAndWait.mockResolvedValue({
        ok: true,
        interview_count: 1,
        respondent_variables: { ok: true, activated: false, dataset_id, message },
      });
      const onUseNewer = jest.fn();
      render(<InterviewCodeCountsPanel projectId="proj-switch" onUseNewer={onUseNewer} />);
      fireEvent.click(await screen.findByRole('button', { name: /Code with project frame/i }));
      expect(await screen.findByTestId('interview-code-vars-ready')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: /^Use newer$/i }));
      expect(onUseNewer).not.toHaveBeenCalled();
      fireEvent.click(screen.getByRole('button', { name: /Switch to newer/i }));
      expect(onUseNewer).toHaveBeenCalledWith(dataset_id);
    }
  );

  it('does not offer Use newer when coding activated nothing', async () => {
    runCodeWithFrameAndWait.mockResolvedValue({
      ok: true,
      interview_count: 2,
      respondent_variables: { ok: true, activated: true, dataset_id: 'ds-already' },
    });
    render(<InterviewCodeCountsPanel projectId="proj-active" />);
    fireEvent.click(await screen.findByRole('button', { name: /Code with project frame/i }));
    await waitFor(() => expect(runCodeWithFrameAndWait).toHaveBeenCalled());
    expect(screen.queryByTestId('interview-code-vars-ready')).not.toBeInTheDocument();
  });

  it('shows loading before counts arrive', async () => {
    let resolveCounts: (value: InterviewCodeCountsPayload) => void = () => undefined;
    flowJson.mockImplementation((url: string) => {
      if (String(url).includes('/frame-versions'))
        return Promise.resolve({ locked: { version: 1 } });
      return new Promise(resolve => {
        resolveCounts = resolve;
      });
    });
    render(<InterviewCodeCountsPanel projectId="proj-load" />);
    expect(screen.getByTestId('interview-code-counts-loading')).toHaveTextContent(
      /Loading interview codes/i
    );
    expect(screen.queryByText(/No interview codes yet/i)).not.toBeInTheDocument();
    resolveCounts({ interview_count: 0, codes: [] });
    expect(await screen.findByText(/No interview codes yet/i)).toBeInTheDocument();
  });

  it('says how to lock a shared frame when none is locked', async () => {
    mockApi({ interview_count: 2, codes: [] }, null);
    render(<InterviewCodeCountsPanel projectId="proj-lock" />);
    expect(await screen.findByTestId('interview-code-lock-hint')).toHaveTextContent(
      /Lock a shared frame in Coding history/i
    );
  });

  it('offers merge and the code frame from Interviews', async () => {
    mockApi({
      interview_count: 12,
      codes: [
        { label: 'Bill trust', person_count: 4, also_in_interviews: '4 of 12' },
        { label: 'Price', person_count: 3, also_in_interviews: '3 of 12' },
      ],
    });
    render(<InterviewCodeCountsPanel projectId="proj-1" datasetId="ds-1" />);
    expect(await screen.findByTestId('interview-merge-codes')).toBeInTheDocument();
    expect(screen.getByTestId('interview-edit-code-frame')).toBeInTheDocument();
  });
});
