import {
  estimateOfficeDeckSeconds,
  exportOverviewDeckAndDownload,
  groupReportExportPages,
  isAppendixExportPage,
  isExportableReportPage,
  officeDeckJobIsLive,
  officeDeckJobIsQueued,
  officeDeckProgressFingerprint,
  officeDeckStuckMessage,
  pagesFromReportDocument,
  reportDeckBody,
  reportFilterExportField,
  deckExportMode,
  reportPageGroupKey,
  waitForOfficeDeckJob,
} from '@/lib/office-deck-job';

jest.mock('@/lib/flow-api', () => ({
  flowJson: jest.fn(),
}));

jest.mock('@/lib/dataset-job', () => {
  const actual = jest.requireActual('@/lib/dataset-job');
  return { ...actual, downloadJobFile: jest.fn(async () => undefined) };
});

import { flowJson } from '@/lib/flow-api';
import { downloadJobFile } from '@/lib/dataset-job';

const mockFlowJson = flowJson as jest.Mock;
const mockDownload = downloadJobFile as jest.Mock;

describe('reportPageGroupKey', () => {
  it('maps executive summary, insights and appendix sections', () => {
    expect(reportPageGroupKey('Executive summary', 'Study intro')).toBe('summary');
    expect(reportPageGroupKey('Insights', 'Where respondents are based')).toBe('insights');
    expect(reportPageGroupKey('Appendix', 'Region')).toBe('appendix');
  });

  it('maps Report Evidence question pages onto the appendix toggle', () => {
    expect(reportPageGroupKey('Evidence', 'Region')).toBe('appendix');
    expect(isAppendixExportPage({ title: 'Region', section: 'Evidence' })).toBe(true);
    expect(reportPageGroupKey('Insights', 'Where respondents are based')).toBe('insights');
  });
});

describe('isExportableReportPage', () => {
  it('drops section divider pages without a table', () => {
    expect(isExportableReportPage({ title: 'Appendix', section: 'Appendix' })).toBe(false);
    expect(isExportableReportPage({ title: 'Insights', section: 'Insights' })).toBe(false);
    expect(
      isExportableReportPage({ title: 'Appendix', section: 'Appendix', tableSpecId: 'spec-1' })
    ).toBe(true);
    expect(isExportableReportPage({ title: 'Region', section: 'Appendix' })).toBe(true);
  });

  it('keeps Executive summary text pages even when title equals section', () => {
    expect(
      isExportableReportPage({ title: 'Executive summary', section: 'Executive summary' })
    ).toBe(true);
  });
});

describe('pagesFromReportDocument / groupReportExportPages', () => {
  it('omits hide_from_export pages from the Export picker (TEN-138 C3)', () => {
    const pages = pagesFromReportDocument({
      pages: [
        {
          id: 'p1',
          title: 'Reach overview',
          section: 'Insights',
          objects: [{ table_spec_id: 'spec-reach' }],
        },
        {
          id: 'p2',
          title: 'Hidden page',
          section: 'Insights',
          hide_from_export: true,
          objects: [{ table_spec_id: 'spec-hidden' }],
        },
        {
          id: 'p3',
          title: 'Also hidden camelCase',
          section: 'Insights',
          hideFromExport: true,
          objects: [{ kind: 'chart' }],
        },
        {
          id: 'p4',
          title: 'Visible again',
          section: 'Insights',
          objects: [{ run_id: 'run-1' }],
        },
      ],
    });
    expect(pages.map(page => page.id)).toEqual(['p1', 'p4']);
    expect(pages.find(page => page.id === 'p4')?.runId).toBe('run-1');
  });

  it('groups pages and keeps appendix collapsed by default', () => {
    const pages = pagesFromReportDocument({
      pages: [
        { id: 's1', title: 'Study intro', section: 'Executive summary' },
        {
          id: 'i1',
          title: 'Where respondents are based',
          section: 'Insights',
          objects: [{ table_spec_id: 'spec-region' }],
        },
        { id: 'i2', title: 'Profession mix', section: 'Insights' },
        { id: 'folder', title: 'Appendix', section: 'Appendix' },
        { id: 'a1', title: 'Region', section: 'Appendix', objects: [{ tableSpecId: 'spec-a' }] },
        { id: 'a2', title: 'Profession', section: 'Appendix' },
      ],
    });
    expect(pages).toHaveLength(5);
    expect(pages.map(page => page.title)).not.toContain('Appendix');
    expect(pages[1].tableSpecId).toBe('spec-region');
    const groups = groupReportExportPages(pages);
    expect(groups.map(group => group.key)).toEqual(['summary', 'insights', 'appendix']);
    expect(groups.find(group => group.key === 'insights')?.defaultExpanded).toBe(true);
    expect(groups.find(group => group.key === 'appendix')?.defaultExpanded).toBe(false);
    expect(groups.find(group => group.key === 'summary')?.pages).toHaveLength(1);
    expect(groups.find(group => group.key === 'appendix')?.pages).toHaveLength(2);
  });

  it('lists Executive summary pages in the Summary group', () => {
    const pages = pagesFromReportDocument({
      pages: [
        {
          id: 'exec',
          title: 'Executive summary',
          section: 'Executive summary',
          objects: [{ kind: 'text', text: '• Finding one\n• Finding two' }],
        },
        {
          id: 'i1',
          title: 'Topics advised on',
          section: 'Insights',
          objects: [{ table_spec_id: 'spec-topics' }],
        },
      ],
    });
    expect(pages.map(page => page.title)).toContain('Executive summary');
    const groups = groupReportExportPages(pages);
    expect(groups.find(group => group.key === 'summary')?.pages).toHaveLength(1);
  });
});

