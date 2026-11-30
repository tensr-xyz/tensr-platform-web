import {
  bannerBookFileStem,
  bannerBookFromTables,
  bannerBookMembershipIds,
  deckBatchPayload,
  everySavedTableSpecIds,
  filterUserSavedTableRows,
  isUserSavedTableRow,
  overviewBannerBookArgs,
  pipelineExportPayload,
  reportExportFormatMeta,
  tableSpecIdsFromReportDocument,
  tableSpecIdsFromReportPages,
  uniqueSpecIds,
  workbookFromRunDocument,
} from '@/components/flow/export-dialog';
import { groupReportExportPages, pagesFromReportDocument } from '@/lib/office-deck-job';

jest.mock('@/lib/report-export', () => ({
  downloadReportXlsx: jest.fn(async () => undefined),
}));

const flowJson = jest.fn();
const downloadExport = jest.fn(async () => undefined);

jest.mock('@/lib/flow-api', () => ({
  flowJson: (...args: unknown[]) => flowJson(...args),
}));

jest.mock('@/components/flow/survey-screens', () => ({
  downloadExport: (...args: unknown[]) => downloadExport(...args),
}));

describe('reportExportFormatMeta', () => {
  it('lists Word, PowerPoint, Excel, PDF, Markdown and SPSS data (Paper 6i)', () => {
    const formats = reportExportFormatMeta();
    expect(formats.map(item => item.id)).toEqual(['docx', 'pptx', 'xlsx', 'pdf', 'md', 'sav']);
    expect(formats.find(item => item.id === 'pdf')?.note).toMatch(/Fixed layout/i);
    expect(formats.find(item => item.id === 'md')?.label).toBe('Markdown');
    expect(formats.find(item => item.id === 'sav')?.ext).toBe('.SAV + .SPS');
    expect(formats.find(item => item.id === 'sav')?.label).toBe('Data for SPSS');
  });
});

describe('pipelineExportPayload', () => {
  it('sends the project id so the study brief can be a context page', () => {
    const body = JSON.parse(
      pipelineExportPayload({
        runIds: ['run-1', 'run-2'],
        style: 'apa',
        includeMethods: true,
        projectId: 'proj-brief',
      })
    );
    expect(body.run_ids).toEqual(['run-1', 'run-2']);
    expect(body.project_id).toBe('proj-brief');
    expect(body.include_methods).toBe(true);
  });

  it('sends an empty project id when the export is not from a project', () => {
    const body = JSON.parse(pipelineExportPayload({ runIds: ['run-1'] }));
    expect(body.project_id).toBe('');
  });
});

describe('deckBatchPayload', () => {
  it('sends the group column and selected values for one copy per group', () => {
    const body = JSON.parse(
      deckBatchPayload({
        specIds: ['spec-a', 'spec-b'],
        groupColumn: 'region',
        values: ['North', 'South'],
        name: 'Overview',
      })
    );
    expect(body.spec_ids).toEqual(['spec-a', 'spec-b']);
    expect(body.group_column).toBe('region');
    expect(body.values).toEqual(['North', 'South']);
    expect(body.name).toBe('Overview');
  });
});

describe('tableSpecIdsFromReportDocument', () => {
  it('collects unique table_spec_id values in page order', () => {
    const ids = tableSpecIdsFromReportDocument({
      pages: [
        {
          title: 'Exec',
          objects: [{ kind: 'text', text: 'Summary' }],
        },
        {
          title: 'Region',
          objects: [{ kind: 'table', table_spec_id: 'spec-region' }],
        },
        {
          title: 'Age',
          objects: [
            { kind: 'table', tableSpecId: 'spec-age' },
            { kind: 'table', table_spec_id: 'spec-region' },
          ],
        },
      ],
    });
    expect(ids).toEqual(['spec-region', 'spec-age']);
  });

  it('returns an empty list when the document has no linked tables', () => {
    expect(tableSpecIdsFromReportDocument({ pages: [{ objects: [] }] })).toEqual([]);
    expect(tableSpecIdsFromReportDocument(null)).toEqual([]);
  });
});

