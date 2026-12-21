import { downloadJobFile, pollDatasetJob, startDatasetJob } from '@/lib/dataset-job';

jest.mock('@/lib/flow-api', () => ({ flowJson: jest.fn() }));

import { flowJson } from '@/lib/flow-api';

const mockedFlowJson = flowJson as jest.MockedFunction<typeof flowJson>;

describe('dataset job path', () => {
  beforeEach(() => {
    mockedFlowJson.mockReset();
  });

  it('polls until the job is done and reports progress', async () => {
    mockedFlowJson
      .mockResolvedValueOnce({ job_id: 'j1', status: 'pending' })
      .mockResolvedValueOnce({ job_id: 'j1', status: 'running', message: 'Writing the file' })
      .mockResolvedValueOnce({
        job_id: 'j1',
        status: 'done',
        download_url: 'https://files.example/out.xlsx',
        filename: 'wave.xlsx',
      });
    const progress: string[] = [];
    const job = await startDatasetJob(
      'd1',
      '/datasets/d1/export',
      { format: 'xlsx' },
      {
        intervalMs: 0,
        onProgress: next => progress.push(String(next.message || next.status || '')),
      }
    );
    expect(job.status).toBe('done');
    expect(job.download_url).toBe('https://files.example/out.xlsx');
    expect(progress).toContain('Writing the file');
    expect(mockedFlowJson.mock.calls[0][0]).toBe('/datasets/d1/export');
    expect(mockedFlowJson.mock.calls[1][0]).toBe('/datasets/d1/jobs/j1');
  });

  it('stops polling when the job failed', async () => {
    mockedFlowJson.mockResolvedValueOnce({
      job_id: 'j2',
      status: 'failed',
      error: 'The workbook has no tables.',
    });
    await expect(
      pollDatasetJob('d1', { job_id: 'j2', status: 'pending' }, { intervalMs: 0, attempts: 3 })
    ).rejects.toThrow('The workbook has no tables.');
    expect(mockedFlowJson).toHaveBeenCalledTimes(1);
  });

  it('refuses a start response that is not a job', async () => {
    mockedFlowJson.mockResolvedValueOnce({ status: 'ok' });
    await expect(startDatasetJob('d1', '/datasets/d1/table-check', {})).rejects.toThrow(
      'The job did not start.'
    );
  });

  it('downloads from the presigned URL', async () => {
    const blob = new Blob(['file']);
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      blob: async () => blob,
    }) as unknown as typeof fetch;
    const create = jest.fn(() => 'blob:file');
    const revoke = jest.fn();
    URL.createObjectURL = create;
    URL.revokeObjectURL = revoke;
    await downloadJobFile(
      { download_url: 'https://files.example/out.csv', filename: 'wave.csv' },
      'wave.csv'
    );
    expect(global.fetch).toHaveBeenCalledWith('https://files.example/out.csv');
  });
});