describe('pagesFromReportDocument keeps every slide that has content', () => {
  const long = 'Respondents in the north rate the service higher than those in the south. '.repeat(
    2
  );

  it('keeps pages linked by run or pin, charts and body text even when the title is the section name', () => {
    const pages = pagesFromReportDocument({
      pages: [
        {
          id: 'a',
          title: 'Insights',
          section: 'Insights',
          objects: [{ kind: 'text', text: long }],
        },
        { id: 'b', title: 'Region', section: 'Region', objects: [{ run_id: 'run-1' }] },
        { id: 'c', title: 'Age', section: 'Age', objects: [{ kind: 'chart' }] },
        { id: 'd', title: 'Gender', section: 'Gender', objects: [{ pinId: 'pin-9' }] },
        { id: 'e', title: 'Title', section: 'Title', objects: [{ kind: 'image' }] },
      ],
    });
    expect(pages.map(page => page.id)).toEqual(['a', 'b', 'c', 'd', 'e']);
  });

  it('still drops dividers: heading only, a short subtitle, or only hidden content', () => {
    const pages = pagesFromReportDocument({
      pages: [
        { id: 'a', title: 'Appendix', section: 'Appendix' },
        {
          id: 'b',
          title: 'Insights',
          section: 'Insights',
          objects: [
            { kind: 'text', text: 'Insights' },
            { kind: 'text', text: 'Section two' },
          ],
        },
        {
          id: 'c',
          title: 'Region',
          section: 'Region',
          objects: [{ kind: 'table', hidden: true }],
        },
        { id: 'd', title: 'Kept', section: 'Kept', objects: [{ kind: 'table' }] },
      ],
    });
    expect(pages.map(page => page.id)).toEqual(['d']);
  });

  it('counts a Report of any size one for one', () => {
    for (const size of [1, 5, 19, 40]) {
      const pages = pagesFromReportDocument({
        pages: Array.from({ length: size }, (_, i) => ({
          id: `p${i}`,
          title: `Slide ${i}`,
          section: i % 2 ? 'Insights' : 'Appendix',
          objects: [{ kind: 'chart' }],
        })),
      });
      expect(pages).toHaveLength(size);
    }
  });
});

describe('estimateOfficeDeckSeconds', () => {
  it('scales with page count without going below a usable floor', () => {
    expect(estimateOfficeDeckSeconds(0)).toBe(15);
    expect(estimateOfficeDeckSeconds(39)).toBeGreaterThanOrEqual(20);
    expect(estimateOfficeDeckSeconds(39)).toBeLessThanOrEqual(180);
  });
});

