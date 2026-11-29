import {
  bannerBookProgressLine,
  exportBannerBookAndDownload,
  waitForBannerBookJob,
} from '@/lib/banner-book-job';

const flowJson = jest.fn();
const downloadExport = jest.fn(async () => undefined);

jest.mock('@/lib/flow-api', () => ({
  flowJson: (...args: unknown[]) => flowJson(...args),
}));

jest.mock('@/components/flow/survey-screens', () => ({
  downloadExport: (...args: unknown[]) => downloadExport(...args),
}));

describe('bannerBookProgressLine', () => {
  it('prefers the job message, then table counts, then a default', () => {
    expect(bannerBookProgressLine({ message: 'Building tables 2 of 12' })).toBe(
      'Building tables 2 of 12'
    );
    expect(bannerBookProgressLine({ tables_done: 3, tables_total: 12 })).toBe(
      'Building tables 4 of 12'
    );
    expect(bannerBookProgressLine({})).toBe('Preparing the banner book');
  });
});

describe('waitForBannerBookJob', () => {
  beforeEach(() => {
    flowJson.mockReset();
  });

  it('returns when the job leaves pending/running', async () => {
    flowJson
      .mockResolvedValueOnce({ status: 'running', message: 'Building tables 1 of 3' })
      .mockResolvedValueOnce({
        status: 'complete',
        export_id: 'exp-1',
        message: 'Banner book ready',
      });
    const job = await waitForBannerBookJob('ds-1', 'book-1', 'job-1', {
      intervalMs: 1,
      attempts: 5,
    });
    expect(job?.status).toBe('complete');
    expect(job?.export_id).toBe('exp-1');
  });
});

describe('exportBannerBookAndDownload', () => {
  beforeEach(() => {
    flowJson.mockReset();
    downloadExport.mockClear();
  });

  it('downloads immediately when the export is already complete', async () => {
    flowJson.mockResolvedValueOnce({
      status: 'complete',
      export_id: 'exp-ready',
      filename: 'study-banner-book.xlsx',
    });
    const progress: string[] = [];
    await exportBannerBookAndDownload(
      'ds-1',
      'book-1',
      'study',
      { target_dataset_id: 'ds-1', mapping: {} },
      { onProgress: line => progress.push(line) }
    );
    expect(downloadExport).toHaveBeenCalledWith('/exports/exp-ready', 'study-banner-book.xlsx');
    expect(progress[0]).toBe('Preparing the banner book');
  });

  it('polls a pending job then downloads the finished export', async () => {
    flowJson
      .mockResolvedValueOnce({
        status: 'pending',
        job_id: 'job-1',
        message: 'Preparing the banner book',
        tables_total: 12,
      })
      .mockResolvedValueOnce({
        status: 'running',
        job_id: 'job-1',
        message: 'Building tables 4 of 12',
        tables_done: 4,
        tables_total: 12,
      })
      .mockResolvedValueOnce({
        status: 'complete',
        job_id: 'job-1',
        export_id: 'exp-done',
        filename: 'wide-banner-book.xlsx',
        tables_done: 12,
        tables_total: 12,
      });
    const progress: string[] = [];
    await exportBannerBookAndDownload(
      'ds-wide',
      'book-12',
      'wide',
      { target_dataset_id: 'ds-wide', mapping: {} },
      { onProgress: line => progress.push(line) }
    );
    expect(downloadExport).toHaveBeenCalledWith('/exports/exp-done', 'wide-banner-book.xlsx');
    expect(progress.some(line => /4 of 12/.test(line))).toBe(true);
  });

  it('throws a clear timeout when the job stays pending', async () => {
    flowJson.mockImplementation(async () => ({
      status: 'pending',
      job_id: 'job-stuck',
      message: 'Preparing the banner book',
    }));
    await expect(
      exportBannerBookAndDownload(
        'ds-1',
        'book-1',
        'study',
        { target_dataset_id: 'ds-1', mapping: {} },
        { pollIntervalMs: 1, pollAttempts: 2 }
      )
    ).rejects.toThrow(/timed out/i);
    expect(downloadExport).not.toHaveBeenCalled();
  });

  it('surfaces a failed job error for three failure shapes', async () => {
    const failures = [
      { error: 'Building the banner book failed. Try fewer tables, or export again.' },
      { message: 'Could not start the banner book export worker. Try again in a moment.' },
      { error: '', message: 'Building the banner book failed.' },
    ];
    for (const failure of failures) {
      flowJson.mockReset();
      downloadExport.mockClear();
      flowJson
        .mockResolvedValueOnce({
          status: 'pending',
          job_id: 'job-fail',
          message: 'Preparing the banner book',
        })
        .mockResolvedValueOnce({
          status: 'failed',
          job_id: 'job-fail',
          ...failure,
        });
      await expect(
        exportBannerBookAndDownload('ds-1', 'book-1', 'study', {
          target_dataset_id: 'ds-1',
          mapping: {},
        })
      ).rejects.toThrow(/failed|worker/i);
      expect(downloadExport).not.toHaveBeenCalled();
    }
  });
});
