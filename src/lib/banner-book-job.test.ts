import {
  bannerBookProgressLine,
  bannerBookReadyLine,
  exportBannerBookAndDownload,
  waitForBannerBookJob,
} from '@/lib/banner-book-job';

const flowJson = jest.fn();
const downloadJobFile = jest.fn(async () => undefined);

jest.mock('@/lib/flow-api', () => ({
  flowJson: (...args: unknown[]) => flowJson(...args),
}));

jest.mock('@/lib/dataset-job', () => ({
  ...jest.requireActual('@/lib/dataset-job'),
  downloadJobFile: (...args: unknown[]) => downloadJobFile(...args),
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

describe('bannerBookReadyLine', () => {
  it('names the ready file or falls back to Download', () => {
    expect(bannerBookReadyLine('study-banner-book.xlsx')).toBe('Ready · study-banner-book.xlsx');
    expect(bannerBookReadyLine('')).toBe('Ready · Download');
    expect(bannerBookReadyLine(null)).toBe('Ready · Download');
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
    downloadJobFile.mockClear();
  });

  it('downloads immediately when the export is already complete', async () => {
    flowJson.mockResolvedValueOnce({
      status: 'complete',
      export_id: 'exp-ready',
      filename: 'study-banner-book.xlsx',
      download_url: 'https://files.example/study-banner-book.xlsx',
    });
    const progress: string[] = [];
    const ready = await exportBannerBookAndDownload(
      'ds-1',
      'book-1',
      'study',
      { target_dataset_id: 'ds-1', mapping: {} },
      { onProgress: line => progress.push(line) }
    );
    expect(downloadJobFile).toHaveBeenCalledWith(
      {
        download_url: 'https://files.example/study-banner-book.xlsx',
        filename: 'study-banner-book.xlsx',
      },
      'study-banner-book.xlsx'
    );
    expect(flowJson).toHaveBeenCalledWith(
      '/datasets/ds-1/banner-books/book-1/export.xlsx',
      expect.any(Object)
    );
    expect(progress[0]).toBe('Preparing the banner book');
    expect(progress.some(line => /Ready ·/.test(line))).toBe(true);
    expect(ready).toEqual({
      exportId: 'exp-ready',
      filename: 'study-banner-book.xlsx',
      downloadUrl: 'https://files.example/study-banner-book.xlsx',
    });
  });

  it.each([
    ['docx', 'plan-banner-book.docx'],
    ['pptx', 'plan-banner-book.pptx'],
    ['xlsx', 'plan-banner-book.xlsx'],
  ] as const)(
    'posts export.%s for Word/PowerPoint/Excel from the same book',
    async (format, filename) => {
      flowJson.mockResolvedValueOnce({
        status: 'complete',
        export_id: `exp-${format}`,
        filename,
        download_url: `https://files.example/${filename}`,
      });
      const ready = await exportBannerBookAndDownload(
        'ds-1',
        'book-1',
        'plan',
        { target_dataset_id: 'ds-1', mapping: {} },
        { format, download: false }
      );
      expect(flowJson).toHaveBeenCalledWith(
        `/datasets/ds-1/banner-books/book-1/export.${format}`,
        expect.any(Object)
      );
      expect(ready).toEqual({
        exportId: `exp-${format}`,
        filename,
        downloadUrl: `https://files.example/${filename}`,
      });
    }
  );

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
        download_url: 'https://files.example/wide-banner-book.xlsx',
        tables_done: 12,
        tables_total: 12,
      });
    const progress: string[] = [];
    const ready = await exportBannerBookAndDownload(
      'ds-wide',
      'book-12',
      'wide',
      { target_dataset_id: 'ds-wide', mapping: {} },
      { onProgress: line => progress.push(line) }
    );
    expect(downloadJobFile).toHaveBeenCalled();
    expect(progress.some(line => /4 of 12/.test(line))).toBe(true);
    expect(ready).toEqual({
      exportId: 'exp-done',
      filename: 'wide-banner-book.xlsx',
      downloadUrl: 'https://files.example/wide-banner-book.xlsx',
    });
  });

  it('keeps Ready export info when the browser blocks the automatic download', async () => {
    flowJson.mockResolvedValueOnce({
      status: 'complete',
      export_id: 'exp-blocked',
      filename: 'blocked-banner-book.xlsx',
      download_url: 'https://files.example/blocked-banner-book.xlsx',
    });
    downloadJobFile.mockRejectedValueOnce(new Error('blocked'));
    const progress: string[] = [];
    const ready = await exportBannerBookAndDownload(
      'ds-1',
      'book-1',
      'blocked',
      { target_dataset_id: 'ds-1', mapping: {} },
      { onProgress: line => progress.push(line) }
    );
    expect(ready).toEqual({
      exportId: 'exp-blocked',
      filename: 'blocked-banner-book.xlsx',
      downloadUrl: 'https://files.example/blocked-banner-book.xlsx',
    });
    expect(progress.some(line => line === 'Ready · blocked-banner-book.xlsx')).toBe(true);
  });

  it('can finish without starting a browser download', async () => {
    flowJson.mockResolvedValueOnce({
      status: 'complete',
      export_id: 'exp-nodl',
      filename: 'nodl-banner-book.xlsx',
      download_url: 'https://files.example/nodl-banner-book.xlsx',
    });
    const ready = await exportBannerBookAndDownload(
      'ds-1',
      'book-1',
      'nodl',
      { target_dataset_id: 'ds-1', mapping: {} },
      { download: false }
    );
    expect(ready.exportId).toBe('exp-nodl');
    expect(downloadJobFile).not.toHaveBeenCalled();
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
    expect(downloadJobFile).not.toHaveBeenCalled();
  });

  it('surfaces a failed job error for three failure shapes', async () => {
    const failures = [
      { error: 'Building the banner book failed. Try fewer tables, or export again.' },
      { message: 'Could not start the banner book export worker. Try again in a moment.' },
      { error: '', message: 'Building the banner book failed.' },
    ];
    for (const failure of failures) {
      flowJson.mockReset();
      downloadJobFile.mockClear();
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
      expect(downloadJobFile).not.toHaveBeenCalled();
    }
  });
});