describe('office deck stuck detection', () => {
  beforeEach(() => {
    mockFlowJson.mockReset();
    mockDownload.mockClear();
  });

  it('fingerprints progress across markets, tables and message', () => {
    const a = officeDeckProgressFingerprint({
      status: 'running',
      markets_done: 0,
      markets_total: 3,
      message: 'Building North · 1 of 3',
    });
    const b = officeDeckProgressFingerprint({
      status: 'running',
      markets_done: 1,
      markets_total: 3,
      message: 'Building South · 2 of 3',
    });
    const c = officeDeckProgressFingerprint({
      status: 'running',
      tables_done: 2,
      tables_total: 7,
      message: 'Building tables',
    });
    expect(a).not.toEqual(b);
    expect(a).not.toEqual(c);
    expect(officeDeckStuckMessage({ markets_done: 0, markets_total: 4 })).toMatch(
      /0 of 4 markets/i
    );
    expect(officeDeckStuckMessage({ tables_done: 1, tables_total: 9 })).toMatch(/1 of 9 tables/i);
    expect(officeDeckStuckMessage({})).toMatch(/PowerPoint export made no progress/i);
  });

  it('treats a recent updated_at as live for three stamp shapes', () => {
    const now = Date.now();
    expect(officeDeckJobIsLive({ updated_at: new Date(now - 10_000).toISOString() }, now)).toBe(
      true
    );
    expect(
      officeDeckJobIsLive(
        { updated_at: new Date(now - 10_000).toISOString().replace(/\.\d{3}Z$/, 'Z') },
        now
      )
    ).toBe(true);
    expect(officeDeckJobIsLive({ created_at: new Date(now - 90_000).toISOString() }, now)).toBe(
      false
    );
  });

  it('fails the poll when the job stays pending with no progress', async () => {
    const staleStamp = new Date(Date.now() - 130_000).toISOString();
    mockFlowJson.mockResolvedValue({
      status: 'pending',
      job_id: 'job-stuck',
      message: 'Building overview tables',
      markets_done: 0,
      markets_total: 1,
      updated_at: staleStamp,
      created_at: staleStamp,
    });
    const job = await waitForOfficeDeckJob('ds-1', 'job-stuck', {
      intervalMs: 25,
      attempts: 8,
      noProgressMs: 40,
    });
    expect(job?.status).toBe('failed');
    expect(String(job?.error || '')).toMatch(/no progress|still running after five minutes/i);
  });

  it('keeps polling while queued behind three sibling kinds', async () => {
    const staleStamp = new Date(Date.now() - 130_000).toISOString();
    const shapes = [
      {
        message: 'Queued behind banner book · place 2',
        blocked_by_label: 'banner book',
        queue_position: 2,
      },
      {
        message: 'Queued behind client deck · place 3',
        blocked_by_label: 'client deck',
        queue_position: 3,
      },
      {
        message: 'Queued behind PowerPoint export · place 2',
        blocked_by_label: 'PowerPoint export',
        queue_position: 2,
      },
    ];
    for (const shape of shapes) {
      expect(
        officeDeckJobIsQueued({
          stage: 'queued',
          queue_position: shape.queue_position,
          message: shape.message,
        })
      ).toBe(true);
      expect(
        officeDeckStuckMessage({
          stage: 'queued',
          queue_position: shape.queue_position,
          blocked_by_label: shape.blocked_by_label,
          message: shape.message,
        })
      ).toMatch(/Queued behind/i);
    }

    mockFlowJson
      .mockResolvedValueOnce({
        status: 'pending',
        stage: 'queued',
        job_id: 'job-queued',
        message: 'Queued behind banner book · place 2',
        queue_position: 2,
        blocked_by_label: 'banner book',
        updated_at: staleStamp,
        created_at: staleStamp,
      })
      .mockResolvedValueOnce({
        status: 'pending',
        stage: 'queued',
        job_id: 'job-queued',
        message: 'Queued behind banner book · place 2',
        queue_position: 2,
        blocked_by_label: 'banner book',
        updated_at: new Date().toISOString(),
        created_at: staleStamp,
      })
      .mockResolvedValue({
        status: 'complete',
        job_id: 'job-queued',
        export_id: 'exp-1',
        filename: 'overview.pptx',
        message: 'PowerPoint export complete',
      });
    const job = await waitForOfficeDeckJob('ds-1', 'job-queued', {
      intervalMs: 20,
      attempts: 10,
      noProgressMs: 40,
    });
    expect(job?.status).toBe('complete');
    expect(job?.export_id).toBe('exp-1');
  });

  it('throws a clear timeout from exportOverviewDeckAndDownload', async () => {
    // Server reclaim (or client no-progress) surfaces as failed on poll.
    mockFlowJson
      .mockResolvedValueOnce({
        status: 'pending',
        job_id: 'job-hang',
        message: 'Building overview tables',
      })
      .mockResolvedValue({
        status: 'failed',
        job_id: 'job-hang',
        message:
          'The PowerPoint export made no progress for two minutes (still 0 of 1 markets). Try again.',
        error:
          'The PowerPoint export made no progress for two minutes (still 0 of 1 markets). Try again.',
        markets_done: 0,
        markets_total: 1,
      });
    await expect(
      exportOverviewDeckAndDownload('ds-1', 'overview', { audience: 'Readers' })
    ).rejects.toThrow(/no progress/i);
    expect(mockDownload).not.toHaveBeenCalled();
  });
});