describe('tableSpecIdsFromReportPages', () => {
  it('matches picker page ids even when raw pages have no id', () => {
    const document = {
      pages: [
        {
          title: 'Reach',
          section: 'Insights',
          objects: [{ kind: 'table', table_spec_id: 'spec-reach' }],
        },
        {
          title: 'Age',
          section: 'Insights',
          objects: [{ kind: 'table', table_spec_id: 'spec-age' }],
        },
      ],
    };
    const pages = pagesFromReportDocument(document);
    expect(pages.map(page => page.id)).toEqual(['page-1', 'page-2']);
    expect(tableSpecIdsFromReportPages(document, [pages[0].id])).toEqual(['spec-reach']);
    expect(tableSpecIdsFromReportPages(document, [pages[1].id])).toEqual(['spec-age']);
  });
});

describe('uniqueSpecIds', () => {
  it('dedupes and drops blanks while keeping order', () => {
    expect(uniqueSpecIds(['a', '', 'b', 'a', null, 'c'])).toEqual(['a', 'b', 'c']);
  });
});

describe('bannerBookFileStem', () => {
  it('uses the project or book label and never keeps an audience phrase as-is', () => {
    expect(bannerBookFileStem('IGI demo')).toBe('IGI-demo');
    expect(bannerBookFileStem('UK HNW · big travellers')).toBe('UK-HNW-big-travellers');
    expect(bannerBookFileStem('')).toBe('banner-book');
    expect(bannerBookFileStem(null)).toBe('banner-book');
    expect(bannerBookFileStem('   ')).toBe('banner-book');
  });
});

describe('overviewBannerBookArgs', () => {
  it('always requests every saved table and stems from the project name', () => {
    expect(
      overviewBannerBookArgs({
        datasetId: 'ds-1',
        projectId: 'proj-1',
        projectName: 'Media tracker Q3',
      })
    ).toEqual({
      datasetId: 'ds-1',
      stem: 'Media-tracker-Q3',
      opts: { projectId: 'proj-1', everySaved: true },
    });
    expect(
      overviewBannerBookArgs({
        datasetId: 'ds-2',
        projectName: 'UK HNW · big travellers',
      })
    ).toEqual({
      datasetId: 'ds-2',
      stem: 'UK-HNW-big-travellers',
      opts: { everySaved: true },
    });
    expect(overviewBannerBookArgs({ datasetId: 'ds-3' })).toEqual({
      datasetId: 'ds-3',
      stem: 'banner-book',
      opts: { everySaved: true },
    });
  });
});

describe('isUserSavedTableRow / filterUserSavedTableRows', () => {
  it('keeps blank and tab_spec rows and drops deck or overview working copies', () => {
    expect(isUserSavedTableRow({})).toBe(true);
    expect(isUserSavedTableRow({ origin: 'tab_spec' })).toBe(true);
    expect(isUserSavedTableRow({ origin: 'client_deck' })).toBe(false);
    expect(isUserSavedTableRow({ origin: 'audience_overview' })).toBe(false);

    expect(
      filterUserSavedTableRows([
        { spec_id: 'reach' },
        { spec_id: 'deck-tmp', origin: 'client_deck' },
        { spec_id: 'age', origin: 'tab_spec' },
        { spec_id: 'ov-age', origin: 'audience_overview' },
        { id: 'gender', origin: null },
      ]).map(row => row.spec_id || row.id)
    ).toEqual(['reach', 'age', 'gender']);
  });
});

describe('bannerBookMembershipIds', () => {
  it('keeps user saves and drops report-linked deck scratch across three list shapes', () => {
    // Weighted reach: deck scratch on the Report does not re-enter the book.
    expect(
      bannerBookMembershipIds({
        listRows: [
          { spec_id: 'reach-total' },
          { spec_id: 'deck-tmp', origin: 'client_deck' },
          { spec_id: 'reach-uk', origin: 'tab_spec' },
        ],
        reportSpecIds: ['deck-tmp', 'reach-total', 'deck-on-report'],
      })
    ).toEqual(['reach-total', 'reach-uk', 'deck-on-report']);

    // Demog: overview working copies on Report stay out; unknown report ids stay.
    expect(
      bannerBookMembershipIds({
        listRows: [
          { spec_id: 'ov-age', origin: 'audience_overview' },
          { spec_id: 'ov-gender', origin: 'audience_overview' },
        ],
        reportDocument: {
          pages: [
            {
              objects: [
                { table_spec_id: 'ov-age' },
                { tableSpecId: 'report-age' },
                { table_spec_id: 'ov-gender' },
              ],
            },
          ],
        },
      })
    ).toEqual(['report-age']);

    // Balloon: dozens of deck/overview rows linked from Report + a few saves.
    expect(
      bannerBookMembershipIds({
        listRows: Array.from({ length: 40 }, (_, i) => ({
          spec_id: `deck-${i}`,
          origin: 'client_deck',
        })).concat(
          [{ spec_id: 'save-a' }, { id: 'save-b', origin: 'tab_spec' }],
          Array.from({ length: 20 }, (_, i) => ({
            spec_id: `ov-${i}`,
            origin: 'audience_overview',
          }))
        ),
        reportSpecIds: [
          ...Array.from({ length: 40 }, (_, i) => `deck-${i}`),
          ...Array.from({ length: 20 }, (_, i) => `ov-${i}`),
          'save-a',
        ],
      })
    ).toEqual(['save-a', 'save-b']);
  });
});

