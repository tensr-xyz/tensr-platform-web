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
});