describe('a many-market overview build that only partly finishes (TEN-206)', () => {
  beforeEach(() => {
    mockFlowJson.mockReset();
    mockDownload.mockClear();
  });

  const copy = (value: string) => ({
    value,
    label: `Market ${value}`,
    filename: `deck-${value}.pptx`,
    export_id: `exp-${value}`,
  });

  it.each([
    { total: 3, failed: ['2'] },
    { total: 12, failed: ['5', '11'] },
    { total: 2, failed: ['1'] },
  ])(
    'keeps the built decks and lists the failed ones ($total markets)',
    async ({ total, failed }) => {
      const all = Array.from({ length: total }, (_, i) => String(i + 1));
      const built = all.filter(value => !failed.includes(value));
      mockFlowJson
        .mockResolvedValueOnce({ status: 'pending', job_id: 'job-partial', message: 'Building' })
        .mockResolvedValue({
          status: 'partial',
          job_id: 'job-partial',
          message: `${built.length} decks built, ${failed.length} did not finish.`,
          export_id: 'exp-built',
          filename: 'decks.zip',
          done_values: built,
          done_copies: built.map(copy),
          failed_markets: failed.map(value => ({
            value,
            label: `Market ${value}`,
            reason: 'This market could not be built.',
          })),
          result: { n_copies: built.length, export_id: 'exp-built', filename: 'decks.zip' },
        });
      const onOverviewProgress = jest.fn();
      const out = await exportOverviewDeckAndDownload(
        'ds-1',
        'overview',
        { audience: 'Readers' },
        { onOverviewProgress }
      );
      // Nothing is thrown away and nothing is silently downloaded.
      expect(mockDownload).not.toHaveBeenCalled();
      const outcome = out.outcome as {
        partial: boolean;
        jobId: string;
        exportId: string;
        built: { value: string }[];
        failed: { value: string }[];
      };
      expect(outcome.partial).toBe(true);
      expect(outcome.jobId).toBe('job-partial');
      expect(outcome.exportId).toBe('exp-built');
      expect(outcome.built.map(item => item.value)).toEqual(built);
      expect(outcome.failed.map(item => item.value)).toEqual(failed);
      const last = onOverviewProgress.mock.calls.at(-1)?.[0];
      expect(last.doneValues).toEqual(built);
      expect(last.failedMarkets).toHaveLength(failed.length);
    }
  );

  it.each([
    {
      parent: 'overview-a',
      fileJob: 'file-a',
      format: 'pptx',
    },
    {
      parent: 'overview-b',
      fileJob: 'file-b',
      format: 'pdf',
    },
    {
      parent: 'overview-c',
      fileJob: 'file-c',
      format: 'pdf',
    },
  ])(
    'follows the file job after the overview tables finish ($format $parent)',
    async ({ parent, fileJob, format }) => {
      const filename = `overview.${format}`;
      let filePolls = 0;
      mockFlowJson.mockImplementation(async (path: string) => {
        const url = String(path);
        if (url.includes('/export/deck/overview')) {
          return {
            status: 'pending',
            job_id: parent,
            message: 'Starting the PowerPoint export',
          };
        }
        if (url.endsWith(`/jobs/${parent}`)) {
          return {
            status: 'complete',
            job_id: parent,
            export_job_id: fileJob,
            message: 'Overview tables ready',
          };
        }
        if (url.endsWith(`/jobs/${fileJob}`)) {
          filePolls += 1;
          if (filePolls === 1) {
            return {
              status: 'running',
              job_id: fileJob,
              message: format === 'pdf' ? 'Building the PDF file' : 'Building the PowerPoint file',
              updated_at: new Date().toISOString(),
            };
          }
          return {
            status: 'complete',
            job_id: fileJob,
            export_id: `exp-${fileJob}`,
            filename,
            download_url: `https://files.example/${filename}`,
            message: format === 'pdf' ? 'PDF export complete' : 'PowerPoint export complete',
          };
        }
        throw new Error(url);
      });
      const out = await exportOverviewDeckAndDownload('ds-1', 'overview', { audience: 'Readers' });
      expect(filePolls).toBeGreaterThan(1);
      expect(mockDownload).toHaveBeenCalledWith(
        { download_url: `https://files.example/${filename}`, filename },
        filename
      );
      expect(out.export_id).toBe(`exp-${fileJob}`);
    }
  );

  it.each([
    {
      parent: 'overview-fail-a',
      fileJob: 'file-fail-a',
      reason: 'The PDF writer ran out of pages.',
    },
    {
      parent: 'overview-fail-b',
      fileJob: 'file-fail-b',
      reason: 'The template file could not be read.',
    },
    {
      parent: 'overview-fail-c',
      fileJob: 'file-fail-c',
      reason: 'No tables were saved for this deck.',
    },
  ])(
    'shows the file job reason when that job fails ($parent)',
    async ({ parent, fileJob, reason }) => {
      mockFlowJson.mockImplementation(async (path: string) => {
        const url = String(path);
        if (url.includes('/export/deck/overview')) {
          return { status: 'pending', job_id: parent, message: 'Starting the PowerPoint export' };
        }
        if (url.endsWith(`/jobs/${parent}`)) {
          return {
            status: 'complete',
            job_id: parent,
            export_job_id: fileJob,
            message: 'Overview tables ready',
          };
        }
        if (url.endsWith(`/jobs/${fileJob}`)) {
          return { status: 'failed', job_id: fileJob, error: reason, message: reason };
        }
        throw new Error(url);
      });
      await expect(
        exportOverviewDeckAndDownload('ds-1', 'overview', { audience: 'Readers' })
      ).rejects.toThrow(reason);
      expect(mockDownload).not.toHaveBeenCalled();
    }
  );

  it('a complete build still downloads and is not partial', async () => {
    mockFlowJson
      .mockResolvedValueOnce({ status: 'pending', job_id: 'job-ok', message: 'Building' })
      .mockResolvedValue({
        status: 'complete',
        job_id: 'job-ok',
        export_id: 'exp-all',
        filename: 'all.zip',
        download_url: 'https://files.example/all.zip',
        result: { n_copies: 4, download_url: 'https://files.example/all.zip' },
      });
    const out = await exportOverviewDeckAndDownload('ds-1', 'overview', { audience: 'Readers' });
    expect(mockDownload).toHaveBeenCalledWith(
      { download_url: 'https://files.example/all.zip', filename: 'all.zip' },
      'all.zip'
    );
    expect((out.outcome as { partial: boolean }).partial).toBe(false);
  });

  it.each([
    { before: ['1'], after: ['1', '2'] },
    { before: [], after: ['4'] },
    { before: ['1', '2', '3'], after: ['1', '2', '3', '4', '5'] },
  ])('built markets moving counts as progress for the stall check', ({ before, after }) => {
    const base = { status: 'running', stage: 'markets', message: 'Building', updated_at: 't' };
    expect(officeDeckProgressFingerprint({ ...base, done_values: before })).not.toBe(
      officeDeckProgressFingerprint({ ...base, done_values: after })
    );
    expect(officeDeckProgressFingerprint({ ...base, failed_markets: [] })).not.toBe(
      officeDeckProgressFingerprint({
        ...base,
        failed_markets: [{ value: '2', label: 'Two' }],
      })
    );
  });
});