function mockTablesThenReport(
  tables: unknown,
  report: unknown = { has_document: false, document: null }
) {
  flowJson.mockResolvedValueOnce(tables).mockResolvedValueOnce(report);
}

describe('everySavedTableSpecIds', () => {
  beforeEach(() => {
    flowJson.mockReset();
  });

  it('returns every user-saved dataset table id when the list route works', async () => {
    mockTablesThenReport({
      specs: [{ spec_id: 't1' }, { id: 't2' }, { spec_id: 't1' }, { spec_id: '' }],
    });
    await expect(everySavedTableSpecIds('ds-1', 'proj-1')).resolves.toEqual(['t1', 't2']);
    expect(flowJson).toHaveBeenCalledWith('/datasets/ds-1/tables');
    expect(flowJson).toHaveBeenCalledWith('/datasets/ds-1/report/document');
  });

  it('drops deck and overview working copies across three list shapes', async () => {
    mockTablesThenReport({
      specs: [
        { spec_id: 'user-reach' },
        { spec_id: 'deck-insight-1', origin: 'client_deck' },
        { spec_id: 'deck-insight-2', origin: 'client_deck' },
        { spec_id: 'user-demog', origin: 'tab_spec' },
        { spec_id: 'ov-market', origin: 'audience_overview' },
      ],
    });
    await expect(everySavedTableSpecIds('ds-media', 'proj-1')).resolves.toEqual([
      'user-reach',
      'user-demog',
    ]);

    flowJson.mockReset();
    mockTablesThenReport({
      specs: Array.from({ length: 80 }, (_, i) => ({
        spec_id: `deck-${i}`,
        origin: 'client_deck',
      })).concat(
        Array.from({ length: 10 }, (_, i) => ({
          spec_id: `ov-${i}`,
          origin: 'audience_overview',
        })),
        [{ spec_id: 'only-user' }]
      ),
    });
    await expect(everySavedTableSpecIds('ds-balloon')).resolves.toEqual(['only-user']);

    flowJson.mockReset();
    flowJson
      .mockRejectedValueOnce(new Error('500'))
      .mockResolvedValueOnce({
        specs: [
          { spec_id: 'proj-user', origin: '' },
          { spec_id: 'proj-deck', origin: 'client_deck' },
          { id: 'proj-tab', origin: 'tab_spec' },
        ],
      })
      .mockResolvedValueOnce({ has_document: false, document: null });
    await expect(everySavedTableSpecIds('ds-1', 'proj-1')).resolves.toEqual([
      'proj-user',
      'proj-tab',
    ]);
  });

  it('falls back to the project list when the dataset route fails', async () => {
    flowJson
      .mockRejectedValueOnce(new Error('500'))
      .mockResolvedValueOnce({
        specs: [{ spec_id: 'p1' }, { spec_id: 'p2' }, { id: 'p3' }],
      })
      .mockResolvedValueOnce({ has_document: false, document: null });
    await expect(everySavedTableSpecIds('ds-1', 'proj-1')).resolves.toEqual(['p1', 'p2', 'p3']);
    expect(flowJson).toHaveBeenCalledWith('/api/projects/proj-1/tables');
  });

  it('falls back to the project list when the dataset list is empty', async () => {
    flowJson
      .mockResolvedValueOnce({ specs: [] })
      .mockResolvedValueOnce({
        specs: [{ spec_id: 'only-project' }],
      })
      .mockResolvedValueOnce({ has_document: false, document: null });
    await expect(everySavedTableSpecIds('ds-1', 'proj-1')).resolves.toEqual(['only-project']);
  });

  it('falls back when the dataset list is only automated working copies', async () => {
    flowJson
      .mockResolvedValueOnce({
        specs: [
          { spec_id: 'd1', origin: 'client_deck' },
          { spec_id: 'o1', origin: 'audience_overview' },
        ],
      })
      .mockResolvedValueOnce({
        specs: [{ spec_id: 'project-saved' }],
      })
      .mockResolvedValueOnce({ has_document: false, document: null });
    await expect(everySavedTableSpecIds('ds-1', 'proj-1')).resolves.toEqual(['project-saved']);
  });

  it('drops report-linked deck scratch when the list is only automated copies', async () => {
    // Deck wrote insight pages into the Report; membership must stay empty
    // until the user saves a table (three project shapes).
    const shapes = [
      {
        dataset: [
          { spec_id: 'deck-a', origin: 'client_deck' },
          { spec_id: 'deck-b', origin: 'client_deck' },
          { spec_id: 'ov-1', origin: 'audience_overview' },
        ],
        project: [
          { spec_id: 'deck-a', origin: 'client_deck' },
          { spec_id: 'deck-b', origin: 'client_deck' },
        ],
        report: {
          pages: [
            { objects: [{ table_spec_id: 'deck-a' }] },
            { objects: [{ tableSpecId: 'deck-b' }] },
          ],
        },
        expect: [] as string[],
      },
      {
        dataset: Array.from({ length: 60 }, (_, i) => ({
          spec_id: `insight-${i}`,
          origin: 'client_deck' as const,
        })),
        project: [{ spec_id: 'user-reach', origin: 'tab_spec' }],
        report: {
          pages: Array.from({ length: 60 }, (_, i) => ({
            objects: [{ table_spec_id: `insight-${i}` }],
          })),
        },
        expect: ['user-reach'],
      },
      {
        dataset: [{ spec_id: 'ov-age', origin: 'audience_overview' }, { spec_id: 'saved-demog' }],
        project: [{ spec_id: 'saved-demog' }],
        report: {
          pages: [
            { objects: [{ table_spec_id: 'ov-age' }] },
            { objects: [{ tableSpecId: 'saved-demog' }] },
            { objects: [{ table_spec_id: 'orphan-report-only' }] },
          ],
        },
        expect: ['saved-demog', 'orphan-report-only'],
      },
    ];

    for (const shape of shapes) {
      flowJson.mockReset();
      const needsProjectFallback = !shape.dataset.some(
        row => !row.origin || row.origin === 'tab_spec' || row.origin === ''
      );
      // Dataset-only lists with a user save never hit the project route.
      if (needsProjectFallback) {
        flowJson
          .mockResolvedValueOnce({ specs: shape.dataset })
          .mockResolvedValueOnce({ specs: shape.project })
          .mockResolvedValueOnce({ has_document: true, document: shape.report });
      } else {
        flowJson
          .mockResolvedValueOnce({ specs: shape.dataset })
          .mockResolvedValueOnce({ has_document: true, document: shape.report });
      }
      await expect(everySavedTableSpecIds('ds-1', 'proj-1')).resolves.toEqual(shape.expect);
    }
  });
});

