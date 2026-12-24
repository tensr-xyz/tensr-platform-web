import {
  bannerBookFileStem,
  bannerBookFromTables,
  bannerBookMembershipIds,
  clipboardItemsForOfficePaste,
  tableCellsFromHtml,
  tableCellsToPngBytes,
  tableHtmlToPngBlob,
  DEFAULT_EXCEL_OPTIONS,
  EXCEL_LAYOUT_CHOICES,
  EXCEL_TABLE_STYLE_CHOICES,
  deckBatchPayload,
  deckBodyFromReport,
  deckButtonLabel,
  defaultPickedGroups,
  isSmallGroup,
  makeCopiesLabel,
  SMALL_GROUP_BASE,
  excelOptionsPayload,
  excelSectionsFromReportDocument,
  everySavedTableRefs,
  everySavedTableSpecIds,
  filterUserSavedTableRows,
  isUserSavedTableRow,
  overviewBannerBookArgs,
  type SavedTableListRow,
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
const downloadJobFile = jest.fn(async () => undefined);

jest.mock('@/lib/flow-api', () => ({
  flowJson: (...args: unknown[]) => flowJson(...args),
}));

jest.mock('@/components/flow/survey-screens', () => ({
  downloadExport: (...args: unknown[]) => downloadExport(...args),
}));

jest.mock('@/lib/dataset-job', () => ({
  downloadJobFile: (...args: unknown[]) => downloadJobFile(...args),
}));

describe('reportExportFormatMeta', () => {
  it('lists Word, PowerPoint, Excel, PDF editions, Markdown, CSV, SPSS, Stata and scripts (Paper 6i, TEN-158)', () => {
    const formats = reportExportFormatMeta();
    expect(formats.map(item => item.id)).toEqual([
      'docx',
      'pptx',
      'gslides',
      'xlsx',
      'pdf',
      'print_book',
      'narrative',
      'portrait',
      'md',
      'csv',
      'sav',
      'dta',
      'scripts',
    ]);
    expect(formats.find(item => item.id === 'gslides')?.label).toBe('Google Slides');
    expect(formats.find(item => item.id === 'pdf')?.note).toMatch(/Fixed layout/i);
    expect(formats.find(item => item.id === 'print_book')?.label).toMatch(/Print table book/i);
    expect(formats.find(item => item.id === 'narrative')?.label).toMatch(/Narrative PDF/i);
    expect(formats.find(item => item.id === 'portrait')?.label).toMatch(/Portrait reading/i);
    expect(formats.find(item => item.id === 'md')?.label).toBe('Markdown');
    expect(formats.find(item => item.id === 'md')?.note).toMatch(/Read as text/i);
    expect(formats.find(item => item.id === 'csv')?.ext).toBe('.CSV');
    expect(formats.find(item => item.id === 'sav')?.ext).toBe('.SAV + .SPS');
    expect(formats.find(item => item.id === 'sav')?.label).toBe('Data for SPSS');
    expect(formats.find(item => item.id === 'dta')?.label).toBe('Data for Stata');
    expect(formats.find(item => item.id === 'scripts')?.label).toMatch(/R, Python and SPSS/i);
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

  it('defaults a single-result export to compact (no Methods appendix) (TEN-251:C4)', () => {
    const body = JSON.parse(pipelineExportPayload({ runIds: ['run-1'], style: 'apa7' }));
    expect(body.include_methods).toBe(false);
  });

  it.each([0, 1, 3])(
    'sends decimals=%i so Word matches the preview override (TEN-251:C4/C5)',
    places => {
      const body = JSON.parse(
        pipelineExportPayload({ runIds: ['run-1'], style: 'apa7', decimals: places })
      );
      expect(body.decimals).toBe(places);
    }
  );

  it('omits decimals when following the style default', () => {
    const body = JSON.parse(
      pipelineExportPayload({ runIds: ['run-1'], style: 'spss', decimals: null })
    );
    expect(body).not.toHaveProperty('decimals');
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
    expect(body.options).toEqual({ headline: true });
  });

  it('can leave commentary alone', () => {
    const body = JSON.parse(
      deckBatchPayload({ specIds: ['a'], groupColumn: 'c', values: ['x'], commentary: false })
    );
    expect(body.options).toEqual({ headline: false });
  });
});

describe('one copy per group picker', () => {
  it.each([
    [
      { North: 412, Midlands: 388, Wales: 38 },
      { North: true, Midlands: true, Wales: false },
    ],
    [
      { A: SMALL_GROUP_BASE, B: SMALL_GROUP_BASE - 1 },
      { A: true, B: false },
    ],
    [{ UK: 1200 }, { UK: true }],
    [{}, { x: true }],
  ])('starts small bases unticked: %j', (counts, expected) => {
    const values = Object.keys(expected);
    expect(defaultPickedGroups(values, counts)).toEqual(expected);
  });

  it('treats an unknown count as fine, not small', () => {
    expect(isSmallGroup(undefined)).toBe(false);
    expect(isSmallGroup(0)).toBe(true);
  });

  it.each([
    [0, 'Make 0 copies'],
    [1, 'Make 1 copy'],
    [4, 'Make 4 copies'],
  ])('labels the button for %i groups', (count, label) => {
    expect(makeCopiesLabel(count)).toBe(label);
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

  it('forwards an active report filter so Overview Excel matches the report (TEN-152)', () => {
    const picks = [{ column: 'region', values: ['London'] }];
    expect(
      overviewBannerBookArgs({
        datasetId: 'ds-4',
        projectName: 'Wave 4',
        reportFilter: picks,
      })
    ).toEqual({
      datasetId: 'ds-4',
      stem: 'Wave-4',
      opts: { everySaved: true, reportFilter: picks },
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
  it('counts every report table, not only user saves, across three project shapes', () => {
    // Deck-only project: key findings are all deck tables, none user-saved.
    const deckOnly = ['Reach by market', 'Reach by age', 'Sector by seniority'].map((label, i) => ({
      spec_id: `deck-${i}`,
      origin: 'client_deck',
      label,
      table_number: i + 1,
    }));
    expect(bannerBookMembershipIds({ listRows: deckOnly })).toEqual(['deck-0', 'deck-1', 'deck-2']);

    // Overview + saved mix: saved tables stay, overview tables count too.
    expect(
      bannerBookMembershipIds({
        listRows: [
          { spec_id: 'ov-age', origin: 'audience_overview', label: 'Age by gender' },
          { spec_id: 'saved-a', origin: 'tab_spec', label: 'Spend bands' },
          { id: 'saved-b', label: 'Awareness' },
        ],
      })
    ).toEqual(['ov-age', 'saved-a', 'saved-b']);

    // Weighted set table on a Report page, no origin marker at all.
    expect(
      bannerBookMembershipIds({
        listRows: [{ spec_id: 'set-1', label: 'Titles read' }, { spec_id: '' }],
        reportDocument: { pages: [{ objects: [{ table_spec_id: 'set-1' }] }] },
      })
    ).toEqual(['set-1']);
    expect(bannerBookMembershipIds({ listRows: [] })).toEqual([]);
    expect(bannerBookMembershipIds({})).toEqual([]);
  });

  it('keeps one current copy per title when a deck was rebuilt', () => {
    // Later run (higher T) wins; title match ignores case and spacing.
    const rows = [
      ...Array.from({ length: 6 }, (_, i) => ({
        spec_id: `old-${i}`,
        origin: 'client_deck',
        label: `Question ${i}`,
        table_number: i + 1,
      })),
      ...Array.from({ length: 6 }, (_, i) => ({
        spec_id: `new-${i}`,
        origin: 'client_deck',
        label: `  QUESTION   ${i} `,
        table_number: i + 20,
      })),
    ];
    expect(bannerBookMembershipIds({ listRows: rows })).toEqual(
      Array.from({ length: 6 }, (_, i) => `new-${i}`)
    );

    // The copy linked on a Report page beats a higher-numbered one that is not.
    expect(
      bannerBookMembershipIds({
        listRows: rows,
        reportDocument: { pages: [{ objects: [{ table_spec_id: 'old-3' }] }] },
      })
    ).toEqual(
      ['new-0', 'new-1', 'new-2', 'old-3', 'new-4', 'new-5'].sort(
        (x, y) => rows.findIndex(r => r.spec_id === x) - rows.findIndex(r => r.spec_id === y)
      )
    );

    // A saved table is never dropped for an automated copy with its title,
    // and unlabelled automated rows are kept (nothing to match them on).
    expect(
      bannerBookMembershipIds({
        listRows: [
          { spec_id: 'saved', origin: 'tab_spec', label: 'Brand reach' },
          { spec_id: 'deck-same', origin: 'client_deck', label: 'brand reach', table_number: 9 },
          { spec_id: 'deck-blank', origin: 'client_deck', label: '' },
        ],
      })
    ).toEqual(['saved', 'deck-blank']);
  });
});

describe('bannerBookMembershipIds · older versions of a table', () => {
  const def = (
    banners: string[],
    statistics: string[] = ['column_proportion'],
    stub = '["age"]',
    scope = '{}'
  ) => ({
    stub_key: stub,
    scope_key: scope,
    banners,
    statistics,
  });

  it('replaces a table missing the audience column with its rebuild, across three shapes', () => {
    // Demographics: Total-only then Total + audience.
    expect(
      bannerBookMembershipIds({
        listRows: [
          {
            spec_id: 'old',
            origin: 'tab_spec',
            label: 'Age by Total',
            table_number: 3,
            definition: def([]),
          },
          {
            spec_id: 'new',
            origin: 'tab_spec',
            label: 'Age by Market',
            table_number: 8,
            definition: def(['m']),
          },
        ],
      })
    ).toEqual(['new']);
    // Same banner, the rebuild added Horz % and Index.
    expect(
      bannerBookMembershipIds({
        listRows: [
          {
            spec_id: 'a',
            label: 'Role',
            table_number: 9,
            definition: def(['r'], ['column_proportion', 'index']),
          },
          {
            spec_id: 'b',
            label: 'Role',
            table_number: 2,
            definition: def(['r'], ['column_proportion']),
          },
        ],
      })
    ).toEqual(['a']);
    // Equal copies: the Report-linked one wins over a higher T.
    expect(
      bannerBookMembershipIds({
        listRows: [
          { spec_id: 'x', label: 'Sector', table_number: 1, definition: def(['r']) },
          { spec_id: 'y', label: 'Sector ', table_number: 6, definition: def(['r']) },
        ],
        reportDocument: { pages: [{ objects: [{ table_spec_id: 'x' }] }] },
      })
    ).toEqual(['x']);
  });

  it('keeps tables that count different people or different audiences', () => {
    expect(
      bannerBookMembershipIds({
        listRows: [
          { spec_id: 'us', label: 'Reach', definition: def(['us'], undefined, '["s"]') },
          { spec_id: 'uk', label: 'Reach', definition: def(['uk'], undefined, '["s"]') },
          {
            spec_id: 'men',
            label: 'Reach',
            definition: def(['us'], undefined, '["s"]', '{"filter":1}'),
          },
          { spec_id: 'nodef', label: 'Other' },
        ],
      })
    ).toEqual(['us', 'uk', 'men', 'nodef']);
  });

  it('never drops a saved table for a wider automated copy, but drops a covered deck copy', () => {
    expect(
      bannerBookMembershipIds({
        listRows: [
          { spec_id: 'mine', origin: 'tab_spec', label: 'Q', table_number: 1, definition: def([]) },
          {
            spec_id: 'deck',
            origin: 'client_deck',
            label: 'Q wide',
            table_number: 5,
            definition: def(['m']),
          },
        ],
      })
    ).toEqual(['mine', 'deck']);
    expect(
      bannerBookMembershipIds({
        listRows: [
          {
            spec_id: 'deck',
            origin: 'client_deck',
            label: 'Q',
            table_number: 1,
            definition: def([]),
          },
          {
            spec_id: 'mine',
            origin: 'tab_spec',
            label: 'Q wide',
            table_number: 5,
            definition: def(['m']),
          },
        ],
      })
    ).toEqual(['mine']);
  });
});

function mockRoutes(routes: Record<string, unknown>) {
  flowJson.mockImplementation(async (path: string) => {
    if (path in routes) {
      const value = routes[path];
      if (value instanceof Error) throw value;
      return value;
    }
    throw new Error(`unmocked ${path}`);
  });
}

describe('everySavedTableSpecIds', () => {
  beforeEach(() => {
    flowJson.mockReset();
  });

  it('returns every dataset table id and reads the Report document', async () => {
    mockRoutes({
      '/datasets/ds-1/tables': {
        specs: [{ spec_id: 't1' }, { id: 't2' }, { spec_id: 't1' }, { spec_id: '' }],
      },
      '/datasets/ds-1/report/document': { has_document: false },
    });
    await expect(everySavedTableSpecIds('ds-1', 'proj-1')).resolves.toEqual(['t1', 't2']);
    expect(flowJson).toHaveBeenCalledWith('/datasets/ds-1/tables');
  });

  it('includes deck key-finding tables and drops older copies across three shapes', async () => {
    mockRoutes({
      '/datasets/ds-media/tables': {
        specs: [
          { spec_id: 'user-reach', label: 'Reach' },
          { spec_id: 'deck-1', origin: 'client_deck', label: 'Market', table_number: 2 },
          { spec_id: 'deck-1-old', origin: 'client_deck', label: 'Market', table_number: 1 },
          { spec_id: 'ov-age', origin: 'audience_overview', label: 'Age', table_number: 3 },
        ],
      },
      '/datasets/ds-media/report/document': new Error('404'),
    });
    await expect(everySavedTableSpecIds('ds-media', 'proj-1')).resolves.toEqual([
      'user-reach',
      'deck-1',
      'ov-age',
    ]);

    mockRoutes({
      '/datasets/ds-deck/tables': {
        specs: Array.from({ length: 12 }, (_, i) => ({
          spec_id: `d${i}`,
          origin: 'client_deck',
          label: `Table ${i}`,
          table_number: i + 1,
        })),
      },
      '/datasets/ds-deck/report/document': { has_document: false },
    });
    await expect(everySavedTableSpecIds('ds-deck')).resolves.toHaveLength(12);

    mockRoutes({
      '/datasets/ds-1/tables': new Error('500'),
      '/api/projects/proj-1/tables': {
        specs: [
          { spec_id: 'proj-user', origin: '', label: 'A' },
          { spec_id: 'proj-deck', origin: 'client_deck', label: 'B' },
          { id: 'proj-tab', origin: 'tab_spec', label: 'C' },
        ],
      },
      '/datasets/ds-1/report/document': { has_document: false },
    });
    await expect(everySavedTableSpecIds('ds-1', 'proj-1')).resolves.toEqual([
      'proj-user',
      'proj-deck',
      'proj-tab',
    ]);
  });

  it('prefers the Report-linked copy of a title', async () => {
    mockRoutes({
      '/datasets/ds-1/tables': {
        specs: [
          { spec_id: 'a-old', origin: 'client_deck', label: 'Reach', table_number: 1 },
          { spec_id: 'a-new', origin: 'client_deck', label: 'Reach', table_number: 9 },
        ],
      },
      '/datasets/ds-1/report/document': {
        has_document: true,
        document: { pages: [{ objects: [{ table_spec_id: 'a-old' }] }] },
      },
    });
    await expect(everySavedTableSpecIds('ds-1')).resolves.toEqual(['a-old']);
  });

  it('falls back to the project list when the dataset list is empty', async () => {
    mockRoutes({
      '/datasets/ds-1/tables': { specs: [] },
      '/api/projects/proj-1/tables': { specs: [{ spec_id: 'only-project' }] },
      '/datasets/ds-1/report/document': { has_document: false },
    });
    await expect(everySavedTableSpecIds('ds-1', 'proj-1')).resolves.toEqual(['only-project']);
  });
});

describe('everySavedTableRefs across the files of a project', () => {
  beforeEach(() => {
    flowJson.mockReset();
  });

  it('holds the tables of every file the Overview card counts, each with its file', async () => {
    mockRoutes({
      '/datasets/ds-new/tables': {
        specs: [{ spec_id: 'n1', label: 'Latest', table_number: 9, origin: 'tab_spec' }],
      },
      '/api/projects/proj-1/tables': {
        specs: [
          {
            spec_id: 'n1',
            label: 'Latest',
            table_number: 9,
            dataset_id: 'ds-new',
            origin: 'tab_spec',
          },
          {
            spec_id: 'o1',
            label: 'Survey one',
            table_number: 1,
            dataset_id: 'ds-old',
            origin: 'client_deck',
          },
          {
            spec_id: 'o2',
            label: 'Survey two',
            table_number: 2,
            dataset_id: 'ds-old',
            origin: 'client_deck',
          },
          {
            spec_id: 'm1',
            label: 'Mid',
            table_number: 5,
            dataset_id: 'ds-mid',
            origin: 'tab_spec',
          },
        ],
      },
      '/datasets/ds-new/report/document': { has_document: false },
    });
    await expect(everySavedTableRefs('ds-new', 'proj-1')).resolves.toEqual([
      { spec_id: 'n1', dataset_id: 'ds-new' },
      { spec_id: 'o1', dataset_id: 'ds-old' },
      { spec_id: 'o2', dataset_id: 'ds-old' },
      { spec_id: 'm1', dataset_id: 'ds-mid' },
    ]);
  });

  it('counts the same tables as the card for three project shapes', async () => {
    const shapes: Array<{ rows: SavedTableListRow[]; expected: number }> = [
      {
        rows: Array.from({ length: 30 }, (_, i) => ({
          spec_id: `s${i}`,
          label: `Question ${i}`,
          table_number: i + 1,
          origin: 'client_deck',
          dataset_id: i < 25 ? 'ds-a' : 'ds-b',
        })),
        expected: 30,
      },
      {
        rows: [
          {
            spec_id: 'x1',
            label: 'Age',
            table_number: 1,
            origin: 'client_deck',
            dataset_id: 'ds-a',
          },
          {
            spec_id: 'x2',
            label: 'Age',
            table_number: 7,
            origin: 'client_deck',
            dataset_id: 'ds-b',
          },
          { spec_id: 'x3', label: 'Region', table_number: 2, origin: '', dataset_id: 'ds-a' },
        ],
        expected: 2,
      },
      { rows: [{ spec_id: 'solo', label: 'Only', dataset_id: 'ds-b' }], expected: 1 },
    ];
    for (const shape of shapes) {
      mockRoutes({
        '/datasets/ds-b/tables': new Error('500'),
        '/api/projects/p/tables': { specs: shape.rows },
        '/datasets/ds-b/report/document': { has_document: false },
      });
      const refs = await everySavedTableRefs('ds-b', 'p');
      const card = bannerBookMembershipIds({ listRows: shape.rows, reportDocument: null });
      expect(refs.map(ref => ref.spec_id)).toEqual(card);
      expect(refs).toHaveLength(shape.expected);
      for (const ref of refs) {
        const row = shape.rows.find(item => item.spec_id === ref.spec_id);
        expect(ref.dataset_id).toBe(row?.dataset_id);
      }
    }
  });

  it('posts the file of each table so the API can load them all', async () => {
    mockRoutes({
      '/datasets/ds-2/tables': { specs: [{ spec_id: 'b1', label: 'B' }] },
      '/api/projects/proj-9/tables': {
        specs: [{ spec_id: 'a1', label: 'A', dataset_id: 'ds-1', table_number: 1 }],
      },
      '/datasets/ds-2/report/document': { has_document: false },
      '/datasets/ds-2/banner-books': { book: { id: 'book-x' } },
      '/datasets/ds-2/banner-books/book-x/export.xlsx': {
        status: 'complete',
        export_id: 'exp-x',
        filename: 'book.xlsx',
        download_url: 'https://files.example/book.xlsx',
      },
    });
    await bannerBookFromTables('ds-2', 'x', { projectId: 'proj-9', everySaved: true });
    const post = flowJson.mock.calls.find(call => call[0] === '/datasets/ds-2/banner-books');
    const body = JSON.parse(post?.[1].body as string);
    expect(body.spec_refs).toEqual([
      { spec_id: 'b1', dataset_id: 'ds-2' },
      { spec_id: 'a1', dataset_id: 'ds-1' },
    ]);
  });
});

describe('bannerBookFromTables', () => {
  beforeEach(() => {
    flowJson.mockReset();
    downloadExport.mockClear();
    downloadJobFile.mockClear();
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
        download_url: 'https://files.example/audience-banner-book.xlsx',
      });
    await bannerBookFromTables('ds-1', 'audience', { pageIds: ['p1'] });
    expect(flowJson).toHaveBeenCalledWith('/datasets/ds-1/banner-books', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Banner book',
        spec_ids: ['spec-1'],
        exact_specs: true,
      }),
    });
    const exportCall = flowJson.mock.calls.find(args =>
      String(args[0]).endsWith('/banner-books/book-1/export.xlsx')
    );
    expect(exportCall).toBeTruthy();
    const exportBody = JSON.parse(String((exportCall?.[1] as { body: string }).body));
    expect(exportBody).toMatchObject({
      target_dataset_id: 'ds-1',
      mapping: {},
      exact_pages: true,
      page_ids: ['p1'],
    });
    expect(exportBody.report_document).toEqual({
      pages: [
        {
          id: 'p1',
          title: 'Reach',
          section: 'Insights',
          objects: [{ kind: 'table', table_spec_id: 'spec-1' }],
        },
      ],
    });
    expect(downloadJobFile).toHaveBeenCalledWith(
      {
        download_url: 'https://files.example/audience-banner-book.xlsx',
        filename: 'audience-banner-book.xlsx',
      },
      'audience-banner-book.xlsx'
    );
  });

  it.each([
    {
      name: 'run-linked page without a saved table id',
      pages: [
        {
          id: 'd2',
          title: 'Publisher × Country',
          section: 'Insights',
          objects: [{ kind: 'table', run_id: 'run-ft' }],
        },
        {
          id: 'early',
          title: 'Income',
          section: 'Insights',
          objects: [{ kind: 'table', table_spec_id: 'spec-income' }],
        },
      ],
      pageIds: ['d2'],
      wantSpecs: [] as string[],
    },
    {
      name: 'mid-list saved table, not the first saves',
      pages: [
        {
          id: 'p1',
          title: 'First',
          section: 'Insights',
          objects: [{ kind: 'table', table_spec_id: 'spec-1' }],
        },
        {
          id: 'p9',
          title: 'Ninth',
          section: 'Insights',
          objects: [{ kind: 'table', table_spec_id: 'spec-9' }],
        },
      ],
      pageIds: ['p9'],
      wantSpecs: ['spec-9'],
    },
    {
      name: 'two ticked pages keep page order and drop the unticked save',
      pages: [
        {
          id: 'a',
          title: 'A',
          section: 'Insights',
          objects: [{ kind: 'table', table_spec_id: 'spec-a' }],
        },
        {
          id: 'b',
          title: 'B',
          section: 'Insights',
          objects: [{ kind: 'chart', table_spec_id: 'spec-b' }],
        },
        {
          id: 'c',
          title: 'C',
          section: 'Insights',
          objects: [{ kind: 'table', table_spec_id: 'spec-c' }],
        },
      ],
      pageIds: ['b', 'a'],
      // Document order among the ticked pages (not click order).
      wantSpecs: ['spec-a', 'spec-b'],
    },
  ])(
    'Report Export Excel uses ticked pages only ($name)',
    async ({ pages, pageIds, wantSpecs }) => {
      mockRoutes({
        '/datasets/ds-1/report/document': { has_document: true, document: { pages } },
        '/datasets/ds-1/banner-books': { book: { id: 'book-pages' } },
        '/datasets/ds-1/banner-books/book-pages/export.xlsx': {
          status: 'complete',
          export_id: 'exp-pages',
          filename: 'pages-banner-book.xlsx',
          download_url: 'https://files.example/pages-banner-book.xlsx',
        },
        '/datasets/ds-1/tables': {
          specs: [
            { spec_id: 'spec-1', label: 'First', table_number: 1 },
            { spec_id: 'spec-6', label: 'Sixth', table_number: 6 },
            { spec_id: 'spec-7', label: 'Seventh', table_number: 7 },
            { spec_id: 'spec-income', label: 'Income', table_number: 1 },
          ],
        },
      });
      await bannerBookFromTables('ds-1', 'report', { pageIds });
      const saveCall = flowJson.mock.calls.find(
        args => String(args[0]) === '/datasets/ds-1/banner-books'
      );
      const saveBody = JSON.parse(String((saveCall?.[1] as { body: string }).body));
      expect(saveBody.exact_specs).toBe(true);
      expect(saveBody.spec_ids).toEqual(wantSpecs);
      // Must not fall back to the project's early saved tables.
      expect(saveBody.spec_ids).not.toEqual(expect.arrayContaining(['spec-1', 'spec-6', 'spec-7']));
      const exportCall = flowJson.mock.calls.find(args =>
        String(args[0]).endsWith('/banner-books/book-pages/export.xlsx')
      );
      const exportBody = JSON.parse(String((exportCall?.[1] as { body: string }).body));
      expect(exportBody.exact_pages).toBe(true);
      expect(exportBody.page_ids).toEqual(pageIds);
      expect(exportBody.report_document).toEqual({ pages });
      // everySaved membership list must not be consulted for a page-ticked export.
      expect(flowJson.mock.calls.some(args => String(args[0]) === '/datasets/ds-1/tables')).toBe(
        false
      );
    }
  );

  it('posts every report table when everySaved is set (saved plus key findings)', async () => {
    mockRoutes({
      '/datasets/ds-1/tables': {
        specs: [
          { spec_id: 't1', label: 'One' },
          { id: 't2', label: 'Two' },
          { spec_id: 'deck-x', origin: 'client_deck', label: 'Market', table_number: 4 },
          { spec_id: 'deck-x-old', origin: 'client_deck', label: 'Market', table_number: 2 },
          { spec_id: 'ov-y', origin: 'audience_overview', label: 'Age', table_number: 5 },
        ],
      },
      '/datasets/ds-1/report/document': { has_document: false },
      '/datasets/ds-1/banner-books': { book: { id: 'book-all' } },
      '/datasets/ds-1/banner-books/book-all/export.xlsx': {
        status: 'complete',
        export_id: 'exp-all',
        filename: 'overview-banner-book.xlsx',
        download_url: 'https://files.example/overview-banner-book.xlsx',
      },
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
        spec_ids: ['t1', 't2', 'deck-x', 'ov-y'],
        spec_refs: [
          { spec_id: 't1', dataset_id: 'ds-1' },
          { spec_id: 't2', dataset_id: 'ds-1' },
          { spec_id: 'deck-x', dataset_id: 'ds-1' },
          { spec_id: 'ov-y', dataset_id: 'ds-1' },
        ],
      }),
    });
    expect(downloadJobFile).toHaveBeenCalledWith(
      {
        download_url: 'https://files.example/overview-banner-book.xlsx',
        filename: 'overview-banner-book.xlsx',
      },
      'overview-banner-book.xlsx'
    );
    expect(ready).toEqual({
      exportId: 'exp-all',
      filename: 'overview-banner-book.xlsx',
      downloadUrl: 'https://files.example/overview-banner-book.xlsx',
    });
  });

  it('throws when there are no tables to export', async () => {
    flowJson
      .mockResolvedValueOnce({ has_document: false, document: null })
      .mockResolvedValueOnce({ specs: [] });
    await expect(bannerBookFromTables('ds-1', 'empty')).rejects.toThrow(/save a table/i);
    expect(downloadJobFile).not.toHaveBeenCalled();
  });

  it.each([
    {
      name: 'one region answer',
      filter: [{ column: 'region', values: ['North'] }],
    },
    {
      name: 'two questions',
      filter: [
        { column: 'age', values: ['18-34'] },
        { column: 'sex', values: ['Female'] },
      ],
    },
    {
      name: 'JSON string from the report filter store',
      filter: JSON.stringify([{ column: 'wave', values: ['4'] }]),
      want: [{ column: 'wave', values: ['4'] }],
    },
  ])('POSTs report_filter on export.xlsx for $name (TEN-152)', async ({ filter, want }) => {
    mockRoutes({
      '/datasets/ds-1/tables': { specs: [{ spec_id: 't1', label: 'One' }] },
      '/datasets/ds-1/banner-books': { book: { id: 'book-f' } },
      '/datasets/ds-1/banner-books/book-f/export.xlsx': {
        status: 'complete',
        export_id: 'exp-f',
        filename: 'filtered-banner-book.xlsx',
        download_url: 'https://files.example/filtered-banner-book.xlsx',
      },
    });
    await bannerBookFromTables('ds-1', 'filtered', {
      everySaved: true,
      reportFilter: filter,
    });
    const exportCall = flowJson.mock.calls.find(call =>
      String(call[0]).endsWith('/banner-books/book-f/export.xlsx')
    );
    const body = JSON.parse(String(exportCall?.[1]?.body || '{}'));
    expect(body.report_filter).toEqual(want || filter);
    expect(body.target_dataset_id).toBe('ds-1');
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

describe('Excel export options', () => {
  const page = (id: string, title: string, section: string, specId?: string) => ({
    id,
    title,
    section,
    objects: specId ? [{ kind: 'table', table_spec_id: specId }] : [],
  });

  it('sends every choice in the snake_case shape the API reads', () => {
    expect(excelOptionsPayload(DEFAULT_EXCEL_OPTIONS)).toEqual({
      contents: true,
      layout: 'sheet_per_table',
      hide_net_sum_rows: false,
      significance_letters: true,
      repeat_headings: true,
      table_style: 'TableStyleMedium2',
    });
    expect(
      excelOptionsPayload({
        contents: false,
        layout: 'one_sheet',
        hideNetSumRows: true,
        significanceLetters: false,
        repeatHeadings: false,
        tableStyle: '',
      })
    ).toEqual({
      contents: false,
      layout: 'one_sheet',
      hide_net_sum_rows: true,
      significance_letters: false,
      repeat_headings: false,
      table_style: '',
    });
  });

  it.each([
    {
      name: 'brand preference scorecard',
      layout: 'scorecard' as const,
      style: 'TableStyleMedium9' as const,
    },
    {
      name: 'reach grid with no table look',
      layout: 'scorecard' as const,
      style: '' as const,
    },
    {
      name: 'satisfaction sheet per table with dark style',
      layout: 'sheet_per_table' as const,
      style: 'TableStyleDark2' as const,
    },
  ])('posts scorecard layout and table style ($name)', async ({ layout, style }) => {
    flowJson.mockReset();
    flowJson
      .mockResolvedValueOnce({
        has_document: true,
        document: {
          pages: [page('p1', 'Reach', 'Insights', 'spec-1')],
        },
      })
      .mockResolvedValueOnce({ book: { id: 'book-1' } })
      .mockResolvedValueOnce({
        status: 'complete',
        export_id: 'exp-1',
        filename: 'b.xlsx',
        download_url: 'https://files.example/b.xlsx',
      });
    await bannerBookFromTables('ds-1', 'b', {
      excel: { ...DEFAULT_EXCEL_OPTIONS, layout, tableStyle: style },
    });
    const call = flowJson.mock.calls.find(args =>
      String(args[0]).endsWith('/banner-books/book-1/export.xlsx')
    );
    const sent = JSON.parse(String((call?.[1] as { body: string }).body));
    expect(sent.excel_options.layout).toBe(layout);
    expect(sent.excel_options.table_style).toBe(style);
  });

  it('lists Scorecard among Excel layout choices (Paper TEN-138)', () => {
    expect(EXCEL_LAYOUT_CHOICES.map(item => item.id)).toContain('scorecard');
    expect(EXCEL_LAYOUT_CHOICES.find(item => item.id === 'scorecard')?.label).toBe('Scorecard');
    expect(EXCEL_TABLE_STYLE_CHOICES.some(item => item.value === 'TableStyleMedium2')).toBe(true);
  });

  it('sends sections only for the sheet-per-section layout', () => {
    const sections = [{ title: 'Insights', spec_ids: ['a', 'b'] }];
    const withSections = excelOptionsPayload(
      { ...DEFAULT_EXCEL_OPTIONS, layout: 'sheet_per_section' },
      sections
    );
    expect(withSections.sections).toEqual(sections);
    expect(excelOptionsPayload(DEFAULT_EXCEL_OPTIONS, sections)).not.toHaveProperty('sections');
  });

  it.each([
    {
      name: 'uses the page section and keeps page order',
      pages: [
        page('p1', 'Awareness', 'Findings', 's1'),
        page('p2', 'Switching', 'Findings', 's2'),
        page('p3', 'Brand', 'Detail', 's3'),
      ],
      pageIds: undefined,
      expected: [
        { title: 'Findings', spec_ids: ['s1', 's2'] },
        { title: 'Detail', spec_ids: ['s3'] },
      ],
    },
    {
      name: 'falls back to the picker group when a page has no section',
      pages: [
        page('p1', 'Executive summary', '', undefined),
        page('p2', 'Insight one', '', 's1'),
        page('p3', 'Question 4 appendix', '', 's2'),
      ],
      pageIds: undefined,
      expected: [
        { title: 'Insights', spec_ids: ['s1'] },
        { title: 'Appendix', spec_ids: ['s2'] },
      ],
    },
    {
      name: 'only counts selected pages and drops a repeated table',
      pages: [
        page('p1', 'First', 'A', 's1'),
        page('p2', 'Second', 'A', 's1'),
        page('p3', 'Third', 'B', 's3'),
      ],
      pageIds: ['p2', 'p3'],
      expected: [
        { title: 'A', spec_ids: ['s1'] },
        { title: 'B', spec_ids: ['s3'] },
      ],
    },
  ])('sections: $name', ({ pages, pageIds, expected }) => {
    expect(excelSectionsFromReportDocument({ pages }, pageIds)).toEqual(expected);
  });

  it('returns no sections for an empty or missing report', () => {
    expect(excelSectionsFromReportDocument(null)).toEqual([]);
    expect(excelSectionsFromReportDocument({ pages: [] })).toEqual([]);
  });

  it('groups run-linked pages that have no saved table id', () => {
    const pages = [
      {
        id: 'p1',
        title: 'Themes',
        section: 'Findings',
        objects: [{ kind: 'table', run_id: 'run-themes' }],
      },
      {
        id: 'p2',
        title: 'Reach',
        section: 'Findings',
        objects: [{ kind: 'table', run_id: 'run-turf' }],
      },
    ];
    expect(excelSectionsFromReportDocument({ pages })).toEqual([
      { title: 'Findings', spec_ids: ['run-themes', 'run-turf'] },
    ]);
  });

  it.each([
    { layout: 'one_sheet' as const, hasSections: false },
    { layout: 'sheet_per_section' as const, hasSections: true },
  ])(
    'posts the chosen options with the banner book export ($layout)',
    async ({ layout, hasSections }) => {
      flowJson.mockReset();
      flowJson
        .mockResolvedValueOnce({
          has_document: true,
          document: {
            pages: [
              page('p1', 'Reach', 'Insights', 'spec-1'),
              page('p2', 'Other', 'Detail', 'spec-2'),
            ],
          },
        })
        .mockResolvedValueOnce({ book: { id: 'book-1' } })
        .mockResolvedValueOnce({
          status: 'complete',
          export_id: 'exp-1',
          filename: 'b.xlsx',
          download_url: 'https://files.example/b.xlsx',
        });
      await bannerBookFromTables('ds-1', 'b', {
        excel: { ...DEFAULT_EXCEL_OPTIONS, layout, hideNetSumRows: true },
      });
      const call = flowJson.mock.calls.find(args =>
        String(args[0]).endsWith('/banner-books/book-1/export.xlsx')
      );
      const sent = JSON.parse(String((call?.[1] as { body: string }).body));
      expect(sent.excel_options.layout).toBe(layout);
      expect(sent.excel_options.hide_net_sum_rows).toBe(true);
      if (hasSections) {
        expect(sent.excel_options.sections).toEqual([
          { title: 'Insights', spec_ids: ['spec-1'] },
          { title: 'Detail', spec_ids: ['spec-2'] },
        ]);
      } else {
        expect(sent.excel_options).not.toHaveProperty('sections');
      }
    }
  );
});

describe('deckButtonLabel', () => {
  const base = { loading: false, selectedPages: 0, totalPages: 0, chosenTables: 0, totalTables: 0 };

  it('counts the Report pages that are ticked out of all of them', () => {
    expect(deckButtonLabel({ ...base, selectedPages: 19, totalPages: 19 })).toBe(
      'Export .pptx · 19 of 19 pages'
    );
    expect(deckButtonLabel({ ...base, selectedPages: 3, totalPages: 12 })).toBe(
      'Export .pptx · 3 of 12 pages'
    );
    expect(deckButtonLabel({ ...base, selectedPages: 0, totalPages: 7 })).toBe(
      'Export .pptx · 0 of 7 pages'
    );
    expect(deckButtonLabel({ ...base, selectedPages: 1, totalPages: 1 })).toBe(
      'Export .pptx · 1 of 1 page'
    );
  });

  it('counts the listed findings when the Report has no pages', () => {
    expect(deckButtonLabel({ ...base, chosenTables: 3, totalTables: 3 })).toBe(
      'Export .pptx · 3 of 3 items'
    );
    expect(deckButtonLabel({ ...base, chosenTables: 1, totalTables: 4 })).toBe(
      'Export .pptx · 1 of 4 items'
    );
  });

  it('never shows 0 of 0, and shows no count while the Report is still being read', () => {
    expect(deckButtonLabel(base)).toBe('Export .pptx');
    expect(deckButtonLabel({ ...base, loading: true, chosenTables: 3, totalTables: 3 })).toBe(
      'Export .pptx'
    );
  });
});

describe('clipboardItemsForOfficePaste (TEN-138 C8)', () => {
  it.each([
    {
      label: 'table with image',
      html: '<table><tr><td>12%</td></tr></table>',
      plain: '12%',
      png: true,
    },
    {
      label: 'chart caption only',
      html: '<p>Reach by market</p>',
      plain: 'Reach by market',
      png: true,
    },
    {
      label: 'html without image',
      html: '<table><tr><th>Total</th></tr></table>',
      plain: 'Total',
      png: false,
    },
  ])('puts HTML and optional PNG on the clipboard item: $label', async ({ html, plain, png }) => {
    const item = await clipboardItemsForOfficePaste({
      html,
      plain,
      png: png ? new Blob(['png'], { type: 'image/png' }) : null,
    });
    const types = item.types as string[];
    expect(types).toEqual(
      expect.arrayContaining(
        png ? ['text/html', 'text/plain', 'image/png'] : ['text/html', 'text/plain']
      )
    );
    if (png) expect(types).toContain('image/png');
    else expect(types).not.toContain('image/png');
  });

  it('reads a copied table and can draw a PNG for Office paste', async () => {
    const html =
      '<table><tr><th>Theme</th><th>Weighted %</th></tr><tr><td>Taste</td><td>10.7</td></tr></table>';
    expect(tableCellsFromHtml(html)).toEqual([
      ['Theme', 'Weighted %'],
      ['Taste', '10.7'],
    ]);
    const bytes = tableCellsToPngBytes(tableCellsFromHtml(html));
    expect(Array.from(bytes.subarray(0, 8))).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
    const png = await tableHtmlToPngBlob(html);
    expect(png).not.toBeNull();
    expect(png?.type).toBe('image/png');
    const item = await clipboardItemsForOfficePaste({ html, plain: 'Taste 10.7', png });
    expect(item.types as string[]).toEqual(expect.arrayContaining(['text/html', 'image/png']));
  });
});

describe('deckBodyFromReport exports the Report as it stands (TEN-154)', () => {
  const page = (id: string, spec?: string) => ({
    id,
    title: id,
    objects: spec ? [{ kind: 'table', table_spec_id: spec }] : [{ kind: 'text', text: 'Words' }],
  });
  beforeEach(() => flowJson.mockReset());
  it.each([
    { label: 'two table pages', pages: [page('a', 's1'), page('b', 's2')] },
    { label: 'tables and text', pages: [page('t'), page('a', 's1'), page('e')] },
    { label: 'one table page', pages: [page('a', 's9')] },
  ])('asks for the document as shown: $label', async ({ pages }) => {
    flowJson.mockResolvedValue({ has_document: true, document: { pages } });
    const body = await deckBodyFromReport('ds-1');
    expect(body.exact_document).toBe(true);
    expect((body.report_document as { pages: unknown[] }).pages).toHaveLength(pages.length);
  });
  it('rebuilds from saved tables when the Report has no pages', async () => {
    flowJson
      .mockResolvedValueOnce({ has_document: false })
      .mockResolvedValueOnce({ specs: [{ spec_id: 's1' }] });
    const body = await deckBodyFromReport('ds-1');
    expect(body).not.toHaveProperty('exact_document');
    expect(body.spec_ids).toEqual(['s1']);
  });
});
