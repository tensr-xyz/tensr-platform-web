import {
  interviewCodeJobProgressLine,
  runCodeWithFrameAndWait,
  waitForInterviewCodeWithFrameJob,
} from './interview-code-with-frame-job';

const flowJson = jest.fn();

jest.mock('@/lib/flow-api', () => ({
  flowJson: (...args: unknown[]) => flowJson(...args),
}));

describe('interview-code-with-frame-job (TEN-303 C8)', () => {
  beforeEach(() => {
    flowJson.mockReset();
  });

  it('progress line prefers the job message', () => {
    expect(
      interviewCodeJobProgressLine({ message: 'Coding interviews with the shared frame' })
    ).toBe('Coding interviews with the shared frame');
    expect(interviewCodeJobProgressLine({ steps_done: 0, steps_total: 1 })).toMatch(
      /Coding interviews/
    );
  });

  it('polls until the job is complete then returns the result', async () => {
    flowJson
      .mockResolvedValueOnce({ status: 'pending', job_id: 'job-1', message: 'Starting' })
      .mockResolvedValueOnce({ status: 'running', job_id: 'job-1', message: 'Coding…' })
      .mockResolvedValueOnce({
        status: 'complete',
        job_id: 'job-1',
        result: { ok: true, interview_count: 12 },
      });

    const lines: string[] = [];
    const out = await runCodeWithFrameAndWait('proj-a', {
      onProgress: m => lines.push(m),
      pollIntervalMs: 1,
      pollAttempts: 10,
    });
    expect(out).toEqual({ ok: true, interview_count: 12 });
    expect(flowJson).toHaveBeenCalledWith(
      '/api/projects/proj-a/interviews/code-with-frame',
      expect.objectContaining({ method: 'POST' })
    );
    expect(flowJson).toHaveBeenCalledWith(
      '/api/projects/proj-a/interviews/code-with-frame/jobs/job-1'
    );
    expect(lines.some(line => /Starting|Coding/i.test(line))).toBe(true);
  });

  it('inline 200 response skips polling', async () => {
    flowJson.mockResolvedValueOnce({ ok: true, interview_count: 3, status: 'complete' });
    const out = await runCodeWithFrameAndWait('proj-inline');
    expect(out).toEqual({ ok: true, interview_count: 3, status: 'complete' });
    expect(flowJson).toHaveBeenCalledTimes(1);
  });

  it('failed job surfaces a plain error', async () => {
    flowJson
      .mockResolvedValueOnce({ status: 'pending', job_id: 'job-fail' })
      .mockResolvedValueOnce({
        status: 'failed',
        job_id: 'job-fail',
        error: 'Lock a shared codeframe before coding interviews.',
      });
    await expect(
      runCodeWithFrameAndWait('proj-b', { pollIntervalMs: 1, pollAttempts: 5 })
    ).rejects.toThrow(/Lock a shared codeframe/i);
  });

  it('waitFor stops on complete across three progress shapes', async () => {
    flowJson
      .mockResolvedValueOnce({ status: 'pending', message: 'Starting interview coding' })
      .mockResolvedValueOnce({ status: 'running', steps_done: 0, steps_total: 1 })
      .mockResolvedValueOnce({ status: 'complete', result: { ok: true } });
    const job = await waitForInterviewCodeWithFrameJob('proj-c', 'job-x', {
      intervalMs: 1,
      attempts: 5,
    });
    expect(job?.status).toBe('complete');
  });
});