describe('bannerBookFromTables', () => {
  beforeEach(() => {
    flowJson.mockReset();
    downloadExport.mockClear();
  });

  it('POSTs a banner book then downloads via export_id', async () => {
    flowJson
      .mockResolvedValueOnce({
        has_document: true,
        document: {
          pages: [
            {
              id: 'p1',
              title: 'Reach',
              section: 'Insights',
              objects: [{ kind: 'table', table_spec_id: 'spec-1' }],
            },
          ],
        },
      })
      .mockResolvedValueOnce({ book: { id: 'book-1' } })
      .mockResolvedValueOnce({
        status: 'complete',
        export_id: 'exp-1',
        filename: 'audience-banner-book.xlsx',
      });
    await bannerBookFromTables('ds-1', 'audience', { pageIds: ['p1'] });
    expect(flowJson).toHaveBeenCalledWith('/datasets/ds-1/banner-books', {
      method: 'POST',
      body: JSON.stringify({ name: 'Banner book', spec_ids: ['spec-1'] }),
    });
    expect(flowJson).toHaveBeenCalledWith('/datasets/ds-1/banner-books/book-1/export.xlsx', {
      method: 'POST',
      body: JSON.stringify({ target_dataset_id: 'ds-1', mapping: {} }),
    });
    expect(downloadExport).toHaveBeenCalledWith('/exports/exp-1', 'audience-banner-book.xlsx');
  });

  it('posts every user-saved table when everySaved is set (drops deck working copies)', async () => {
    flowJson
      .mockResolvedValueOnce({
        specs: [
          { spec_id: 't1' },
          { spec_id: 't2' },
          { id: 't3' },
          { spec_id: 't4' },
          { spec_id: 't5' },
          { spec_id: 't6' },
          { spec_id: 't7' },
          { spec_id: 't8' },
          { spec_id: 'deck-x', origin: 'client_deck' },
          { spec_id: 'ov-y', origin: 'audience_overview' },
        ],
      })
      .mockResolvedValueOnce({ has_document: false, document: null })
      .mockResolvedValueOnce({ book: { id: 'book-all' } })
      .mockResolvedValueOnce({
        status: 'complete',
        export_id: 'exp-all',
        filename: 'overview-banner-book.xlsx',
      });
    const ready = await bannerBookFromTables('ds-1', 'overview', {
      projectId: 'proj-1',
      everySaved: true,
    });
    expect(flowJson).toHaveBeenCalledWith('/datasets/ds-1/tables');
    expect(flowJson).toHaveBeenCalledWith('/datasets/ds-1/banner-books', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Banner book',
        spec_ids: ['t1', 't2', 't3', 't4', 't5', 't6', 't7', 't8'],
      }),
    });
    expect(downloadExport).toHaveBeenCalledWith('/exports/exp-all', 'overview-banner-book.xlsx');
    expect(ready).toEqual({ exportId: 'exp-all', filename: 'overview-banner-book.xlsx' });
  });

  it('throws when there are no tables to export', async () => {
    flowJson
      .mockResolvedValueOnce({ has_document: false, document: null })
      .mockResolvedValueOnce({ specs: [] })
      .mockResolvedValueOnce({ has_document: false, document: null });
    await expect(bannerBookFromTables('ds-1', 'empty')).rejects.toThrow(/save a table/i);
    expect(downloadExport).not.toHaveBeenCalled();
  });
});