describe('deckExportMode (TEN-154)', () => {
  const none = { exactDocument: false, slidesWhenPresent: false, savedTables: 0, outputs: 0 };
  it.each([
    {
      name: 'Slides with pages',
      input: { ...none, exactDocument: true, pageCount: 4 },
      kind: 'slides',
    },
    {
      name: 'Slides with no pages never falls back to tables',
      input: { ...none, exactDocument: true, pageCount: 0, savedTables: 5 },
      kind: 'empty',
    },
    {
      name: 'Client deck uses the Slides pages when there are some',
      input: { ...none, slidesWhenPresent: true, pageCount: 1, savedTables: 5 },
      kind: 'slides',
    },
    {
      name: 'Client deck with no pages builds from saved tables',
      input: { ...none, slidesWhenPresent: true, pageCount: 0, savedTables: 3 },
      kind: 'tables',
    },
    {
      name: 'Client deck with no pages builds from outputs',
      input: { ...none, slidesWhenPresent: true, pageCount: 0, outputs: 2 },
      kind: 'tables',
    },
    {
      name: 'Client deck with nothing at all says so',
      input: { ...none, slidesWhenPresent: true, pageCount: 0 },
      kind: 'empty',
    },
    {
      name: 'Generate ignores the pages and rebuilds from tables',
      input: { ...none, pageCount: 9, savedTables: 2 },
      kind: 'tables',
    },
  ])('$name', ({ input, kind }) => {
    expect(deckExportMode(input).kind).toBe(kind);
  });
});

