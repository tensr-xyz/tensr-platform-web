import {
  INTERVIEW_CODE_POLL_MS,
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

  it('default poll interval is 3–5 seconds (not ~1/s)', () => {
    expect(INTERVIEW_CODE_POLL_MS).toBeGreaterThanOrEqual(3000);
    expect(INTERVIEW_CODE_POLL_MS).toBeLessThanOrEqual(5000);
  });

  it('progress line prefers n of N interviews coded across three shapes', () => {
    expect(
      interviewCodeJobProgressLine({
        message: 'Coding interviews with the shared frame',
        steps_done: 3,
        steps_total: 12,
      })
    ).toBe('3 of 12 interviews coded');
    expect(interviewCodeJobProgressLine({ steps_done: 0, steps_total: 12 })).toBe(
      '0 of 12 interviews coded'
    );
    expect(interviewCodeJobProgressLine({ steps_done: 12, steps_total: 12 })).toBe(
      '12 of 12 interviews coded'
    );
  });

  it('polls until complete then fetches include=result', async () => {
    flowJson
      .mockResolvedValueOnce({
        status: 'pending',
        job_id: 'job-1',
        steps_done: 0,
        steps_total: 12,
      })
      .mockResolvedValueOnce({
        status: 'running',
        job_id: 'job-1',
        steps_done: 4,
        steps_total: 12,
      })
      .mockResolvedValueOnce({
        status: 'complete',
        job_id: 'job-1',
        steps_done: 12,
        steps_total: 12,
        has_result: true,
      })
      .mockResolvedValueOnce({
        status: 'complete',
        job_id: 'job-1',
        result: {
          ok: true,
          interview_count: 12,
          respondent_variables: { dataset_id: 'ds-1', activated: false },
        },
      });

    const lines: string[] = [];
    const out = await runCodeWithFrameAndWait('proj-a', {
      onProgress: m => lines.push(m),
      pollIntervalMs: 1,
      pollAttempts: 10,
    });
    expect(out).toEqual({
      ok: true,
      interview_count: 12,
      respondent_variables: { dataset_id: 'ds-1', activated: false },
    });
    expect(flowJson).toHaveBeenCalledWith(
      '/api/projects/proj-a/interviews/code-with-frame',
      expect.objectContaining({ method: 'POST' })
    );
    expect(flowJson).toHaveBeenCalledWith(
      '/api/projects/proj-a/interviews/code-with-frame/jobs/job-1'
    );
    expect(flowJson).toHaveBeenCalledWith(
      '/api/projects/proj-a/interviews/code-with-frame/jobs/job-1?include=result'
    );
    expect(lines.some(line => /of 12 interviews coded/i.test(line))).toBe(true);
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
      .mockResolvedValueOnce({
        status: 'pending',
        message: 'Starting interview coding',
        steps_done: 0,
        steps_total: 3,
      })
      .mockResolvedValueOnce({ status: 'running', steps_done: 1, steps_total: 3 })
      .mockResolvedValueOnce({ status: 'complete', steps_done: 3, steps_total: 3 })
      .mockResolvedValueOnce({ status: 'complete', result: { ok: true } });
    const job = await waitForInterviewCodeWithFrameJob('proj-c', 'job-x', {
      intervalMs: 1,
      attempts: 5,
    });
    expect(job?.status).toBe('complete');
    expect(job?.result).toEqual({ ok: true });
  });

  it('treats Complete (any case) as terminal and loads result', async () => {
    flowJson
      .mockResolvedValueOnce({ status: 'Complete', steps_done: 2, steps_total: 2 })
      .mockResolvedValueOnce({
        status: 'complete',
        result: { ok: true, interview_count: 2 },
      });
    const job = await waitForInterviewCodeWithFrameJob('proj-case', 'job-case', {
      intervalMs: 1,
      attempts: 3,
    });
    expect(job?.result).toEqual({ ok: true, interview_count: 2 });
  });

  it('follow-up fetches Use-newer vars when complete lands before materialize', async () => {
    flowJson
      .mockResolvedValueOnce({
        status: 'pending',
        job_id: 'job-vars',
        steps_done: 0,
        steps_total: 3,
      })
      .mockResolvedValueOnce({
        status: 'complete',
        job_id: 'job-vars',
        steps_done: 3,
        steps_total: 3,
        has_result: true,
      })
      .mockResolvedValueOnce({
        status: 'complete',
        result: {
          ok: true,
          interview_count: 3,
          codes: [{ label: 'Speed / queue', person_count: 1, also_in_interviews: '1 of 3' }],
        },
      })
      .mockResolvedValueOnce({
        status: 'complete',
        result: {
          ok: true,
          interview_count: 3,
          codes: [{ label: 'Speed / queue', person_count: 1, also_in_interviews: '1 of 3' }],
          respondent_variables: {
            dataset_id: 'ds-ready',
            activated: false,
            message: 'Interview code variables are ready.',
          },
        },
      });

    const out = await runCodeWithFrameAndWait('proj-vars', {
      pollIntervalMs: 1,
      pollAttempts: 10,
    });
    expect(out.codes).toEqual([
      { label: 'Speed / queue', person_count: 1, also_in_interviews: '1 of 3' },
    ]);
    expect(out.respondent_variables).toEqual({
      dataset_id: 'ds-ready',
      activated: false,
      message: 'Interview code variables are ready.',
    });
    expect(flowJson).toHaveBeenCalledWith(
      '/api/projects/proj-vars/interviews/code-with-frame/jobs/job-vars?include=result'
    );
  });
});