describe('workbookFromRunDocument', () => {
  it('sends the output tables to the report Excel export', async () => {
    const { downloadReportXlsx } = jest.requireMock('@/lib/report-export') as {
      downloadReportXlsx: jest.Mock;
    };
    downloadReportXlsx.mockClear();
    await workbookFromRunDocument(
      {
        title: 'Reach by region',
        op: 'banner_table',
        summary: 'North leads.',
        base: null,
        createdAt: '2026-11-26T00:00:00Z',
        tables: [
          {
            title: 'Reach by region',
            columns: ['Stub', 'Total'],
            rows: [['North', '41%']],
          },
        ],
        checks: [],
        script: '',
      },
      'reach-by-region',
      { datasetId: 'ds-1' }
    );
    expect(downloadReportXlsx).toHaveBeenCalledTimes(1);
    const [report, options] = downloadReportXlsx.mock.calls[0];
    expect(report.meta.title).toBe('reach-by-region');
    expect(report.tables[0].rows).toEqual([['North', '41%']]);
    expect(options).toEqual({ datasetId: 'ds-1' });
  });
});

describe('grouped report page picker', () => {
  it('builds Summary / Insights / Appendix groups for the export dialog', () => {
    const pages = pagesFromReportDocument({
      pages: [
        { id: 's1', title: 'Study intro', section: 'Executive summary' },
        { id: 'i1', title: 'Region mix', section: 'Insights' },
        { id: 'a1', title: 'Q1 Region', section: 'Appendix' },
      ],
    });
    const groups = groupReportExportPages(pages);
    expect(groups.map(group => group.label)).toEqual([
      'Summary',
      'Insights',
      'Appendix, one per question',
    ]);
  });
});