describe('reportDeckBody (TEN-154)', () => {
  const base = {
    specIds: ['a', 'b', 'c'],
    outputs: [{ id: 'o1' }],
    reportDocument: { pages: [{ id: 'p1' }] },
    name: 'Deck',
  };
  it.each([
    { label: 'no template', extra: {}, keys: [] as string[] },
    {
      label: 'template',
      extra: { template: 'QUJD', templateName: 'Brand.pptx' },
      keys: ['template_base64', 'template_name'],
    },
    {
      label: 'named only (stored template)',
      extra: { templateName: 'Brand.pptx' },
      keys: ['template_name'],
    },
  ])('Slides download asks for the document as shown, $label', ({ extra, keys }) => {
    const body = reportDeckBody({ ...base, ...extra, exactDocument: true });
    expect(body.exact_document).toBe(true);
    expect(body.spec_ids).toEqual([]);
    expect(body.report_document).toEqual(base.reportDocument);
    for (const key of keys) expect(body).toHaveProperty(key);
    if (!keys.includes('template_base64')) expect(body).not.toHaveProperty('template_base64');
  });
  it('Generate rebuilds from every saved table', () => {
    const body = reportDeckBody(base);
    expect(body).not.toHaveProperty('exact_document');
    expect(body.spec_ids).toEqual(['a', 'b', 'c']);
  });
});

describe('reportFilterExportField / reportDeckBody report filter (TEN-152)', () => {
  it.each([
    {
      name: 'array of picks',
      raw: [{ column: 'region', values: ['North'] }],
      want: [{ column: 'region', values: ['North'] }],
    },
    {
      name: 'JSON string from the store key',
      raw: JSON.stringify([
        { column: 'age', values: ['18-34'] },
        { column: 'sex', values: ['Female'] },
      ]),
      want: [
        { column: 'age', values: ['18-34'] },
        { column: 'sex', values: ['Female'] },
      ],
    },
    {
      name: 'rolling period pick',
      raw: [{ column: 'when', period: { n: 3, unit: 'months' } }],
      want: [{ column: 'when', period: { n: 3, unit: 'months' } }],
    },
  ])('carries $name onto the deck body', ({ raw, want }) => {
    expect(reportFilterExportField(raw)).toEqual({ report_filter: want });
    const body = reportDeckBody({
      specIds: ['t1'],
      outputs: [],
      reportDocument: { pages: [] },
      name: 'Deck',
      reportFilter: raw,
    });
    expect(body.report_filter).toEqual(want);
  });

  it.each([null, undefined, '', [], '[]', { filters: [] }])(
    'omits report_filter when there is no pick (%p)',
    raw => {
      expect(reportFilterExportField(raw)).toEqual({});
      const body = reportDeckBody({
        specIds: ['t1'],
        outputs: [],
        reportDocument: { pages: [] },
        name: 'Deck',
        reportFilter: raw as never,
      });
      expect(body).not.toHaveProperty('report_filter');
    }
  );
});
