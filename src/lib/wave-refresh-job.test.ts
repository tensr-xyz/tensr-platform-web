/** TEN-296 C3: wave refresh polls when the gateway returns a pending job. */

import { runWaveDeckRefresh } from '@/lib/wave-refresh-job';

jest.mock('@/lib/flow-api', () => ({
  flowJson: jest.fn(),
}));

jest.mock('@/lib/office-deck-job', () => ({
  fetchOfficeDeckJob: jest.fn(),
  waitForOfficeDeckJob: jest.fn(),
}));

import { flowJson } from '@/lib/flow-api';
import { fetchOfficeDeckJob, waitForOfficeDeckJob } from '@/lib/office-deck-job';

const mockedFlowJson = flowJson as jest.MockedFunction<typeof flowJson>;
const mockedWait = waitForOfficeDeckJob as jest.MockedFunction<typeof waitForOfficeDeckJob>;
const mockedFetch = fetchOfficeDeckJob as jest.MockedFunction<typeof fetchOfficeDeckJob>;

describe('runWaveDeckRefresh (TEN-296 C3)', () => {
  beforeEach(() => {
    mockedFlowJson.mockReset();
    mockedWait.mockReset();
    mockedFetch.mockReset();
  });

  it.each([
    {
      shape: 'sync reply already has the child tip',
      created: { dataset_id: 'child-1', wave_adopted: true, movers: [{ label: 'A' }] },
      expectChild: 'child-1',
      polls: false,
    },
    {
      shape: 'gateway 202 pending then complete via poll',
      created: { status: 'pending', job_id: 'job-wave', message: 'Updating with the new wave' },
      job: {
        job_id: 'job-wave',
        dataset_id: 'parent-1',
        status: 'complete',
        message: 'Wave update complete',
        result: {
          dataset_id: 'child-2',
          wave_adopted: true,
          movers: [{ label: 'Satisfaction', delta_pp: 1.2 }],
          unmatched: [],
        },
      },
      expectChild: 'child-2',
      polls: true,
    },
    {
      shape: 'pending without status field still polls on job_id',
      created: { job_id: 'job-b' },
      job: {
        job_id: 'job-b',
        dataset_id: 'parent-1',
        status: 'complete',
        result: { dataset_id: 'child-3', wave_adopted: true },
      },
      expectChild: 'child-3',
      polls: true,
    },
  ])('$shape', async ({ created, job, expectChild, polls }) => {
    mockedFlowJson.mockResolvedValueOnce(created as never);
    if (job) {
      mockedWait.mockResolvedValueOnce(job as never);
    }
    const onProgress = jest.fn();
    const out = await runWaveDeckRefresh(
      'parent-1',
      { wave_dataset_id: 'wave-1', spec_ids: ['t1'] },
      { onProgress }
    );
    expect(mockedFlowJson).toHaveBeenCalledWith(
      '/datasets/parent-1/export/deck/refresh',
      expect.objectContaining({ method: 'POST' })
    );
    expect(out.dataset_id).toBe(expectChild);
    if (polls) {
      expect(mockedWait).toHaveBeenCalledWith('parent-1', expect.any(String), expect.any(Object));
    } else {
      expect(mockedWait).not.toHaveBeenCalled();
    }
  });

  it('surfaces a failed worker job as an error', async () => {
    mockedFlowJson.mockResolvedValueOnce({ status: 'pending', job_id: 'job-fail' } as never);
    mockedWait.mockResolvedValueOnce({
      job_id: 'job-fail',
      dataset_id: 'parent-1',
      status: 'failed',
      error: 'The wave update failed.',
      message: 'The wave update failed.',
    } as never);
    await expect(runWaveDeckRefresh('parent-1', { wave_dataset_id: 'wave-1' })).rejects.toThrow(
      /wave update failed/i
    );
  });

  it.each([
    {
      shape: 'resume a finished job without re-queueing',
      resumeJobId: 'job-done',
      created: {
        dataset_id: 'child-resume',
        wave_adopted: true,
        job_id: 'job-done',
        movers: [{ label: 'Trust' }],
      },
      polls: false,
      expectChild: 'child-resume',
    },
    {
      shape: 'resume a still-pending job and poll it',
      resumeJobId: 'job-live',
      created: { status: 'pending', job_id: 'job-live', message: 'Updating with the new wave' },
      job: {
        job_id: 'job-live',
        dataset_id: 'parent-1',
        status: 'complete',
        result: { dataset_id: 'child-live', wave_adopted: true, movers: [] },
      },
      polls: true,
      expectChild: 'child-live',
    },
    {
      shape: 'timeout keeps the job id on the error for a later retry',
      resumeJobId: 'job-slow',
      created: { status: 'pending', job_id: 'job-slow' },
      job: null,
      polls: true,
      expectChild: '',
      expectTimeout: true,
    },
  ])('$shape', async ({ resumeJobId, created, job, polls, expectChild, expectTimeout }) => {
    mockedFlowJson.mockResolvedValueOnce(created as never);
    if (polls) {
      mockedWait.mockResolvedValueOnce((job || null) as never);
      if (!job) mockedFetch.mockResolvedValueOnce(null as never);
    }
    if (expectTimeout) {
      await expect(
        runWaveDeckRefresh('parent-1', { wave_dataset_id: 'wave-1' }, { resumeJobId })
      ).rejects.toMatchObject({ message: expect.stringMatching(/timed out/i), jobId: resumeJobId });
      expect(mockedFlowJson.mock.calls[0][1]).toEqual(
        expect.objectContaining({
          body: expect.stringContaining(`"job_id":"${resumeJobId}"`),
        })
      );
      return;
    }
    const out = await runWaveDeckRefresh(
      'parent-1',
      { wave_dataset_id: 'wave-1' },
      { resumeJobId }
    );
    expect(out.dataset_id).toBe(expectChild);
    expect(String(out.job_id || '')).toBe(resumeJobId);
    expect(mockedFlowJson.mock.calls[0][1]).toEqual(
      expect.objectContaining({
        body: expect.stringContaining(`"job_id":"${resumeJobId}"`),
      })
    );
    if (polls) {
      expect(mockedWait).toHaveBeenCalled();
    } else {
      expect(mockedWait).not.toHaveBeenCalled();
    }
  });
});
