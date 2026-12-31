import type { ReactElement } from 'react';
import { createEvent, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { act } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { flowJson } from '@/lib/flow-api';
import { imageFileToDataUrl } from '@/lib/report-image-file';
import {
  formatPreviewCell,
  labelledPageTableFromRunTables,
  preferAffirmativeRowFirst,
  previewGridForTableObject,
  previewGridFromBannerBook,
  ReportEditor,
  shareBarsFromBannerBook,
} from './report-editor';
import { LAYOUT_ACTIONS } from '@/lib/report-canvas';
import { tablePreviewTitle } from '@/lib/report-document';
import { projectQueryKeys } from '@/lib/project-query-cache';
import { DEFAULT_TABLE_STYLE, normalizeTableEdits } from '@/lib/table-presentation';

jest.mock('@/lib/flow-api', () => {
  const flowJson = jest.fn();
  // TEN-287 page/live table reads use flowFetch; keep fixtures in sync with flowJson.
  const flowFetch = jest.fn(async (path: string, init?: RequestInit) => {
    const body = await flowJson(path, {
      method: init?.method,
      body: typeof init?.body === 'string' ? init.body : undefined,
    });
    return {
      ok: true,
      status: 200,
      statusText: 'OK',
      text: async () => JSON.stringify(body ?? {}),
    };
  });
  return {
    flowJson,
    flowFetch,
    readableApiError: (text: string, statusText = '', status = 0) =>
      text.trim() || statusText.trim() || `Request failed (${status})`,
  };
});

jest.mock('@/lib/report-image-file', () => ({
  ...jest.requireActual('@/lib/report-image-file'),
  imageFileToDataUrl: jest.fn(),
}));

const mockedFlowJson = flowJson as jest.MockedFunction<typeof flowJson>;

const defaultDocument = {
  ok: true,
  has_document: true,
  document: {
    pages: [
      {
        id: 'page-a',
        title: 'Finding',
        layout_id: 'title_and_content',
        objects: [
          {
            id: 'text-a',
            kind: 'text',
            frame: { x: 0.1, y: 0.1, w: 0.6, h: 0.2 },
            text: 'Awareness is up',
            text_style: { font_size_pt: 22, bold: true },
            z_index: 1,
          },
          {
            id: 'text-b',
            kind: 'text',
            frame: { x: 0.1, y: 0.4, w: 0.6, h: 0.2 },
            text: 'Second box',
            text_style: { font_size_pt: 14, bold: false },
            z_index: 2,
          },
          {
            id: 'table-a',
            kind: 'table',
            table_spec_id: 'spec-live',
            frame: { x: 0.08, y: 0.55, w: 0.84, h: 0.35 },
            table_style: { preset: 'default' },
            table_rules: [],
            table_edits: {},
            z_index: 3,
          },
        ],
      },
    ],
    default_labels: { net: 'NET', total: 'Total' },
  },
};

async function defaultFlowJson(path: string, init?: { method?: string; body?: string }) {
  if (String(path).includes('/tables/spec-live')) {
    return {
      ok: true,
      title: 'Frequency Table: Prompted awareness',
      base_label: 'Base: all respondents (1,204)',
      base_footer: 'Base: all respondents (1,204) · Weighted · Letters: 95% vs column',
      weight: { weight_aware: true, weighted_n: 1204, unweighted_n: 1204 },
      significance_display: 'column_letters',
      significance_alpha: 0.05,
      letters: [{ row: 'aware', col: 'young', letters: 'c' }],
      banner_columns: [
        { id: 'total', label: 'Total' },
        { id: 'young', label: '18–34' },
      ],
      rows: [
        {
          id: 'aware',
          label: 'Prompted awareness',
          cells: [
            { banner_id: 'total', percent: 62 },
            { banner_id: 'young', percent: 71 },
          ],
        },
        {
          id: 'considered',
          label: 'Considered',
          cells: [
            { banner_id: 'total', percent: 38 },
            { banner_id: 'young', percent: 29 },
          ],
        },
      ],
    };
  }
  if (/\/datasets\/[^/]+\/tables(\?.*)?$/.test(String(path))) {
    return {
      ok: true,
      specs: [
        { spec_id: 'spec-live', label: 'Awareness by age', number: 3 },
        { spec_id: 'spec-other', label: 'Brand use' },
      ],
    };
  }
  if (String(path).includes('/report/document') && (!init?.method || init.method === 'GET')) {
    return defaultDocument;
  }
  if (init?.method === 'PUT') {
    return { ok: true, document: JSON.parse(String(init.body || '{}')).document, n_pages: 1 };
  }
  return { ok: true };
}

function renderEditor(ui: ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

beforeEach(() => {
  mockedFlowJson.mockImplementation(defaultFlowJson as typeof flowJson);
});

describe('previewGridForTableObject presentation rules', () => {
  const emptyEdits = normalizeTableEdits({});

  it.each([
    {
      name: 'one-column Total ranks high then low',
      book: {
        banner_columns: [{ id: 'total', label: 'Total' }],
        rows: [
          {
            id: 'high',
            label: 'High',
            kind: 'category',
            cells: [{ banner_id: 'total', percent: 53.3 }],
          },
          {
            id: 'low',
            label: 'Low',
            kind: 'category',
            cells: [{ banner_id: 'total', percent: 49.7 }],
          },
          {
            id: 'base',
            label: 'Base',
            kind: 'base',
            cells: [{ banner_id: 'total', percent: null }],
          },
        ],
      },
      rules: [
        {
          id: 'rank-1',
          type: 'add_rank_column' as const,
          enabled: true,
          by: 'average',
          label: 'Rank',
          protectNets: true,
        },
      ],
      expectHeader: ['', 'Total', 'Rank'],
      expectRows: [
        ['High', '53.3%', '1'],
        ['Low', '49.7%', '2'],
        ['Base', '—', '—'],
      ],
    },
    {
      name: 'multi-banner difference uses labels not codes',
      book: {
        banner_columns: [
          { id: 'total', label: 'Total' },
          { id: 'north', label: 'North' },
          { id: 'south', label: 'South' },
        ],
        rows: [
          {
            id: 'aware',
            label: 'Aware',
            kind: 'category',
            cells: [
              { banner_id: 'total', percent: 40 },
              { banner_id: 'north', percent: 55 },
              { banner_id: 'south', percent: 25 },
            ],
          },
          {
            id: 'unaware',
            label: 'Unaware',
            kind: 'category',
            cells: [
              { banner_id: 'total', percent: 60 },
              { banner_id: 'north', percent: 45 },
              { banner_id: 'south', percent: 75 },
            ],
          },
        ],
      },
      rules: [
        {
          id: 'diff-1',
          type: 'add_difference_column' as const,
          enabled: true,
          statistic: 'percent' as const,
        },
      ],
      expectHeader: ['', 'Total', 'North', 'South', 'North − South'],
      expectRows: [
        ['Aware', '40%', '55%', '25%', '+30'],
        ['Unaware', '60%', '45%', '75%', '-30'],
      ],
    },
    {
      name: 'rank by named banner with NET left blank',
      book: {
        banner_columns: [
          { id: 'total', label: 'Total' },
          { id: 'buyers', label: 'Buyers' },
        ],
        rows: [
          {
            id: 'brand_x',
            label: 'Brand X',
            kind: 'category',
            cells: [
              { banner_id: 'total', percent: 22 },
              { banner_id: 'buyers', percent: 31 },
            ],
          },
          {
            id: 'brand_y',
            label: 'Brand Y',
            kind: 'category',
            cells: [
              { banner_id: 'total', percent: 18 },
              { banner_id: 'buyers', percent: 44 },
            ],
          },
          {
            id: 'net_top',
            label: 'NET Top brands',
            kind: 'net',
            cells: [
              { banner_id: 'total', percent: 40 },
              { banner_id: 'buyers', percent: 75 },
            ],
          },
        ],
      },
      rules: [
        {
          id: 'rank-buyers',
          type: 'add_rank_column' as const,
          enabled: true,
          by: 'buyers',
          label: 'Rank',
          protectNets: true,
        },
      ],
      expectHeader: ['', 'Total', 'Buyers', 'Rank'],
      expectRows: [
        ['Brand X', '22%', '31%', '2'],
        ['Brand Y', '18%', '44%', '1'],
        ['NET Top brands', '40%', '75%', '—'],
      ],
    },
  ])('applies rules on page preview for $name', ({ book, rules, expectHeader, expectRows }) => {
    const grid = previewGridForTableObject(book, {
      tableStyle: DEFAULT_TABLE_STYLE,
      tableRules: rules,
      tableEdits: emptyEdits,
    });
    expect(grid[0]).toEqual(expectHeader);
    expect(grid.slice(1)).toEqual(expectRows);
    expect(JSON.stringify(grid)).not.toMatch(/%1%|%2%/);
  });

  it.each([
    {
      name: 'span average on two banners',
      book: {
        banner_columns: [
          { id: 'total', label: 'Total', span: 'total' },
          { id: 'n', label: 'North', span: 'Region' },
          { id: 's', label: 'South', span: 'Region' },
        ],
        rows: [
          {
            id: 'yes',
            label: 'Yes',
            kind: 'category',
            cells: [
              { banner_id: 'total', percent: 50 },
              { banner_id: 'n', percent: 40 },
              { banner_id: 's', percent: 60 },
            ],
          },
          {
            id: 'no',
            label: 'No',
            kind: 'category',
            cells: [
              { banner_id: 'total', percent: 50 },
              { banner_id: 'n', percent: 60 },
              { banner_id: 's', percent: 40 },
            ],
          },
        ],
      },
      rules: [{ id: 'avg', type: 'add_span_average' as const, enabled: true }],
      expectHeader: ['', 'Total', 'North', 'South', 'Region · Average'],
      expectRows: [
        ['Yes', '50%', '40%', '60%', '50%'],
        ['No', '50%', '60%', '40%', '50%'],
      ],
    },
    {
      name: 'effective base row shows plain numbers',
      book: {
        banner_columns: [
          { id: 'total', label: 'Total' },
          { id: 'east', label: 'East' },
        ],
        rows: [
          {
            id: 'aware',
            label: 'Aware',
            kind: 'category',
            cells: [
              { banner_id: 'total', percent: 40, unweighted_n: 200 },
              { banner_id: 'east', percent: 55, unweighted_n: 90 },
            ],
          },
        ],
      },
      rules: [
        {
          id: 'eb',
          type: 'add_effective_base_row' as const,
          enabled: true,
          label: 'Effective base',
        },
      ],
      expectHeader: ['', 'Total', 'East'],
      expectRows: [
        ['Aware', '40%', '55%'],
        ['Effective base', '200', '90'],
      ],
    },
    {
      name: 'row difference uses labels',
      book: {
        banner_columns: [
          { id: 'total', label: 'Total' },
          { id: 'n', label: 'North' },
        ],
        rows: [
          {
            id: 'yes',
            label: 'Yes',
            kind: 'category',
            cells: [
              { banner_id: 'total', percent: 60 },
              { banner_id: 'n', percent: 70 },
            ],
          },
          {
            id: 'no',
            label: 'No',
            kind: 'category',
            cells: [
              { banner_id: 'total', percent: 40 },
              { banner_id: 'n', percent: 30 },
            ],
          },
        ],
      },
      rules: [{ id: 'rd', type: 'add_row_difference' as const, enabled: true }],
      expectHeader: ['', 'Total', 'North'],
      expectRows: [
        ['Yes', '60%', '70%'],
        ['No', '40%', '30%'],
        ['Yes − No', '+20', '+40'],
      ],
    },
  ])(
    'applies Q019 rules on page preview for $name',
    ({ book, rules, expectHeader, expectRows }) => {
      const grid = previewGridForTableObject(book, {
        tableStyle: DEFAULT_TABLE_STYLE,
        tableRules: rules,
        tableEdits: emptyEdits,
      });
      expect(grid[0]).toEqual(expectHeader);
      expect(grid.slice(1)).toEqual(expectRows);
    }
  );

  it('formats rank and difference cells without percent signs', () => {
    expect(formatPreviewCell(1, 'rank')).toBe('1');
    expect(formatPreviewCell(2.4, 'rank')).toBe('2');
    expect(formatPreviewCell(12.5, 'difference')).toBe('+12.5');
    expect(formatPreviewCell(-3, 'difference')).toBe('-3');
    expect(formatPreviewCell(150.4, 'base')).toBe('150.4');
    expect(formatPreviewCell(200, 'base')).toBe('200');
    expect(formatPreviewCell(49.7, 'percent')).toBe('49.7%');
    expect(formatPreviewCell(null, 'rank')).toBe('—');
  });
});

describe('previewGridFromBannerBook', () => {
  it('builds percent rows from a banner book and never invents placeholder labels', () => {
    const grid = previewGridFromBannerBook({
      banner_columns: [
        { id: 'total', label: 'Total' },
        { id: 'south', label: 'South' },
      ],
      rows: [
        {
          id: 'region_south',
          label: 'South',
          cells: [
            { banner_id: 'total', percent: 40.4 },
            { banner_id: 'south', percent: 100 },
          ],
        },
      ],
    });
    expect(grid[0]).toEqual(['', 'Total', 'South']);
    expect(grid[1]).toEqual(['South', '40.4%', '100%']);
    expect(JSON.stringify(grid)).not.toMatch(/Row one|Group A/);
  });

  it('leads yes/no rows with Yes and builds chart bars from the book', () => {
    const book = {
      banner_columns: [{ id: 'total', label: 'Total' }],
      rows: [
        {
          id: 'n',
          kind: 'value',
          label: 'No',
          cells: [{ banner_id: 'total', percent: 22.9 }],
        },
        {
          id: 'y',
          kind: 'value',
          label: 'Yes',
          cells: [{ banner_id: 'total', percent: 77.1 }],
        },
      ],
    };
    expect(preferAffirmativeRowFirst(book.rows).map(row => row.label)).toEqual(['Yes', 'No']);
    const grid = previewGridFromBannerBook(book);
    expect(grid[1]?.[0]).toBe('Yes');
    expect(grid[2]?.[0]).toBe('No');
    expect(shareBarsFromBannerBook(book).map(bar => bar.label)).toEqual(['Yes', 'No']);
  });
});

describe('labelledPageTableFromRunTables', () => {
  it.each([
    {
      name: 'utilities before preference share',
      tables: [
        {
          title: 'Utilities',
          columns: ['Item', 'Utility'],
          rows: [
            ['Taste', '0.42'],
            ['Price', '0.31'],
          ],
        },
        {
          title: 'Preference share',
          columns: ['Item', 'Share'],
          rows: [
            ['Taste', '26.1%'],
            ['Price', '24.3%'],
          ],
        },
      ],
    },
    {
      name: 'preference score then share',
      tables: [
        {
          title: 'Preference score',
          columns: ['Item', 'Score (0-100)'],
          rows: [
            ['Maps', '41'],
            ['Music', '33'],
          ],
        },
        {
          title: 'Preference share',
          columns: ['Item', 'Share'],
          rows: [
            ['Maps', '41.0%'],
            ['Music', '33.0%'],
          ],
        },
      ],
    },
    {
      name: 'only preference share',
      tables: [
        {
          title: 'Preference share',
          columns: ['Item', 'Share'],
          rows: [
            ['Crisps', '41.5%'],
            ['Fruit', '18.5%'],
          ],
        },
      ],
    },
  ])('prefers Preference share for Add to Report: $name', ({ tables }) => {
    const labelled = labelledPageTableFromRunTables(tables);
    expect(labelled?.title).toBe('Preference share');
    expect(labelled?.rows[0]?.[0]?.toLowerCase()).toBe('item');
    expect(labelled?.rows[1]?.[1]).toMatch(/%/);
  });

  it.each([
    ['6.07651e+06', '6,076,510'],
    ['1.057e+08', '105,700,000'],
    ['2.5e+03', '2,500'],
    ['1234567', '1,234,567'],
  ])('shows the count %s as plain digits', (raw, shown) => {
    const labelled = labelledPageTableFromRunTables([
      {
        title: 'Frequency Table: Job function',
        columns: ['Label', 'Count', '%'],
        rows: [
          ['Manager', raw, '42.5%'],
          ['Other', '12', '3'],
        ],
      },
    ]);
    expect(labelled?.rows[1]?.[1]).toBe(shown);
    expect(labelled?.rows[1]?.[2]).toBe('42.5%');
    expect(labelled?.rows[2]?.[1]).toBe('12');
  });

  it('keeps long Spearman axis labels instead of indexes', () => {
    const labelled = labelledPageTableFromRunTables([
      {
        title: 'Spearman correlations',
        columns: [
          'Variable',
          'How often do you brew coffee at home on a weekday morning?',
          'How important is aroma when choosing a bag of beans?',
        ],
        rows: [
          ['How often do you brew coffee at home on a weekday morning?', '1.000', '0.610'],
          ['How important is aroma when choosing a bag of beans?', '0.610', '1.000'],
        ],
      },
    ]);
    expect(labelled?.title).toBe('Spearman correlations');
    expect(labelled?.rows[0]).toEqual([
      'Variable',
      'How often do you brew coffee at home on a weekday morning?',
      'How important is aroma when choosing a bag of beans?',
    ]);
    expect(labelled?.rows[1]?.[0]).toContain('brew coffee');
    expect(JSON.stringify(labelled?.rows)).not.toMatch(/"1"|"2"/);
  });

  it('expands a legacy Columns key onto both axes for Pearson matrices', () => {
    const labelled = labelledPageTableFromRunTables([
      {
        title: 'Pearson correlations',
        columns: ['Variable', '1', '2'],
        rows: [
          ['1', '1.000', '0.768*** (n=500)'],
          ['2', '0.768*** (n=500)', '1.000'],
        ],
      },
      {
        title: 'Columns',
        columns: ['Column', 'Label'],
        rows: [
          ['1', 'Overall satisfaction with your most recent visit'],
          ['2', 'Likelihood to recommend this brand to a friend'],
        ],
      },
    ]);
    expect(labelled?.title).toBe('Pearson correlations');
    expect(labelled?.rows[0]).toEqual([
      'Variable',
      'Overall satisfaction with your most recent visit',
      'Likelihood to recommend this brand to a friend',
    ]);
    expect(labelled?.rows[1]?.[0]).toBe('Overall satisfaction with your most recent visit');
    expect(labelled?.rows[2]?.[0]).toBe('Likelihood to recommend this brand to a friend');
    expect(labelled?.rows.flat().some(cell => cell === '1' || cell === '2')).toBe(false);
  });

  it('keeps short Kendall labels and weighted pair wording without inventing codes', () => {
    const labelled = labelledPageTableFromRunTables([
      {
        title: 'Kendall correlation',
        columns: ['Variables', 'τ', 'p', 'n'],
        rows: [['Price paid with Taste', '0.20', '0.040', '1,204 (weighted)']],
      },
    ]);
    expect(labelled?.title).toBe('Kendall correlation');
    expect(labelled?.rows[0]).toEqual(['Variables', 'τ', 'p', 'n']);
    expect(labelled?.rows[1]?.[0]).toBe('Price paid with Taste');
    expect(labelled?.rows[1]?.[3]).toContain('weighted');
    expect(labelled?.rows.flat().some(cell => /^[0-9]+$/.test(cell))).toBe(false);
  });

  it.each([
    {
      name: 'star spacer columns',
      columns: ['', 'Satisfaction', '*', 'Trust', '*'],
      rows: [
        ['Satisfaction', '1', '', '0.09', ''],
        ['Trust', '0.09', '', '1', ''],
      ],
      expectHeader: ['', 'Satisfaction', 'Trust'],
    },
    {
      name: 'blank corner kept',
      columns: ['', 'Aroma', 'Taste'],
      rows: [
        ['Aroma', '1.000', '0.420\np=0.010\nn=310'],
        ['Taste', '0.420\np=0.010\nn=310', '1.000'],
      ],
      expectHeader: ['', 'Aroma', 'Taste'],
    },
    {
      name: 'short peer axes',
      columns: ['', 'Brew often', 'Aroma', 'Spend'],
      rows: [
        ['Brew often', '1', '0.61\np=0.002\nn=220', '0.20\np=0.100\nn=220'],
        ['Aroma', '0.61\np=0.002\nn=220', '1', '0.15\np=0.200\nn=220'],
        ['Spend', '0.20\np=0.100\nn=220', '0.15\np=0.200\nn=220', '1'],
      ],
      expectHeader: ['', 'Brew often', 'Aroma', 'Spend'],
    },
  ])('TEN-267: slide matrix $name drops empty star headers', ({ columns, rows, expectHeader }) => {
    const labelled = labelledPageTableFromRunTables([
      { title: 'Spearman correlations', columns, rows },
    ]);
    expect(labelled?.rows[0]).toEqual(expectHeader);
    expect(labelled?.rows[0]?.includes('*')).toBe(false);
    expect(labelled?.rows.some(row => row.includes('\n') || row[0] === expectHeader[1])).toBe(true);
  });

  it('page tables carry the question label above the grid, never a frequency code', () => {
    expect(tablePreviewTitle({ title: 'Frequency Table: Prompted awareness by age' })).toBe(
      'Frequency Table: Prompted awareness by age'
    );
    expect(tablePreviewTitle({ title: 'Does culture shape advice?' })).toBe(
      'Does culture shape advice?'
    );
    const grid = previewGridFromBannerBook({
      title: 'Which materials do you prefer for patient education?',
      banner_columns: [
        { id: 'total', label: 'Total' },
        { id: 'print', label: 'Print' },
      ],
      rows: [
        {
          id: 'prefer',
          label: 'Prefer this channel',
          cells: [
            { banner_id: 'total', percent: 54.2 },
            { banner_id: 'print', percent: 61 },
          ],
        },
      ],
    });
    expect(grid[0]).toEqual(['', 'Total', 'Print']);
    expect(grid[1]?.[0]).toBe('Prefer this channel');
  });

  it.each([
    {
      name: 'Total + audience',
      columns: ['Item', 'Total %', 'Sector buyers %', 'Sector buyers index'],
      rows: [
        ['Title A', '18.6% idx 100', '49.7% idx 267', '267'],
        ['Title B', '23.2% idx 100', '53.3% idx 230', '230'],
        ['Weighted base', '105700000', '4822587', ''],
        ['Unweighted base', '10100', '218', ''],
        ['DEFF', '1.20', '1.07', ''],
      ],
      audience: 'Sector buyers',
      expectHeader: ['Item', 'Total %', 'Sector buyers %'],
    },
    {
      name: 'age banner',
      columns: ['Stub', 'Total', '18–34', '35–54'],
      rows: [
        ['Aware', '62.0', '71.0', '58.0'],
        ['Unweighted base', '1204', '310', '420'],
      ],
      audience: '',
      expectHeader: ['Stub', 'Total', '18–34', '35–54'],
    },
    {
      name: 'lone Total renamed',
      columns: ['Item', 'Total'],
      rows: [
        ['Brand One', '41.2% idx 100'],
        ['Unweighted base', '88'],
        ['Weighted base', '2100000'],
      ],
      audience: 'Weekend travellers',
      expectHeader: ['Item', 'Weekend travellers'],
    },
  ])(
    'TEN-267: labelled slide table for $name keeps columns and drops bases/idx',
    ({ columns, rows, audience, expectHeader }) => {
      const labelled = labelledPageTableFromRunTables([{ title: 'Reach', columns, rows }], {
        audienceLabel: audience,
        baseFooter: 'Base: n = 88',
      });
      expect(labelled?.rows[0]).toEqual(expectHeader);
      expect(labelled?.rows.slice(1).every(row => !/base|deff/i.test(row[0] || ''))).toBe(true);
      expect(JSON.stringify(labelled?.rows)).not.toMatch(/idx/i);
      expect(labelled?.baseFooter).toMatch(/^Base:/);
      expect(labelled?.baseFooter).not.toMatch(/deff/i);
    }
  );
});

describe('ReportEditor formatting', () => {
  it('loads live table numbers instead of placeholder rows', async () => {
    renderEditor(<ReportEditor datasetId="ds-1" pins={[]} />);
    expect(await screen.findByText('62%')).toBeTruthy();
    expect(screen.getByText('71%')).toBeTruthy();
    expect(screen.queryByText('Row one')).toBeNull();
    expect(screen.queryByText('Group A')).toBeNull();
    // Question title + base caption on the canvas; house style stays in the inspector only.
    expect(screen.getAllByText('Prompted awareness').length).toBeGreaterThanOrEqual(1);
    expect(
      screen.getByText(/Base: all respondents \(1,204\) · Weighted · Letters: 95% vs column/)
    ).toBeTruthy();
    const page = screen.getByLabelText('Finding');
    expect(within(page).queryByText(/^House$/)).toBeNull();
  });

  it('formats selected text, paints styles, and renames default labels', async () => {
    renderEditor(<ReportEditor datasetId="ds-1" pins={[]} />);

    expect(await screen.findByRole('toolbar', { name: 'Report formatting' })).toBeTruthy();
    expect(screen.getByText('Awareness is up')).toBeTruthy();

    fireEvent.click(screen.getByText('Awareness is up'));
    fireEvent.click(screen.getByRole('button', { name: 'I' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'I' }).getAttribute('aria-pressed')).toBe('true')
    );

    fireEvent.click(screen.getByRole('button', { name: 'Format painter' }));
    // Content field also shows the selected box text; prefer the canvas object.
    const secondBox = () =>
      screen.getAllByText('Second box').find(node => node.closest('[data-kind="text"]')) ||
      screen.getAllByText('Second box')[0]!;
    fireEvent.click(secondBox());
    fireEvent.click(secondBox());
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'I' }).getAttribute('aria-pressed')).toBe('true')
    );

    const net = screen.getByDisplayValue('NET');
    fireEvent.change(net, { target: { value: 'Combined' } });
    expect(await screen.findByText(/Preview: Combined · Total/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Text' }));
    expect(await screen.findByDisplayValue('New text')).toBeTruthy();
  });

  it('puts font, size, align and link controls on the toolbar for a selected text box', async () => {
    renderEditor(<ReportEditor datasetId="ds-1" pins={[]} />);
    const toolbar = await screen.findByRole('toolbar', { name: 'Report formatting' });
    for (const name of ['Font family', 'Font size', 'Align and spacing', 'Hyperlink']) {
      expect(within(toolbar).getByRole('button', { name }).hasAttribute('disabled')).toBe(true);
    }
    fireEvent.click(await screen.findByText('Awareness is up'));
    await waitFor(() =>
      expect(
        within(toolbar).getByRole('button', { name: 'Font family' }).hasAttribute('disabled')
      ).toBe(false)
    );
    expect(within(toolbar).getByRole('button', { name: 'Font size' }).textContent).toContain(
      '22 pt'
    );
    expect(
      within(toolbar).getByRole('button', { name: 'Hyperlink' }).hasAttribute('disabled')
    ).toBe(false);
  });

  it('renames built-in table labels on the canvas from the report labels', async () => {
    renderEditor(<ReportEditor datasetId="ds-1" pins={[]} />);
    expect(await screen.findByText('62%')).toBeTruthy();
    expect(screen.getAllByText('Total').length).toBeGreaterThan(0);
    fireEvent.change(screen.getByDisplayValue('Total'), { target: { value: 'All adults' } });
    expect(await screen.findAllByText('All adults')).toBeTruthy();
    expect(await screen.findByText(/Preview: NET · All adults/)).toBeTruthy();
  });

  it('format painter copies house style from one table to another (TEN-143 C8)', async () => {
    const twoTables = {
      ...defaultDocument,
      document: {
        ...defaultDocument.document,
        pages: [
          {
            ...defaultDocument.document.pages[0]!,
            objects: [
              ...defaultDocument.document.pages[0]!.objects,
              {
                id: 'table-b',
                kind: 'table',
                table_spec_id: 'spec-other',
                frame: { x: 0.5, y: 0.55, w: 0.4, h: 0.35 },
                table_style: { preset: 'default' },
                table_rules: [],
                table_edits: {},
                z_index: 4,
              },
            ],
          },
        ],
      },
    };
    mockedFlowJson.mockImplementation(async (path, init) => {
      if (String(path).includes('/tables/spec-other')) {
        return {
          ok: true,
          title: 'Frequency Table: Brand use',
          base_label: 'Base: all respondents (980)',
          banner_columns: [
            { id: 'total', label: 'Total' },
            { id: 'young', label: '18–34' },
          ],
          rows: [
            {
              id: 'brand',
              label: 'Brand use',
              cells: [
                { banner_id: 'total', percent: 44 },
                { banner_id: 'young', percent: 51 },
              ],
            },
          ],
        };
      }
      if (String(path).includes('/report/document') && (!init?.method || init.method === 'GET')) {
        return twoTables;
      }
      return defaultFlowJson(path, init);
    });

    renderEditor(<ReportEditor datasetId="ds-1" pins={[]} />);
    expect(await screen.findByText('62%')).toBeTruthy();
    expect(await screen.findByText('44%')).toBeTruthy();

    const page = screen.getByLabelText('Finding');
    const tables = () =>
      Array.from(page.querySelectorAll('.report-editor-object[data-kind="table"]'));
    expect(tables()).toHaveLength(2);

    fireEvent.click(tables()[0]!);
    const inspector = screen.getByLabelText('Object inspector');
    fireEvent.click(within(inspector).getByRole('button', { name: 'Banded' }));
    await waitFor(() =>
      expect(
        within(inspector).getByRole('button', { name: 'Banded' }).getAttribute('data-active')
      ).toBe('true')
    );

    fireEvent.click(screen.getByRole('button', { name: 'Format painter' }));
    expect(screen.getByRole('button', { name: 'Format painter' }).getAttribute('data-active')).toBe(
      'true'
    );
    fireEvent.click(tables()[1]!);

    await waitFor(() =>
      expect(
        within(inspector).getByRole('button', { name: 'Banded' }).getAttribute('data-active')
      ).toBe('true')
    );
    expect(
      screen.getByRole('button', { name: 'Format painter' }).getAttribute('data-active')
    ).not.toBe('true');
    // Second paint: Minimal (compact preset) from table A onto table B.
    fireEvent.click(tables()[0]!);
    fireEvent.click(within(inspector).getByRole('button', { name: 'Minimal' }));
    await waitFor(() =>
      expect(
        within(inspector).getByRole('button', { name: 'Minimal' }).getAttribute('data-active')
      ).toBe('true')
    );
    fireEvent.click(screen.getByRole('button', { name: 'Format painter' }));
    fireEvent.click(tables()[1]!);
    await waitFor(() =>
      expect(
        within(inspector).getByRole('button', { name: 'Minimal' }).getAttribute('data-active')
      ).toBe('true')
    );
  });

  it('styles a table, adds rules, and edits rows from the 9a chrome', async () => {
    renderEditor(<ReportEditor datasetId="ds-1" pins={[]} />);

    expect(await screen.findByRole('toolbar', { name: 'Report formatting' })).toBeTruthy();
    fireEvent.click(await screen.findByText('62%'));

    const inspector = screen.getByLabelText('Object inspector');
    expect(within(inspector).getByText('Table style')).toBeTruthy();
    fireEvent.click(within(inspector).getByRole('button', { name: 'House' }));

    fireEvent.click(within(inspector).getByRole('button', { name: 'Banded' }));
    await waitFor(() =>
      expect(
        within(inspector).getByRole('button', { name: 'Banded' }).getAttribute('data-active')
      ).toBe('true')
    );

    fireEvent.click(within(inspector).getByRole('button', { name: '+ Add rule' }));
    fireEvent.click(within(inspector).getByRole('option', { name: 'Amber when base under 50' }));
    expect(
      await within(inspector).findByRole('button', { name: 'Amber when base under 50' })
    ).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Edit cells' }));
    // Clicking a number on the page picked its row; its label is what gets renamed.
    const rowInput = within(inspector).getByPlaceholderText('New label');
    fireEvent.change(rowInput, { target: { value: 'Aware of the brand' } });
    fireEvent.click(within(inspector).getByRole('button', { name: 'Rename' }));
    expect((await within(inspector).findAllByText('Aware of the brand')).length).toBeGreaterThan(0);

    fireEvent.click(within(inspector).getByRole('button', { name: 'Hide' }));
    expect(await within(inspector).findByText('Aware of the brand (hidden)')).toBeTruthy();
  });

  it('TEN-147 C6: Notes inspector stores a custom table note for the footer', async () => {
    renderEditor(<ReportEditor datasetId="ds-1" pins={[]} />);
    fireEvent.click(await screen.findByText('62%'));
    const inspector = screen.getByLabelText('Object inspector');
    expect(within(inspector).getByText('Notes')).toBeTruthy();
    const note = within(inspector).getByLabelText('Custom table note');
    fireEvent.change(note, { target: { value: 'Fieldwork ran last March.' } });
    await waitFor(() =>
      expect((note as HTMLTextAreaElement).value).toBe('Fieldwork ran last March.')
    );
  });

  it('right-clicks a data cell to fill it Accent green and Amber (TEN-147 C4)', async () => {
    renderEditor(<ReportEditor datasetId="ds-1" pins={[]} />);
    expect(await screen.findByText('38%')).toBeTruthy();

    fireEvent.contextMenu(screen.getByText('38%'));
    const menu = await screen.findByRole('menu', { name: 'Row actions' });
    expect(within(menu).getByRole('menuitem', { name: 'Fill cell Accent green' })).toBeTruthy();
    expect(within(menu).getByRole('menuitem', { name: 'Fill cell Amber' })).toBeTruthy();
    expect(within(menu).getByRole('menuitem', { name: 'Bold cell' })).toBeTruthy();
    expect(within(menu).getByRole('menuitem', { name: 'Strong border' })).toBeTruthy();

    fireEvent.click(within(menu).getByRole('menuitem', { name: 'Fill cell Accent green' }));
    await waitFor(() => {
      const cell = document.querySelector('td[data-formatted="true"]') as HTMLElement | null;
      expect(cell).toBeTruthy();
      expect(cell?.style.background.toLowerCase()).toMatch(
        /1e6b58|#1e6b58|rgb\(30,\s*107,\s*88\)/i
      );
    });

    fireEvent.contextMenu(screen.getByText('62%'));
    fireEvent.click(
      within(await screen.findByRole('menu', { name: 'Row actions' })).getByRole('menuitem', {
        name: 'Fill cell Amber',
      })
    );
    await waitFor(() => {
      const fills = Array.from(document.querySelectorAll('td[data-formatted="true"]')).map(cell =>
        (cell as HTMLElement).style.background.toLowerCase()
      );
      expect(fills.some(fill => /1e6b58|#1e6b58|rgb\(30,\s*107,\s*88\)/i.test(fill))).toBe(true);
      expect(fills.some(fill => /a15c12|#a15c12|rgb\(161,\s*92,\s*18\)/i.test(fill))).toBe(true);
    });

    fireEvent.contextMenu(screen.getByText('62%'));
    fireEvent.click(
      within(await screen.findByRole('menu', { name: 'Row actions' })).getByRole('menuitem', {
        name: 'Bold cell',
      })
    );
    await waitFor(() => {
      const amber = Array.from(document.querySelectorAll('td[data-formatted="true"]')).find(cell =>
        /a15c12|#a15c12|rgb\(161,\s*92,\s*18\)/i.test(
          (cell as HTMLElement).style.background.toLowerCase()
        )
      ) as HTMLElement | undefined;
      expect(amber).toBeTruthy();
      expect(Number.parseInt(amber!.style.fontWeight || '0', 10)).toBeGreaterThanOrEqual(700);
    });
  });

  it('right-clicks a row on the page to rename it, move it and hide it', async () => {
    renderEditor(<ReportEditor datasetId="ds-1" pins={[]} />);
    expect(await screen.findByText('38%')).toBeTruthy();

    fireEvent.contextMenu(screen.getByText('38%'));
    const menu = await screen.findByRole('menu', { name: 'Row actions' });
    fireEvent.click(within(menu).getByRole('menuitem', { name: 'Rename' }));
    fireEvent.change(within(menu).getByLabelText('New row label'), {
      target: { value: 'Would consider' },
    });
    fireEvent.click(within(menu).getByRole('button', { name: 'Save label' }));
    expect(await screen.findByText('Would consider')).toBeTruthy();
    expect(screen.queryByRole('menu', { name: 'Row actions' })).toBeNull();

    const rowLabels = () =>
      Array.from(document.querySelectorAll('tr[data-row-id] td:first-child')).map(
        cell => cell.textContent
      );
    expect(rowLabels()).toEqual(['Prompted awareness', 'Would consider']);

    fireEvent.contextMenu(screen.getByText('Would consider'));
    fireEvent.click(
      within(await screen.findByRole('menu', { name: 'Row actions' })).getByRole('menuitem', {
        name: 'Move up',
      })
    );
    await waitFor(() => expect(rowLabels()).toEqual(['Would consider', 'Prompted awareness']));

    fireEvent.contextMenu(screen.getByText('Would consider'));
    fireEvent.click(
      within(await screen.findByRole('menu', { name: 'Row actions' })).getByRole('menuitem', {
        name: 'Hide row',
      })
    );
    await waitFor(() => expect(rowLabels()).toEqual(['Prompted awareness']));

    fireEvent.contextMenu(screen.getByText('62%'));
    fireEvent.click(
      within(await screen.findByRole('menu', { name: 'Row actions' })).getByRole('menuitem', {
        name: 'Show hidden rows and columns',
      })
    );
    await waitFor(() => expect(rowLabels()).toHaveLength(2));
  });

  it('right-clicks a column heading to sort rows by it and shows the rule in plain words', async () => {
    renderEditor(<ReportEditor datasetId="ds-1" pins={[]} />);
    fireEvent.contextMenu(await screen.findByText('18–34'));
    fireEvent.click(
      within(await screen.findByRole('menu', { name: 'Column actions' })).getByRole('menuitem', {
        name: 'Sort by this column, low to high',
      })
    );
    const inspector = screen.getByLabelText('Object inspector');
    expect(
      await within(inspector).findByRole('button', { name: 'Sort rows by 18–34 (low to high)' })
    ).toBeTruthy();
    const rowLabels = () =>
      Array.from(document.querySelectorAll('tr[data-row-id] td:first-child')).map(
        cell => cell.textContent
      );
    await waitFor(() => expect(rowLabels()).toEqual(['Considered', 'Prompted awareness']));

    // A second sort replaces the first rather than stacking.
    fireEvent.contextMenu(document.querySelector('td[data-column-id="total"]') as HTMLElement);
    fireEvent.click(
      within(await screen.findByRole('menu', { name: 'Column actions' })).getByRole('menuitem', {
        name: 'Sort by this column, high to low',
      })
    );
    await waitFor(() => expect(rowLabels()).toEqual(['Prompted awareness', 'Considered']));
    expect(within(inspector).getAllByRole('button', { name: /^Sort rows by/ })).toHaveLength(1);
  });

  it('colours table cells from a colour-scale rule and keeps it on re-render', async () => {
    renderEditor(<ReportEditor datasetId="ds-1" pins={[]} />);
    fireEvent.click(await screen.findByText('62%'));
    expect(document.querySelectorAll('td[data-formatted="true"]')).toHaveLength(0);
    const inspector = screen.getByLabelText('Object inspector');
    fireEvent.click(within(inspector).getByRole('button', { name: '+ Add rule' }));
    fireEvent.click(within(inspector).getByRole('option', { name: 'Colour scale on values' }));
    await waitFor(() =>
      expect(document.querySelectorAll('td[data-formatted="true"]').length).toBeGreaterThan(0)
    );
  });

  it.each([
    {
      name: 'several letters on Total',
      percent: 69.2,
      letter: 'BCD',
      after: /69%\s*BCD/,
    },
    {
      name: 'a lowercase letter on a banner cell',
      percent: 45.7,
      letter: 'b',
      after: /45%\s*b/,
    },
    {
      name: 'a cell with no letters still truncates',
      percent: 44.8,
      letter: '',
      after: /^44%$/,
    },
  ])(
    'Hide decimals without rounding keeps sig letters on the page ($name)',
    async ({ percent, letter, after }) => {
      // Failed before the fix: lettered cells kept 69.2% BCD (or lost the letters).
      mockedFlowJson.mockImplementation(
        async (path: string, init?: { method?: string; body?: string }) => {
          if (String(path).includes('/tables/spec-live')) {
            return {
              ok: true,
              title: 'Frequency Table: FT × country',
              base_label: 'Base: all respondents (2,400)',
              weight: { weight_aware: true, weighted_n: 2400, unweighted_n: 2400 },
              significance_display: 'column_letters',
              significance_alpha: 0.05,
              letters: letter ? [{ stub_row_id: 'agree', banner_id: 'total', letter }] : [],
              banner_columns: [
                { id: 'total', label: 'Total' },
                { id: 'uk', label: 'UK' },
                { id: 'us', label: 'US' },
              ],
              rows: [
                {
                  id: 'agree',
                  label: 'Agree',
                  cells: [
                    { banner_id: 'total', percent },
                    { banner_id: 'uk', percent: 37.1 },
                    { banner_id: 'us', percent: 43.2 },
                  ],
                },
              ],
            };
          }
          return defaultFlowJson(path, init);
        }
      );
      renderEditor(<ReportEditor datasetId="ds-1" pins={[]} />);
      const before = letter
        ? await screen.findByText(new RegExp(`${Math.round(percent * 10) / 10}%`))
        : await screen.findByText(`${Math.round(percent * 10) / 10}%`);
      fireEvent.click(before);
      const inspector = screen.getByLabelText('Object inspector');
      fireEvent.click(within(inspector).getByRole('button', { name: '+ Add rule' }));
      fireEvent.click(
        within(inspector).getByRole('option', { name: 'Hide decimals without rounding' })
      );
      await waitFor(() => {
        const cells = Array.from(document.querySelectorAll('td[data-value="true"]')).map(
          node => node.textContent || ''
        );
        expect(cells.some(text => after.test(text))).toBe(true);
      });
    }
  );

  it.each([
    {
      name: 'long letter cluster on Total with null percent',
      baked: '69.2% BCDEFGHIJKL',
      after: /69%\s*BCDEFGHIJKL/,
      forbid: /69\.2/,
    },
    {
      name: 'lowercase letter baked into mid-column text',
      baked: '45.7%\u00a0b',
      after: /45%\s*b/,
      forbid: /45\.7/,
    },
    {
      name: 'plain percent text with no letters still truncates',
      baked: '43.2%',
      after: /^43%$/,
      forbid: /43\.2/,
    },
  ])(
    'Hide decimals on an FT-shaped saved page truncates baked lettered cells ($name)',
    async ({ baked, after, forbid }) => {
      // Failed before the fix: lettered cells whose book only carries display text
      // (percent null) kept their decimals on the live page grid (QA 7 Dec 20:25).
      const banners = Array.from({ length: 13 }, (_, i) => ({
        id: i === 0 ? 'total' : `c${i}`,
        label:
          i === 0 ? 'Total' : `Country ${i} · long category label that wraps on a dense banner`,
      }));
      mockedFlowJson.mockImplementation(
        async (path: string, init?: { method?: string; body?: string }) => {
          if (String(path).includes('/tables/spec-live')) {
            return {
              ok: true,
              title: 'Frequency Table: FT × country',
              base_label: 'Base: all respondents (2,400)',
              weight: { weight_aware: true, weighted_n: 2400, unweighted_n: 2400 },
              significance_display: 'column_letters',
              significance_alpha: 0.05,
              letters: [],
              banner_columns: banners,
              rows: [
                {
                  id: 'agree',
                  label: 'Agree strongly with the statement about the brand',
                  cells: banners.map((col, i) => ({
                    banner_id: col.id,
                    // Live API/analysis books often bake the shown string (with letters)
                    // and leave percent empty on lettered cells.
                    text: i === 0 ? baked : i === 1 && baked.includes('b') ? baked : `${40 + i}.4%`,
                    percent: null,
                    unweighted_n: 180 + i,
                  })),
                },
              ],
            };
          }
          if (
            String(path).includes('/report/document') &&
            (!init?.method || init.method === 'GET')
          ) {
            const doc = JSON.parse(JSON.stringify(defaultDocument));
            const table = doc.document.pages[0].objects.find(
              (obj: { kind?: string }) => obj.kind === 'table'
            );
            table.frame = { x: 0.06, y: 0.22, w: 0.88, h: 0.55 };
            table.table_rules = [{ type: 'hide_decimals', places: 0, enabled: true }];
            return doc;
          }
          return defaultFlowJson(path, init);
        }
      );
      renderEditor(<ReportEditor datasetId="ds-1" pins={[]} />);
      await waitFor(() => {
        const cells = Array.from(document.querySelectorAll('td[data-value="true"]')).map(
          node => node.textContent || ''
        );
        expect(cells.length).toBeGreaterThan(0);
        expect(cells.some(text => after.test(text))).toBe(true);
        expect(cells.some(text => forbid.test(text))).toBe(false);
      });
      const letterCell = Array.from(document.querySelectorAll('td[data-value="true"]')).find(node =>
        /[A-Za-z]/.test(node.textContent || '')
      );
      if (letterCell) {
        expect(letterCell.scrollWidth).toBeLessThanOrEqual(letterCell.clientWidth + 1);
      }
    }
  );

  it('lists saved tables as the source of a table', async () => {
    renderEditor(<ReportEditor datasetId="ds-1" pins={[]} />);
    fireEvent.click(await screen.findByText('62%'));
    const inspector = screen.getByLabelText('Object inspector');
    expect(within(inspector).getByRole('combobox', { name: 'Source table' })).toBeTruthy();
    expect(within(inspector).getByText('T3 · Awareness by age')).toBeTruthy();
  });

  it('opens where a clicked report number came from', async () => {
    renderEditor(<ReportEditor datasetId="ds-1" pins={[]} />);
    fireEvent.click(await screen.findByText('62%'));
    const panel = await screen.findByTestId('provenance-inspector-panel');
    expect(within(panel).getByText('Where this number came from')).toBeTruthy();
    expect(within(panel).getByText('62%')).toBeTruthy();
  });

  it('inserts a live value from the 9a toolbar and binds it in the inspector', async () => {
    renderEditor(<ReportEditor datasetId="ds-1" pins={[]} />);

    expect(await screen.findByRole('toolbar', { name: 'Report formatting' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '+ Live value' }));

    const inspector = screen.getByLabelText('Object inspector');
    expect(await within(inspector).findByText('Live value')).toBeTruthy();
    expect(
      within(inspector).getByRole('button', { name: 'Cell value' }).getAttribute('data-active')
    ).toBe('true');
    expect(within(inspector).getByText(/Updates when the data or wave changes/)).toBeTruthy();
    expect(within(inspector).getByLabelText('Row label')).toBeTruthy();
    expect(within(inspector).getByLabelText('Source table')).toBeTruthy();

    fireEvent.click(within(inspector).getByRole('button', { name: 'Page no.' }));
    await waitFor(() =>
      expect(
        within(inspector).getByRole('button', { name: 'Page no.' }).getAttribute('data-active')
      ).toBe('true')
    );
    // From + Binding both name the report for page_number.
    expect(within(inspector).getAllByText('This report').length).toBeGreaterThanOrEqual(1);
    expect(within(inspector).getByTestId('live-value-binding')).toBeTruthy();

    fireEvent.click(within(inspector).getByRole('button', { name: 'Base' }));
    await waitFor(() =>
      expect(
        within(inspector).getByRole('button', { name: 'Base' }).getAttribute('data-active')
      ).toBe('true')
    );
    expect(within(inspector).getByText('Sample size')).toBeTruthy();
  });

  it('QA 21 Dec + Live value binds a row, a column, and a number instead of an amber dash', async () => {
    renderEditor(<ReportEditor datasetId="ds-1" pins={[]} />);
    expect(await screen.findByText('62%')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '+ Live value' }));

    const inspector = screen.getByLabelText('Object inspector');
    // Read the first paint. A later refresh must not be what fills the binding.
    expect(within(inspector).getByText('Live value')).toBeTruthy();
    expect((within(inspector).getByLabelText('Row label') as HTMLInputElement).value).toBe(
      'Prompted awareness'
    );
    expect((within(inspector).getByLabelText('Column label') as HTMLInputElement).value).toBe(
      'Total'
    );
    expect(within(inspector).getByLabelText('Source table')).toBeTruthy();
    expect(within(inspector).queryByText(/stays amber/)).toBeNull();

    const live = document.querySelector('[data-live="cell"]');
    expect(live).toBeTruthy();
    expect(live?.getAttribute('data-stale')).not.toBe('true');
    expect(live?.textContent || '').toMatch(/62%/);
    expect(live?.textContent || '').not.toMatch(/—/);
  });

  it('QA 21 Dec + Live value on a renamed awareness table binds that row on the first paint', async () => {
    mockedFlowJson.mockImplementation(
      async (path: string, init?: { method?: string; body?: string }) => {
        const body = await defaultFlowJson(path, init);
        if (!String(path).includes('/tables/spec-live') || !body || typeof body !== 'object') {
          return body;
        }
        const book = body as {
          rows?: Array<{ label?: string }>;
        };
        return {
          ...book,
          rows: (book.rows || []).map((row, index) =>
            index === 0 ? { ...row, label: 'Heard of the brand' } : row
          ),
        };
      }
    );
    renderEditor(<ReportEditor datasetId="ds-1" pins={[]} />);
    expect(await screen.findByText('62%')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '+ Live value' }));

    const inspector = screen.getByLabelText('Object inspector');
    expect(within(inspector).getByText('Live value')).toBeTruthy();
    expect((within(inspector).getByLabelText('Row label') as HTMLInputElement).value).toBe(
      'Heard of the brand'
    );
    expect((within(inspector).getByLabelText('Column label') as HTMLInputElement).value).toBe(
      'Total'
    );
    const live = document.querySelector('[data-live="cell"]');
    expect(live?.textContent || '').toMatch(/62%/);
    expect(live?.getAttribute('data-stale')).not.toBe('true');
  });

  it('shows an empty state instead of Loading pages when no document is stored', async () => {
    mockedFlowJson.mockImplementation(async (path: string) => {
      if (String(path).includes('/report/document')) {
        return { ok: true, has_document: false, document: null };
      }
      return { ok: true };
    });
    renderEditor(<ReportEditor datasetId="ds-empty" pins={[]} />);
    expect(await screen.findByTestId('report-editor-empty')).toBeTruthy();
    expect(screen.getByText('No pages yet')).toBeTruthy();
    expect(screen.queryByText('Loading pages')).toBeNull();
  });

  it.each([
    {
      name: 'hanging GET never settles',
      wording: 'open Report while document is still in flight',
    },
    {
      name: 'slow resolve after mount',
      wording: 'document takes a long time after Slides mounts',
    },
    {
      name: 'id arrives after empty mount',
      wording: 'file id resolves after the editor already painted',
    },
    {
      name: 'files still loading before GET',
      wording: 'cold open: Slides mounts before the project file id is known',
    },
  ])(
    'keeps Loading pages (not No pages yet / Add page) until document GET settles ($name)',
    async ({ name }) => {
      let finish: ((value: unknown) => void) | null = null;
      const pending = new Promise(resolve => {
        finish = resolve;
      });
      mockedFlowJson.mockImplementation((async (path: string, init?: { method?: string }) => {
        if (String(path).includes('/report/document') && (!init?.method || init.method === 'GET')) {
          return pending;
        }
        return { ok: true };
      }) as typeof flowJson);

      if (name === 'id arrives after empty mount' || name === 'files still loading before GET') {
        const client = new QueryClient({
          defaultOptions: { queries: { retry: false } },
        });
        const { rerender } = render(
          <QueryClientProvider client={client}>
            <ReportEditor datasetId={null} pins={[]} fileListReady={false} />
          </QueryClientProvider>
        );
        // From mount, before the file id exists, never show an editable empty report.
        expect(await screen.findByTestId('report-editor-loading')).toBeTruthy();
        expect(screen.getByText('Loading pages')).toBeTruthy();
        expect(screen.queryByText('No pages yet')).toBeNull();
        expect(screen.queryByRole('button', { name: 'Add page' })).toBeNull();
        expect(screen.queryByText(/^0$/)).toBeNull();

        await act(async () => {
          rerender(
            <QueryClientProvider client={client}>
              <ReportEditor datasetId="ds-late-id" pins={[]} fileListReady />
            </QueryClientProvider>
          );
        });
      } else {
        renderEditor(<ReportEditor datasetId="ds-slow-doc" pins={[]} />);
      }

      expect(await screen.findByTestId('report-editor-loading')).toBeTruthy();
      expect(screen.getByText('Loading pages')).toBeTruthy();
      expect(screen.queryByText('No pages yet')).toBeNull();
      expect(screen.queryByTestId('report-editor-empty')).toBeNull();
      expect(screen.queryByRole('button', { name: 'Add page' })).toBeNull();

      if (name === 'slow resolve after mount') {
        await act(async () => {
          finish?.(defaultDocument);
        });
        expect(await screen.findByText('Awareness is up')).toBeTruthy();
        expect(screen.queryByText('Loading pages')).toBeNull();
        expect(screen.queryByText('No pages yet')).toBeNull();
      } else if (
        name === 'id arrives after empty mount' ||
        name === 'files still loading before GET'
      ) {
        await act(async () => {
          finish?.({
            ok: true,
            has_document: false,
            document: null,
          });
        });
        expect(await screen.findByTestId('report-editor-empty')).toBeTruthy();
        expect(screen.getByText('No pages yet')).toBeTruthy();
      } else {
        // hanging: leave the promise open; loading must still be showing
        expect(screen.getByText('Loading pages')).toBeTruthy();
      }
    }
  );

  it('shows empty only after the file list settled with no dataset', async () => {
    renderEditor(<ReportEditor datasetId={null} pins={[]} fileListReady />);
    expect(await screen.findByTestId('report-editor-empty')).toBeTruthy();
    expect(screen.getByText('No pages yet')).toBeTruthy();
    expect(screen.queryByText('Loading pages')).toBeNull();
  });

  it.each([
    {
      name: 'network timeout',
      error: Object.assign(new Error('timeout'), { name: 'TimeoutError' }),
    },
    {
      name: 'gateway 504',
      error: Object.assign(new Error('Gateway Timeout'), { status: 504 }),
    },
    {
      name: 'abort while slow',
      error: Object.assign(new Error('The operation was aborted'), { name: 'AbortError' }),
    },
  ])(
    "shows Couldn't load + Retry instead of No pages yet when document GET fails ($name)",
    async ({ error }) => {
      mockedFlowJson.mockImplementation(async (path: string) => {
        if (String(path).includes('/report/document')) {
          throw error;
        }
        return { ok: true };
      });
      renderEditor(<ReportEditor datasetId="ds-load-fail" pins={[]} />);
      expect(await screen.findByTestId('report-editor-load-error')).toBeTruthy();
      expect(screen.getByText(/Couldn't load/i)).toBeTruthy();
      expect(screen.getByRole('button', { name: /Retry/i })).toBeTruthy();
      expect(screen.queryByText('No pages yet')).toBeNull();
      expect(screen.queryByTestId('report-editor-empty')).toBeNull();
      expect(screen.queryByRole('button', { name: 'Add page' })).toBeNull();
    }
  );

  it.each([
    { name: 'saved table 500', path: '/tables/spec-live', status: 500 },
    { name: 'saved table 404', path: '/tables/spec-live', status: 404 },
    { name: 'saved table timeout', path: '/tables/spec-live', status: 0 },
  ])(
    'shows table error with Retry instead of an endless skeleton ($name)',
    async ({ path, status }) => {
      mockedFlowJson.mockImplementation(async (url: string) => {
        if (String(url).includes(path)) {
          if (status === 0) {
            throw Object.assign(new Error('timeout'), { name: 'TimeoutError' });
          }
          throw Object.assign(new Error('failed'), { status });
        }
        return defaultFlowJson(url);
      });
      renderEditor(<ReportEditor datasetId="ds-1" pins={[]} />);
      const error = await screen.findByTestId('report-editor-table-error');
      expect(within(error).getByText(/Couldn't load this table/i)).toBeTruthy();
      expect(within(error).getByRole('button', { name: /Retry/i })).toBeTruthy();
      expect(screen.queryByLabelText('Preparing table')).toBeNull();
    }
  );

  it.each([{ layout: /Headline \+ chart/i }, { layout: /^Blank$/i }, { layout: /Title page/i }])(
    'saves the first page added to a report with no stored pages ($layout)',
    async ({ layout }) => {
      const puts: string[] = [];
      mockedFlowJson.mockImplementation((async (
        path: string,
        init?: { method?: string; body?: string }
      ) => {
        if (init?.method === 'PUT') {
          puts.push(String(init.body));
          return { ok: true };
        }
        if (String(path).includes('/report/document')) {
          return { ok: true, has_document: false, document: null };
        }
        return { ok: true };
      }) as typeof flowJson);
      renderEditor(<ReportEditor datasetId="ds-first-page" pins={[]} />);
      const empty = await screen.findByTestId('report-editor-empty');
      // Nothing is sent for the empty report itself.
      await new Promise(resolve => setTimeout(resolve, 50));
      expect(puts).toHaveLength(0);

      fireEvent.click(within(empty).getByRole('button', { name: 'Add page' }));
      fireEvent.click(await screen.findByRole('button', { name: layout }));
      await waitFor(() => expect(puts.length).toBeGreaterThan(0), { timeout: 3000 });
      expect(JSON.parse(puts[puts.length - 1]!).document.pages.length).toBeGreaterThan(0);
      await waitFor(() => expect(screen.getByText('Saved')).toBeTruthy());

      // A second edit on the same report saves too.
      const before = puts.length;
      fireEvent.click(screen.getByRole('button', { name: 'Add page' }));
      fireEvent.click(await screen.findByRole('button', { name: /^Blank$/i }));
      await waitFor(() => expect(puts.length).toBeGreaterThan(before), { timeout: 3000 });
    }
  );

  it('opens a layout picker on Add page and exposes report theme controls', async () => {
    renderEditor(<ReportEditor datasetId="ds-1" pins={[]} />);
    expect(await screen.findByRole('toolbar', { name: 'Report formatting' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Add page' }));
    expect(await screen.findByRole('dialog', { name: 'Add a page' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Title page/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Headline \+ chart/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Blank$/i })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Headline \+ chart/i }));
    await waitFor(() => expect(screen.getByLabelText('Page 2: Page 2')).toBeTruthy());
    // Layout mounts headline + empty chart placeholders (not a blank page).
    const slide = screen.getByLabelText(/^Page 2$/);
    expect(within(slide).getByText('Page 2')).toBeTruthy();
    expect(within(slide).getByText(/Link a saved table to draw this chart/)).toBeTruthy();
    expect(slide.querySelector('.report-editor-object[data-kind="chart"]')).toBeTruthy();
    expect(slide.querySelector('.report-editor-object[data-kind="text"]')).toBeTruthy();

    const inspector = screen.getByLabelText('Object inspector');
    fireEvent.click(within(inspector).getByRole('button', { name: 'Report theme' }));
    expect(await within(inspector).findByLabelText('Report theme')).toBeTruthy();
    expect(within(inspector).getByText(/Applies to every page/)).toBeTruthy();
    expect(within(inspector).getByRole('button', { name: 'Save as team theme' })).toBeTruthy();
    expect(within(inspector).getByRole('button', { name: 'From a .pptx' })).toBeTruthy();

    fireEvent.contextMenu(screen.getByLabelText('Page 1: Finding'));
    expect(await screen.findByRole('menu', { name: 'Page actions' })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: 'Save page as template' })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: 'Hide from export' })).toBeTruthy();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Duplicate page' }));
    await waitFor(() => expect(screen.getByLabelText(/Page 2: Finding \(copy\)/)).toBeTruthy());
  });

  describe('layout tools', () => {
    async function ready() {
      renderEditor(<ReportEditor datasetId="ds-1" pins={[]} />);
      expect(await screen.findByRole('toolbar', { name: 'Report formatting' })).toBeTruthy();
      return screen.getByLabelText('Finding') as HTMLElement;
    }

    function objectEl(text: string) {
      return screen.getByText(text).closest('.report-editor-object') as HTMLElement;
    }

    function stubPageBox(page: HTMLElement) {
      page.getBoundingClientRect = () =>
        ({
          left: 0,
          top: 0,
          width: 1000,
          height: 500,
          right: 1000,
          bottom: 500,
          x: 0,
          y: 0,
        }) as DOMRect;
    }

    function pointer(
      target: Element | Window,
      type: string,
      init: Record<string, number | boolean>
    ) {
      const event = new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, ...init });
      fireEvent(target, event);
    }

    it('drags an object by its position and writes the new frame to the arrange fields', async () => {
      const page = await ready();
      stubPageBox(page);
      const box = objectEl('Second box');
      pointer(box, 'pointerdown', { clientX: 300, clientY: 250 });
      pointer(window, 'pointermove', { clientX: 400, clientY: 300 });
      pointer(window, 'pointerup', { clientX: 400, clientY: 300 });
      const inspector = screen.getByLabelText('Object inspector');
      // 100px of 1000 = +10% across, 50px of 500 = +10% down, from 10% / 40%.
      await waitFor(() => {
        expect(
          (within(inspector).getByLabelText('Left (% of page)') as HTMLInputElement).value
        ).toBe('20');
        expect(
          (within(inspector).getByLabelText('Top (% of page)') as HTMLInputElement).value
        ).toBe('50');
      });
    });

    it('resizes from a handle and keeps the opposite corner still', async () => {
      const page = await ready();
      stubPageBox(page);
      fireEvent.click(screen.getByText('Second box'));
      const handle = page.querySelector('.report-editor-handle[data-handle="se"]') as HTMLElement;
      expect(handle).toBeTruthy();
      pointer(handle, 'pointerdown', { clientX: 700, clientY: 300 });
      pointer(window, 'pointermove', { clientX: 800, clientY: 300 });
      pointer(window, 'pointerup', { clientX: 800, clientY: 300 });
      const inspector = screen.getByLabelText('Object inspector');
      await waitFor(() => {
        expect(
          (within(inspector).getByLabelText('Width (% of page)') as HTMLInputElement).value
        ).toBe('70');
      });
      expect((within(inspector).getByLabelText('Left (% of page)') as HTMLInputElement).value).toBe(
        '10'
      );
    });

    it('edits exact position from the arrange fields and keeps the object on the page', async () => {
      await ready();
      fireEvent.click(screen.getByText('Second box'));
      const inspector = screen.getByLabelText('Object inspector');
      fireEvent.change(within(inspector).getByLabelText('Left (% of page)'), {
        target: { value: '95' },
      });
      await waitFor(() => {
        const left = Number(
          (within(inspector).getByLabelText('Left (% of page)') as HTMLInputElement).value
        );
        const width = Number(
          (within(inspector).getByLabelText('Width (% of page)') as HTMLInputElement).value
        );
        expect(left + width).toBeLessThanOrEqual(100);
      });
    });

    it('selects several with shift, aligns them, and shows the count', async () => {
      await ready();
      fireEvent.click(screen.getByText('Awareness is up'));
      pointer(objectEl('Second box'), 'pointerdown', { clientX: 10, clientY: 10, shiftKey: true });
      pointer(window, 'pointerup', { clientX: 10, clientY: 10 });
      const inspector = screen.getByLabelText('Object inspector');
      expect(await within(inspector).findByText('2 objects selected')).toBeTruthy();
      expect(within(inspector).getByRole('button', { name: 'Align left' })).toBeTruthy();
      expect(
        (within(inspector).getByRole('button', { name: 'Space across' }) as HTMLButtonElement)
          .disabled
      ).toBe(true);
      fireEvent.click(within(inspector).getByRole('button', { name: 'Align right' }));
      expect(within(inspector).getByText('2 objects selected')).toBeTruthy();
    });

    it('deletes, hides and restores objects from the keyboard and the page panel', async () => {
      const page = await ready();
      fireEvent.click(screen.getByText('Second box'));
      fireEvent.keyDown(window, { key: 'Backspace' });
      await waitFor(() => expect(within(page).queryByText('Second box')).toBeNull());

      fireEvent.click(screen.getByText('Awareness is up'));
      fireEvent.keyDown(window, { key: 'h', metaKey: true, shiftKey: true });
      await waitFor(() => expect(within(page).queryByText('Awareness is up')).toBeNull());
      const inspector = screen.getByLabelText('Object inspector');
      fireEvent.click(await within(inspector).findByRole('button', { name: 'Show text' }));
      expect(await within(page).findByText('Awareness is up')).toBeTruthy();
    });

    it('copies, pastes and duplicates with shortcuts, and nudges with arrows', async () => {
      const page = await ready();
      fireEvent.click(screen.getByText('Second box'));
      fireEvent.keyDown(window, { key: 'c', metaKey: true });
      fireEvent.keyDown(window, { key: 'v', metaKey: true });
      await waitFor(() => expect(within(page).getAllByText('Second box').length).toBe(2));
      fireEvent.keyDown(window, { key: 'd', ctrlKey: true });
      await waitFor(() => expect(within(page).getAllByText('Second box').length).toBe(3));
      const inspector = screen.getByLabelText('Object inspector');
      const before = (within(inspector).getByLabelText('Left (% of page)') as HTMLInputElement)
        .value;
      fireEvent.keyDown(window, { key: 'ArrowRight', shiftKey: true });
      await waitFor(() =>
        expect(
          Number((within(inspector).getByLabelText('Left (% of page)') as HTMLInputElement).value)
        ).toBeGreaterThan(Number(before))
      );
    });

    it('shows a floating toolbar next to the selection and acts on it', async () => {
      const page = await ready();
      expect(screen.queryByTestId('report-editor-floating-bar')).toBeNull();
      fireEvent.click(screen.getByText('Second box'));
      const bar = await screen.findByRole('toolbar', { name: 'Selected objects' });
      expect(page.contains(bar)).toBe(true);
      // Align needs two objects.
      expect(
        (within(bar).getByRole('button', { name: /Align/ }) as HTMLButtonElement).disabled
      ).toBe(true);
      fireEvent.click(within(bar).getByRole('button', { name: 'Duplicate' }));
      await waitFor(() => expect(within(page).getAllByText('Second box').length).toBe(2));
      // The copy is the selection now, and the bar follows it.
      expect(screen.getByRole('toolbar', { name: 'Selected objects' })).toBeTruthy();
      fireEvent.click(
        within(screen.getByRole('toolbar', { name: 'Selected objects' })).getByRole('button', {
          name: 'Delete',
        })
      );
      await waitFor(() => expect(within(page).getAllByText('Second box').length).toBe(1));
      expect(screen.queryByTestId('report-editor-floating-bar')).toBeNull();
    });

    it('hides the floating toolbar for hidden objects and on a click outside', async () => {
      const page = await ready();
      fireEvent.click(screen.getByText('Second box'));
      const bar = await screen.findByRole('toolbar', { name: 'Selected objects' });
      fireEvent.click(within(bar).getByRole('button', { name: 'Hide' }));
      await waitFor(() => expect(within(page).queryByText('Second box')).toBeNull());
      expect(screen.queryByTestId('report-editor-floating-bar')).toBeNull();
      fireEvent.click(screen.getByText('Awareness is up'));
      expect(await screen.findByTestId('report-editor-floating-bar')).toBeTruthy();
      fireEvent.click(page);
      await waitFor(() => expect(screen.queryByTestId('report-editor-floating-bar')).toBeNull());
    });

    it('turns Align on when several objects are selected', async () => {
      await ready();
      fireEvent.click(screen.getByText('Awareness is up'));
      pointer(objectEl('Second box'), 'pointerdown', { clientX: 10, clientY: 10, shiftKey: true });
      pointer(window, 'pointerup', { clientX: 10, clientY: 10 });
      const bar = await screen.findByRole('toolbar', { name: 'Selected objects' });
      await waitFor(() =>
        expect(
          (within(bar).getByRole('button', { name: /Align/ }) as HTMLButtonElement).disabled
        ).toBe(false)
      );
    });

    it('ignores shortcuts while typing in a field', async () => {
      const page = await ready();
      fireEvent.click(screen.getByText('Second box'));
      const inspector = screen.getByLabelText('Object inspector');
      const field = within(inspector).getByLabelText('Left (% of page)');
      fireEvent.keyDown(field, { key: 'Backspace' });
      expect(within(page).getByText('Second box')).toBeTruthy();
    });

    it('searches the right-click menu and inserts shapes by keyword', async () => {
      const page = await ready();
      fireEvent.contextMenu(page);
      const menu = await screen.findByRole('menu', { name: 'Actions' });
      const search = within(menu).getByLabelText('Search actions');
      // Delete needs a selection, so it is listed but greyed on a blank page.
      fireEvent.change(search, { target: { value: 'delete' } });
      expect(
        (within(menu).getByRole('menuitem', { name: /Delete/ }) as HTMLButtonElement).disabled
      ).toBe(true);
      fireEvent.change(search, { target: { value: 'oval' } });
      expect(within(menu).getAllByRole('menuitem').length).toBe(1);
      fireEvent.keyDown(search, { key: 'Enter' });
      await waitFor(() =>
        expect(page.querySelector('.report-editor-object[data-kind="shape"]')).toBeTruthy()
      );
      expect(page.querySelector('.report-editor-shape[data-shape="ellipse"]')).toBeTruthy();
      expect(screen.queryByRole('menu', { name: 'Actions' })).toBeNull();
    });

    it('opens the object menu on right-click with that object selected', async () => {
      await ready();
      fireEvent.contextMenu(objectEl('Second box'));
      const menu = await screen.findByRole('menu', { name: 'Actions' });
      expect(
        (within(menu).getByRole('menuitem', { name: /^Duplicate(?! page)/ }) as HTMLButtonElement)
          .disabled
      ).toBe(false);
      fireEvent.click(within(menu).getByRole('menuitem', { name: /Hide object/ }));
      await waitFor(() => expect(screen.queryByText('Second box')).toBeNull());
    });

    it('inserts an image from a web address and refuses anything else', async () => {
      const page = await ready();
      fireEvent.click(screen.getByRole('button', { name: 'Image' }));
      const input = await screen.findByLabelText('Image web address');
      fireEvent.change(input, { target: { value: 'javascript:alert(1)' } });
      fireEvent.click(screen.getByRole('button', { name: 'Insert image' }));
      expect(await screen.findByText(/starts with https/)).toBeTruthy();
      expect(page.querySelector('img.report-editor-image')).toBeNull();
      fireEvent.change(input, { target: { value: 'https://example.com/logo.png' } });
      fireEvent.click(screen.getByRole('button', { name: 'Insert image' }));
      await waitFor(() =>
        expect(
          (page.querySelector('img.report-editor-image') as HTMLImageElement | null)?.getAttribute(
            'src'
          )
        ).toBe('https://example.com/logo.png')
      );
    });

    it.each([
      ['wide.png', 'image/png', 1600, 900],
      ['tall.jpg', 'image/jpeg', 600, 1200],
      ['logo.webp', 'image/webp', 300, 300],
    ])('inserts %s chosen from a file at its own shape', async (name, type, w, h) => {
      (imageFileToDataUrl as jest.Mock).mockResolvedValueOnce({
        dataUrl: 'data:image/png;base64,AAAA',
        width: w,
        height: h,
      });
      const page = await ready();
      fireEvent.click(screen.getByRole('button', { name: 'Image' }));
      const input = await screen.findByLabelText('Upload a picture');
      fireEvent.change(input, { target: { files: [new File(['x'], name, { type })] } });
      await waitFor(() => {
        const img = page.querySelector('img.report-editor-image') as HTMLImageElement | null;
        expect(img?.getAttribute('src')).toBe('data:image/png;base64,AAAA');
        const box = img?.closest('.report-editor-object') as HTMLElement | null;
        const width = parseFloat(box?.style.width || '0');
        const height = parseFloat(box?.style.height || '0');
        expect((width * (16 / 9)) / height).toBeCloseTo(w / h, 1);
      });
    });

    it.each([
      ['notes.pdf', 'application/pdf', /Choose a PNG/],
      ['drawing.svg', 'image/svg+xml', /Choose a PNG/],
    ])('refuses %s as a picture', async (name, type, message) => {
      (imageFileToDataUrl as jest.Mock).mockClear();
      const page = await ready();
      fireEvent.click(screen.getByRole('button', { name: 'Image' }));
      const input = await screen.findByLabelText('Upload a picture');
      fireEvent.change(input, { target: { files: [new File(['x'], name, { type })] } });
      expect(await screen.findByText(message)).toBeTruthy();
      expect(imageFileToDataUrl).not.toHaveBeenCalled();
      expect(page.querySelector('img.report-editor-image')).toBeNull();
    });

    it('says so when a picture is too large to keep', async () => {
      (imageFileToDataUrl as jest.Mock).mockResolvedValueOnce(null);
      const page = await ready();
      fireEvent.click(screen.getByRole('button', { name: 'Image' }));
      const input = await screen.findByLabelText('Upload a picture');
      fireEvent.change(input, {
        target: { files: [new File(['x'], 'huge.png', { type: 'image/png' })] },
      });
      expect(await screen.findByText(/too large/)).toBeTruthy();
      expect(page.querySelector('img.report-editor-image')).toBeNull();
    });

    it.each([
      ['Widescreen (16:9)', '16:9'],
      ['Standard (4:3)', '4:3'],
    ])('sets page size to %s from the Page panel', async (label, aspect) => {
      const page = await ready();
      const inspector = screen.getByLabelText('Object inspector');
      // Esc clears the selection so the empty-page Page panel (with Page size) shows.
      fireEvent.keyDown(window, { key: 'Escape' });
      const group = await within(inspector).findByRole('group', { name: 'Page size' });
      fireEvent.click(within(group).getByRole('button', { name: label }));
      await waitFor(() => expect(page.getAttribute('data-aspect')).toBe(aspect));
    });

    it('sets page size from the Report theme panel', async () => {
      const page = await ready();
      const inspector = screen.getByLabelText('Object inspector');
      fireEvent.click(within(inspector).getByRole('button', { name: 'Report theme' }));
      expect(await within(inspector).findByLabelText('Report theme')).toBeTruthy();
      const group = within(inspector).getByRole('group', { name: 'Page size' });
      fireEvent.click(within(group).getByRole('button', { name: 'Standard (4:3)' }));
      await waitFor(() => expect(page.getAttribute('data-aspect')).toBe('4:3'));
      fireEvent.click(within(group).getByRole('button', { name: 'Widescreen (16:9)' }));
      await waitFor(() => expect(page.getAttribute('data-aspect')).toBe('16:9'));
    });

    it('Insert chart is on the Page panel and the right-click action list', async () => {
      const page = await ready();
      fireEvent.keyDown(window, { key: 'Escape' });
      const before = page.querySelectorAll('.report-editor-object[data-kind="chart"]').length;
      fireEvent.click(await screen.findByRole('button', { name: 'Add chart' }));
      await waitFor(() =>
        expect(page.querySelectorAll('.report-editor-object[data-kind="chart"]').length).toBe(
          before + 1
        )
      );
      fireEvent.contextMenu(page);
      const menu = await screen.findByRole('menu', { name: 'Actions' });
      fireEvent.change(within(menu).getByLabelText('Search actions'), {
        target: { value: 'pyramid' },
      });
      expect(within(menu).getByRole('menuitem', { name: /Insert chart/ })).toBeTruthy();
      // LAYOUT_ACTIONS also lists Insert chart for the toolbar Insert ▾ menu.
      expect(LAYOUT_ACTIONS.some(action => action.id === 'insert_chart')).toBe(true);
      expect(LAYOUT_ACTIONS.find(action => action.id === 'insert_chart')?.label).toBe(
        'Insert chart'
      );
    });

    it('three Adds of a saved table never stack on the same origin', async () => {
      const page = await ready();
      await screen.findAllByTestId('saved-table-item');
      const button = await screen.findByRole('button', {
        name: /Add .*Awareness by age to this slide/,
      });
      const origins: string[] = [];
      for (let i = 0; i < 3; i++) {
        const before = page.querySelectorAll('.report-editor-object[data-kind="table"]').length;
        fireEvent.click(button);
        await waitFor(() =>
          expect(page.querySelectorAll('.report-editor-object[data-kind="table"]').length).toBe(
            before + 1
          )
        );
        const tables = [
          ...page.querySelectorAll('.report-editor-object[data-kind="table"]'),
        ] as HTMLElement[];
        const newest = tables[tables.length - 1]!;
        origins.push(`${newest.style.left}|${newest.style.top}`);
      }
      expect(new Set(origins).size).toBe(3);
    });

    it('three rapid Adds on a blank page keep distinct origins and all three tables', async () => {
      const blankDoc = {
        ok: true,
        has_document: true,
        document: {
          pages: [{ id: 'blank-1', title: 'Blank', layout_id: 'blank', objects: [] }],
          default_labels: { net: 'NET', total: 'Total' },
        },
      };
      mockedFlowJson.mockImplementation((async (path: string, init?: { method?: string }) => {
        if (/\/datasets\/[^/]+\/tables(\?.*)?$/.test(String(path))) {
          return {
            ok: true,
            specs: [
              { spec_id: 'spec-t3', label: 'Gender split', number: 3 },
              { spec_id: 'spec-t5', label: 'Age band', number: 5 },
              { spec_id: 'spec-t7', label: 'Region', number: 7 },
            ],
          };
        }
        if (String(path).includes('/report/document') && (!init?.method || init.method === 'GET')) {
          return blankDoc;
        }
        return defaultFlowJson(path, init);
      }) as typeof flowJson);

      renderEditor(<ReportEditor datasetId="ds-rapid" pins={[]} />);
      expect(await screen.findByRole('toolbar', { name: 'Report formatting' })).toBeTruthy();
      const page = screen.getByLabelText('Blank') as HTMLElement;
      await screen.findAllByTestId('saved-table-item');
      const buttons = ['Gender split', 'Age band', 'Region'].map(
        label => screen.getByRole('button', { name: new RegExp(`Add .*${label}`) }) as HTMLElement
      );
      // Native clicks in one turn (no RTL act flush) — same race as QA adding T3/T5/T7 quickly.
      for (const button of buttons) {
        button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
      }
      await waitFor(() =>
        expect(page.querySelectorAll('.report-editor-object[data-kind="table"]').length).toBe(3)
      );
      const origins = [...page.querySelectorAll('.report-editor-object[data-kind="table"]')].map(
        el => `${(el as HTMLElement).style.left}|${(el as HTMLElement).style.top}`
      );
      expect(new Set(origins).size).toBe(3);
    });

    function dataTransfer() {
      const store: Record<string, string> = {};
      return {
        store,
        setData: (type: string, value: string) => {
          store[type] = value;
        },
        getData: (type: string) => store[type] || '',
        get types() {
          return Object.keys(store);
        },
        dropEffect: 'none',
        effectAllowed: 'all',
      };
    }

    it.each([
      ['Awareness by age', 0.2, 0.3],
      ['Brand use', 0.8, 0.8],
      ['Awareness by age', 0.5, 0.5],
    ])('drops saved table %s onto the slide at the drop point', async (name, fx, fy) => {
      const page = await ready();
      stubPageBox(page);
      const before = page.querySelectorAll('.report-editor-object').length;
      const items = await screen.findAllByTestId('saved-table-item');
      const item = items.find(el => el.textContent?.includes(name)) as HTMLElement;
      const dt = dataTransfer();
      fireEvent.dragStart(item, { dataTransfer: dt });
      fireEvent.dragOver(page, { dataTransfer: dt, clientX: fx * 1000, clientY: fy * 500 });
      expect(screen.getByTestId('report-editor-drop-note').textContent).toContain(name);
      const drop = createEvent.drop(page, { dataTransfer: dt });
      Object.defineProperty(drop, 'clientX', { value: fx * 1000 });
      Object.defineProperty(drop, 'clientY', { value: fy * 500 });
      fireEvent(page, drop);
      await waitFor(() =>
        expect(page.querySelectorAll('.report-editor-object').length).toBe(before + 1)
      );
      expect(screen.queryByTestId('report-editor-drop-note')).toBeNull();
      const handles = (await screen.findByTestId('report-editor-handles')) as HTMLElement;
      const w = parseFloat(handles.style.width) / 100;
      const h = parseFloat(handles.style.height) / 100;
      const left = parseFloat(handles.style.left) / 100;
      const top = parseFloat(handles.style.top) / 100;
      // On the page, and centred on the drop point where there is room.
      expect(left).toBeGreaterThanOrEqual(0);
      expect(top).toBeGreaterThanOrEqual(0);
      expect(left + w).toBeLessThanOrEqual(1.001);
      expect(top + h).toBeLessThanOrEqual(1.001);
      if (fy === 0.5) expect(top + h / 2).toBeCloseTo(0.5, 2);
    });

    it('ignores a drop that is not a saved table', async () => {
      const page = await ready();
      stubPageBox(page);
      const before = page.querySelectorAll('.report-editor-object').length;
      fireEvent.drop(page, { dataTransfer: dataTransfer() });
      expect(page.querySelectorAll('.report-editor-object').length).toBe(before);
    });

    it.each([['Add Awareness by age to this slide'], ['Add Brand use to this slide']])(
      'adds a saved table with its Add button: %s',
      async label => {
        const page = await ready();
        const before = page.querySelectorAll('.report-editor-object').length;
        const button = await screen.findByRole('button', {
          name: new RegExp(label.replace(/^Add /, 'Add .*')),
        });
        fireEvent.click(button);
        await waitFor(() =>
          expect(page.querySelectorAll('.report-editor-object').length).toBe(before + 1)
        );
      }
    );

    it.each([
      ['brand', ['Brand use']],
      ['AGE awareness', ['Awareness by age']],
      ['zzz', []],
    ])('finds saved tables by "%s"', async (query, names) => {
      await ready();
      await screen.findAllByTestId('saved-table-item');
      fireEvent.change(screen.getByLabelText('Find a table'), { target: { value: query } });
      const shown = screen.queryAllByTestId('saved-table-item').map(el => el.textContent || '');
      expect(shown.length).toBe(names.length);
      names.forEach(name => expect(shown.some(text => text.includes(name))).toBe(true));
      if (!names.length) expect(screen.getByText(/No saved table matches/)).toBeTruthy();
    });

    const pinFixtures = [
      {
        id: 'pin-aware',
        runId: 'run-aware',
        headline: 'Under-35s lead on awareness',
      },
      {
        id: 'pin-brand',
        runId: 'run-brand',
        headline: 'Brand use by region',
      },
      {
        id: 'pin-drivers',
        runId: 'run-drivers',
        title: 'Consideration drivers',
      },
      {
        id: 'pin-table',
        runId: 'table:spec-live',
        headline: 'Already a saved table',
      },
    ];

    async function readyWithPins() {
      renderEditor(<ReportEditor datasetId="ds-1" pins={pinFixtures} />);
      expect(await screen.findByRole('toolbar', { name: 'Report formatting' })).toBeTruthy();
      return screen.getByLabelText('Finding') as HTMLElement;
    }

    it.each([
      ['Under-35s lead on awareness', 0.25, 0.4],
      ['Brand use by region', 0.7, 0.7],
      ['Consideration drivers', 0.5, 0.5],
    ])('drops pinned output %s onto the slide at the drop point', async (name, fx, fy) => {
      const page = await readyWithPins();
      stubPageBox(page);
      const before = page.querySelectorAll('.report-editor-object').length;
      const items = await screen.findAllByTestId('pinned-output-item');
      const item = items.find(el => el.textContent?.includes(name)) as HTMLElement;
      expect(item).toBeTruthy();
      expect(screen.queryByText('Already a saved table')).toBeNull();
      const dt = dataTransfer();
      fireEvent.dragStart(item, { dataTransfer: dt });
      fireEvent.dragOver(page, { dataTransfer: dt, clientX: fx * 1000, clientY: fy * 500 });
      expect(screen.getByTestId('report-editor-drop-note').textContent).toContain(name);
      const drop = createEvent.drop(page, { dataTransfer: dt });
      Object.defineProperty(drop, 'clientX', { value: fx * 1000 });
      Object.defineProperty(drop, 'clientY', { value: fy * 500 });
      fireEvent(page, drop);
      await waitFor(() =>
        expect(page.querySelectorAll('.report-editor-object').length).toBe(before + 1)
      );
      const runId = item.getAttribute('data-run-id');
      await waitFor(() => {
        const put = mockedFlowJson.mock.calls.find(
          call => String(call[0]).includes('/report/document') && call[1]?.method === 'PUT'
        );
        const body = JSON.parse(String(put?.[1]?.body || '{}'));
        const objects = body.document?.pages?.[0]?.objects || [];
        const placed = objects.find(
          (obj: { run_id?: string; runId?: string; kind?: string; table_spec_id?: string }) =>
            (obj.kind === 'table' || obj.kind === 'chart') &&
            (obj.run_id === runId || obj.runId === runId)
        );
        expect(placed).toBeTruthy();
        expect(placed.table_spec_id || null).toBeFalsy();
      });
    });

    it.each([
      ['Add Under-35s lead on awareness to this slide', 'run-aware'],
      ['Add Brand use by region to this slide', 'run-brand'],
      ['Add Consideration drivers to this slide', 'run-drivers'],
    ])('adds a pinned output with its Add button: %s', async (label, runId) => {
      const page = await readyWithPins();
      const before = page.querySelectorAll('.report-editor-object').length;
      fireEvent.click(await screen.findByRole('button', { name: label }));
      await waitFor(() =>
        expect(page.querySelectorAll('.report-editor-object').length).toBe(before + 1)
      );
      await waitFor(() => {
        const put = mockedFlowJson.mock.calls.find(
          call => String(call[0]).includes('/report/document') && call[1]?.method === 'PUT'
        );
        const body = JSON.parse(String(put?.[1]?.body || '{}'));
        const objects = body.document?.pages?.[0]?.objects || [];
        expect(
          objects.some(
            (obj: { run_id?: string; runId?: string }) =>
              obj.run_id === runId || obj.runId === runId
          )
        ).toBe(true);
      });
    });

    it.each([
      ['lead', ['Under-35s lead on awareness']],
      ['REGION brand', ['Brand use by region']],
      ['drivers consideration', ['Consideration drivers']],
      ['zzz', []],
    ])('finds pinned outputs by "%s"', async (query, names) => {
      await readyWithPins();
      await screen.findAllByTestId('pinned-output-item');
      fireEvent.change(screen.getByLabelText('Find an output'), { target: { value: query } });
      const shown = screen.queryAllByTestId('pinned-output-item').map(el => el.textContent || '');
      expect(shown.length).toBe(names.length);
      names.forEach(name => expect(shown.some(text => text.includes(name))).toBe(true));
      if (!names.length) expect(screen.getByText(/No pinned output matches/)).toBeTruthy();
    });

    it('says so when there are no pinned outputs yet', async () => {
      await ready();
      expect(
        screen.getByText(/No pinned outputs yet. Add one from Outputs and it appears here./)
      ).toBeTruthy();
      expect(screen.queryByTestId('pinned-output-item')).toBeNull();
    });

    it('zooms in steps, fits, toggles snap and full screen', async () => {
      const page = await ready();
      const zoomBar = screen.getByRole('group', { name: 'Zoom' });
      fireEvent.click(within(zoomBar).getByRole('button', { name: 'Zoom in' }));
      expect(within(zoomBar).getByText('125%')).toBeTruthy();
      expect(page.style.width).toBe('1025px');
      fireEvent.click(within(zoomBar).getByRole('button', { name: 'Zoom out' }));
      fireEvent.click(within(zoomBar).getByRole('button', { name: 'Zoom out' }));
      expect(within(zoomBar).getByText('75%')).toBeTruthy();
      fireEvent.click(within(zoomBar).getByRole('button', { name: 'Fit' }));
      expect(
        within(zoomBar).getByRole('button', { name: 'Fit' }).getAttribute('aria-pressed')
      ).toBe('true');

      const snap = screen.getByRole('button', { name: 'Snap to grid' });
      expect(snap.getAttribute('aria-pressed')).toBe('true');
      fireEvent.click(snap);
      expect(snap.getAttribute('aria-pressed')).toBe('false');

      fireEvent.click(within(zoomBar).getByRole('button', { name: 'Full screen' }));
      expect(document.querySelector('.report-editor')?.getAttribute('data-fullscreen')).toBe(
        'true'
      );
      fireEvent.click(within(zoomBar).getByRole('button', { name: 'Exit full screen' }));
      expect(document.querySelector('.report-editor')?.getAttribute('data-fullscreen')).toBeNull();
    });

    it('hides a page from the published version and groups pages into a section', async () => {
      await ready();
      fireEvent.click(screen.getByRole('button', { name: 'Add page' }));
      fireEvent.click(await screen.findByRole('button', { name: /^Blank$/i }));
      await waitFor(() => expect(screen.getByLabelText('Page 2: Page 2')).toBeTruthy());

      fireEvent.contextMenu(screen.getByLabelText('Page 2: Page 2'));
      fireEvent.click(await screen.findByRole('menuitem', { name: 'Hide from published version' }));
      await waitFor(() =>
        expect(screen.getByLabelText('Page 2, hidden from published version: Page 2')).toBeTruthy()
      );
      expect(screen.getByText(/^Page 2 hidden from published version$/)).toBeTruthy();

      fireEvent.contextMenu(screen.getByLabelText(/Page 2, hidden from published version/));
      fireEvent.change(await screen.findByLabelText('New section name'), {
        target: { value: 'Findings' },
      });
      fireEvent.keyDown(screen.getByLabelText('New section name'), { key: 'Enter' });
      expect(await screen.findByText('Findings')).toBeTruthy();
    });

    it('filters the page list by title and by section', async () => {
      await ready();
      fireEvent.click(screen.getByRole('button', { name: 'Add page' }));
      fireEvent.click(await screen.findByRole('button', { name: /^Blank$/i }));
      await waitFor(() => expect(screen.getByLabelText('Page 2: Page 2')).toBeTruthy());
      const search = screen.getByLabelText('Search pages');
      fireEvent.change(search, { target: { value: 'finding' } });
      expect(screen.queryByLabelText('Page 2: Page 2')).toBeNull();
      expect(screen.getByLabelText('Page 1: Finding')).toBeTruthy();
      fireEvent.change(search, { target: { value: 'zzz' } });
      expect(screen.getByText(/No page matches/)).toBeTruthy();
    });

    it('reorders pages by dragging a thumbnail below another', async () => {
      await ready();
      fireEvent.click(screen.getByRole('button', { name: 'Add page' }));
      fireEvent.click(await screen.findByRole('button', { name: /^Blank$/i }));
      await waitFor(() => expect(screen.getByLabelText('Page 2: Page 2')).toBeTruthy());
      const first = screen.getByLabelText('Page 1: Finding');
      const second = screen.getByLabelText('Page 2: Page 2');
      second.getBoundingClientRect = () =>
        ({
          top: 100,
          height: 40,
          left: 0,
          width: 100,
          right: 100,
          bottom: 140,
          x: 0,
          y: 100,
        }) as DOMRect;
      first.getBoundingClientRect = () =>
        ({
          top: 0,
          height: 40,
          left: 0,
          width: 100,
          right: 100,
          bottom: 40,
          x: 0,
          y: 0,
        }) as DOMRect;
      const data = { setData: jest.fn(), effectAllowed: '' };
      fireEvent.dragStart(first, { dataTransfer: data });
      // jsdom has no DragEvent, so send mouse events of the same type to carry clientY.
      fireEvent(
        second,
        new MouseEvent('dragover', { bubbles: true, cancelable: true, clientY: 130 })
      );
      fireEvent(second, new MouseEvent('drop', { bubbles: true, cancelable: true, clientY: 130 }));
      await waitFor(() => {
        const thumbs = screen.getAllByRole('button', { name: /^Page \d/ });
        expect(thumbs[0]?.getAttribute('aria-label')).toBe('Page 1: Page 2');
        expect(thumbs[1]?.getAttribute('aria-label')).toBe('Page 2: Finding');
      });

      // Dropping on the upper half of a thumbnail puts the page before it.
      const moved = screen.getByLabelText('Page 2: Finding');
      const top = screen.getByLabelText('Page 1: Page 2');
      top.getBoundingClientRect = () =>
        ({
          top: 0,
          height: 40,
          left: 0,
          width: 100,
          right: 100,
          bottom: 40,
          x: 0,
          y: 0,
        }) as DOMRect;
      fireEvent.dragStart(moved, { dataTransfer: data });
      fireEvent(top, new MouseEvent('dragover', { bubbles: true, cancelable: true, clientY: 5 }));
      fireEvent(top, new MouseEvent('drop', { bubbles: true, cancelable: true, clientY: 5 }));
      await waitFor(() => {
        const thumbs = screen.getAllByRole('button', { name: /^Page \d/ });
        expect(thumbs[0]?.getAttribute('aria-label')).toBe('Page 1: Finding');
      });
    });

    async function openSort() {
      const trigger = screen.getByRole('button', { name: 'Sort ▾' });
      fireEvent.keyDown(trigger, { key: 'Enter' });
      return trigger;
    }

    async function addBlankPage() {
      fireEvent.click(screen.getByRole('button', { name: 'Add page' }));
      fireEvent.click(await screen.findByRole('button', { name: /^Blank$/i }));
      await waitFor(() => expect(screen.getByLabelText('Page 2: Page 2')).toBeTruthy());
    }

    it('sorts pages alphabetically from the Sort menu', async () => {
      await ready();
      await addBlankPage();
      await openSort();
      fireEvent.click(await screen.findByRole('menuitem', { name: 'Alphabetically' }));
      // "Finding" < "Page 2", so the order holds; the note proves the sort ran.
      expect(await screen.findByText('Pages sorted A to Z')).toBeTruthy();
      const thumbs = screen.getAllByRole('button', { name: /^Page \d/ });
      expect(thumbs[0]?.getAttribute('aria-label')).toBe('Page 1: Finding');
    });

    it('sorts pages by how many cells carry a significance letter, unscored pages last', async () => {
      await ready();
      await addBlankPage();
      // Move the table page after a blank one so the sort has something to change.
      fireEvent.contextMenu(screen.getByLabelText('Page 1: Finding'));
      fireEvent.click(await screen.findByRole('menuitem', { name: 'Duplicate page' }));
      await waitFor(() => expect(screen.getByLabelText(/Page 2: Finding \(copy\)/)).toBeTruthy());
      await openSort();
      fireEvent.click(await screen.findByRole('menuitem', { name: 'By significance' }));
      expect(await screen.findByText('Pages sorted by significance')).toBeTruthy();
      const labels = screen
        .getAllByRole('button', { name: /^Page \d/ })
        .map(button => button.getAttribute('aria-label'));
      // The blank page has no table, so it ends up last.
      expect(labels[labels.length - 1]).toMatch(/Page 3: Page 2$/);
    });

    it('says so when no page has a table to rank', async () => {
      mockedFlowJson.mockImplementation(
        async (path: string, init?: { method?: string; body?: string }) => {
          if (
            String(path).includes('/report/document') &&
            (!init?.method || init.method === 'GET')
          ) {
            return {
              ok: true,
              has_document: true,
              document: {
                pages: [
                  { id: 'p1', title: 'B', layout_id: 'blank', objects: [] },
                  { id: 'p2', title: 'A', layout_id: 'blank', objects: [] },
                ],
              },
            };
          }
          return defaultFlowJson(path, init);
        }
      );
      renderEditor(<ReportEditor datasetId="ds-1" pins={[]} />);
      await screen.findByRole('toolbar', { name: 'Report formatting' });
      await openSort();
      fireEvent.click(await screen.findByRole('menuitem', { name: 'By significance' }));
      expect(await screen.findByText('No page has a table to rank by significance')).toBeTruthy();
      expect(
        screen.getAllByRole('button', { name: /^Page \d/ })[0]?.getAttribute('aria-label')
      ).toBe('Page 1: B');
    });
  });
});

describe('live text follows its table in the editor (TEN-149)', () => {
  function liveDocument(binding: Record<string, unknown>, shown: string) {
    return {
      ok: true,
      has_document: true,
      document: {
        pages: [
          {
            id: 'page-live',
            title: 'Live page',
            objects: [
              {
                id: 'live-text',
                kind: 'text',
                frame: { x: 0.1, y: 0.1, w: 0.5, h: 0.1 },
                text: shown,
                binding,
                z_index: 1,
              },
            ],
          },
        ],
        default_labels: { net: 'NET', total: 'Total' },
      },
    };
  }

  function serve(document: unknown, tables: (path: string) => unknown) {
    mockedFlowJson.mockImplementation((async (path: string, init?: { method?: string }) => {
      if (String(path).includes('/report/document') && (!init?.method || init.method === 'GET')) {
        return document;
      }
      if (String(path).includes('/tables/')) return tables(String(path));
      return { ok: true };
    }) as typeof flowJson);
  }

  const book = (percent: number, base: string) => ({
    ok: true,
    base_label: base,
    base_footer: base,
    banner_columns: [
      { id: 'total', label: 'Total' },
      { id: 'north', label: 'North' },
    ],
    rows: [
      {
        id: 'r1',
        label: 'Daily',
        kind: 'value',
        cells: [
          { banner_id: 'total', percent },
          { banner_id: 'north', percent: percent + 5 },
        ],
      },
    ],
  });

  it.each([
    {
      name: 'Total column of a named row',
      binding: { kind: 'cell', row_key: 'Daily', col_key: 'Total', table_spec_id: 'spec-a' },
      shown: '10%',
      expected: '37%',
    },
    {
      name: 'a named column',
      binding: { kind: 'cell', row_key: 'Daily', col_key: 'North', table_spec_id: 'spec-a' },
      shown: '10%',
      expected: '42%',
    },
    {
      name: 'the base line',
      binding: { kind: 'sample_size', table_spec_id: 'spec-a' },
      shown: 'Sample size',
      expected: 'Base: all respondents (880)',
    },
  ])('shows the current number for $name', async ({ binding, shown, expected }) => {
    serve(liveDocument(binding, shown), () => book(37, 'Base: all respondents (880)'));
    renderEditor(<ReportEditor datasetId="ds-1" pins={[]} />);
    expect(await screen.findByText(expected)).toBeTruthy();
    expect(document.querySelector('[data-stale="true"]')).toBeNull();
  });

  it.each([404, 409])('turns amber when its table is gone (status %i)', async status => {
    serve(
      liveDocument(
        { kind: 'cell', row_key: 'Daily', col_key: 'Total', table_spec_id: 'spec-gone' },
        '12%'
      ),
      () => {
        const error = new Error('gone') as Error & { status?: number };
        error.status = status;
        throw error;
      }
    );
    renderEditor(<ReportEditor datasetId="ds-1" pins={[]} />);
    await waitFor(() => expect(document.querySelector('[data-stale="true"]')).not.toBeNull());
    expect(screen.getByText('12%')).toBeTruthy();
  });

  it('does not call a table removed when the read failed for another reason', async () => {
    serve(
      liveDocument(
        { kind: 'cell', row_key: 'Daily', col_key: 'Total', table_spec_id: 'spec-a' },
        '12%'
      ),
      () => {
        const error = new Error('server error') as Error & { status?: number };
        error.status = 500;
        throw error;
      }
    );
    renderEditor(<ReportEditor datasetId="ds-1" pins={[]} />);
    expect(await screen.findByText('12%')).toBeTruthy();
    await new Promise(resolve => setTimeout(resolve, 50));
    expect(document.querySelector('[data-stale="true"]')).toBeNull();
  });
});

function documentWith(pageCount: number, extra?: (index: number) => Record<string, unknown>[]) {
  return {
    ok: true,
    has_document: true,
    document: {
      pages: Array.from({ length: pageCount }, (_, index) => ({
        id: `p${index + 1}`,
        title: `Slide ${index + 1}`,
        layout_id: 'blank',
        objects: extra ? extra(index) : [],
      })),
      default_labels: { net: 'NET', total: 'Total' },
    },
  };
}

function renderWithClient(ui: ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
  return client;
}

describe('report saves never lose rapid edits (TEN-144 C12)', () => {
  it.each([
    {
      name: 'three saved tables on a blank page',
      specs: [
        { spec_id: 'spec-a', label: 'First table', number: 1 },
        { spec_id: 'spec-b', label: 'Second table', number: 2 },
        { spec_id: 'spec-c', label: 'Third table', number: 3 },
      ],
    },
    {
      name: 'mixed labels and numbers',
      specs: [
        { spec_id: 'spec-x', label: 'Brand funnel', number: 10 },
        { spec_id: 'spec-y', label: 'Drivers', number: 11 },
        { spec_id: 'spec-z', label: 'Open ends', number: 12 },
      ],
    },
    {
      name: 'weighted banner and two stubs',
      specs: [
        { spec_id: 'spec-w1', label: 'Weighted banner', number: 21 },
        { spec_id: 'spec-w2', label: 'Age stub', number: 22 },
        { spec_id: 'spec-w3', label: 'Region stub', number: 23 },
      ],
    },
  ])(
    'keeps every table after rapid Adds when a slow PUT is in flight: $name',
    async ({ specs }) => {
      const blankDoc = documentWith(1);
      const puts: Array<{ body: string; release: () => void }> = [];
      mockedFlowJson.mockImplementation((async (
        path: string,
        init?: { method?: string; body?: string }
      ) => {
        if (/\/datasets\/[^/]+\/tables(\?.*)?$/.test(String(path))) {
          return { ok: true, specs };
        }
        if (init?.method === 'PUT' && String(path).includes('/report/document')) {
          let release!: () => void;
          const gate = new Promise<void>(resolve => {
            release = resolve;
          });
          puts.push({ body: String(init.body || ''), release });
          await gate;
          return { ok: true };
        }
        if (String(path).includes('/report/document')) return blankDoc;
        return defaultFlowJson(path, init);
      }) as typeof flowJson);

      renderWithClient(<ReportEditor datasetId="ds-save-race" pins={[]} />);
      expect(await screen.findByRole('toolbar', { name: 'Report formatting' })).toBeTruthy();
      const page = screen.getByLabelText('Slide 1') as HTMLElement;
      await screen.findAllByTestId('saved-table-item');

      for (const spec of specs) {
        fireEvent.click(screen.getByRole('button', { name: new RegExp(`Add .*${spec.label}`) }));
      }
      await waitFor(() =>
        expect(page.querySelectorAll('.report-editor-object[data-kind="table"]').length).toBe(3)
      );

      await waitFor(() => expect(puts.length).toBeGreaterThanOrEqual(1));
      for (let i = 0; i < 8; i++) {
        for (const put of puts) put.release();
        if (screen.queryByText('Saved')) break;
        await new Promise(resolve => setTimeout(resolve, 50));
      }
      await waitFor(() => expect(screen.getByText('Saved')).toBeTruthy());

      const lastBody = JSON.parse(puts[puts.length - 1]!.body);
      const tables = (lastBody.document?.pages?.[0]?.objects || []).filter(
        (obj: { kind?: string; table_spec_id?: string; tableSpecId?: string }) =>
          obj.kind === 'table' && (obj.table_spec_id || obj.tableSpecId)
      );
      expect(tables.length).toBe(3);
      const ids = new Set(
        tables.map(
          (obj: { table_spec_id?: string; tableSpecId?: string }) =>
            obj.table_spec_id || obj.tableSpecId
        )
      );
      expect(ids.size).toBe(3);
      for (const spec of specs) expect(ids.has(spec.spec_id)).toBe(true);
    }
  );

  it('a slow earlier PUT cannot wipe a later Add that already flushed', async () => {
    const blankDoc = documentWith(1);
    type Gate = { body: string; release: () => void };
    const puts: Gate[] = [];
    /** Last PUT that finishes wins on the server (out-of-order completions). */
    let serverBody: string | null = null;
    mockedFlowJson.mockImplementation((async (
      path: string,
      init?: { method?: string; body?: string }
    ) => {
      if (/\/datasets\/[^/]+\/tables(\?.*)?$/.test(String(path))) {
        return {
          ok: true,
          specs: [
            { spec_id: 'spec-early', label: 'Early table', number: 1 },
            { spec_id: 'spec-late', label: 'Late table', number: 2 },
          ],
        };
      }
      if (init?.method === 'PUT' && String(path).includes('/report/document')) {
        const body = String(init.body || '');
        let release!: () => void;
        const gate = new Promise<void>(resolve => {
          release = resolve;
        });
        puts.push({ body, release });
        await gate;
        serverBody = body;
        return { ok: true };
      }
      if (String(path).includes('/report/document')) return blankDoc;
      return defaultFlowJson(path, init);
    }) as typeof flowJson);

    renderWithClient(<ReportEditor datasetId="ds-stale-put" pins={[]} />);
    const page = (await screen.findByLabelText('Slide 1')) as HTMLElement;
    await screen.findAllByTestId('saved-table-item');

    fireEvent.click(screen.getByRole('button', { name: /Add .*Early table/ }));
    await waitFor(() =>
      expect(page.querySelectorAll('.report-editor-object[data-kind="table"]').length).toBe(1)
    );
    await waitFor(() => expect(puts.length).toBe(1));

    fireEvent.click(screen.getByRole('button', { name: /Add .*Late table/ }));
    await waitFor(() =>
      expect(page.querySelectorAll('.report-editor-object[data-kind="table"]').length).toBe(2)
    );
    // Without a save queue, a second PUT starts while the first is open; finishing
    // the first after the second would leave the server on the 1-table body.
    await waitFor(() => expect(puts.length).toBeGreaterThanOrEqual(1));
    const first = puts[0]!;
    // Let the follow-up PUT be scheduled, then complete the early PUT last.
    await new Promise(resolve => setTimeout(resolve, 450));
    if (puts.length >= 2) {
      puts[1]!.release();
      await new Promise(resolve => setTimeout(resolve, 20));
    }
    first.release();
    for (let i = 2; i < puts.length; i++) puts[i]!.release();
    // Drain any queued re-send from the save queue.
    for (let i = 0; i < 12; i++) {
      for (const put of puts) put.release();
      if (serverBody && JSON.parse(serverBody).document?.pages?.[0]?.objects?.length >= 2) break;
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    await waitFor(() => expect(serverBody).toBeTruthy());

    const stored = JSON.parse(serverBody!);
    const specIds = (stored.document?.pages?.[0]?.objects || [])
      .filter((obj: { kind?: string }) => obj.kind === 'table')
      .map(
        (obj: { table_spec_id?: string; tableSpecId?: string }) =>
          obj.table_spec_id || obj.tableSpecId
      );
    expect(specIds.sort()).toEqual(['spec-early', 'spec-late']);
  });
});

describe('a background read never overwrites fresh edits (TEN-144)', () => {
  it.each([
    { name: 'two stored pages, one added', stored: 2 },
    { name: 'one stored page, one added', stored: 1 },
    { name: 'five stored pages, one added', stored: 5 },
  ])('keeps an added page when a stale copy arrives: $name', async ({ stored }) => {
    const initial = documentWith(stored);
    mockedFlowJson.mockImplementation((async (path: string, init?: { method?: string }) => {
      if (String(path).includes('/report/document') && (!init?.method || init.method === 'GET')) {
        return initial;
      }
      return { ok: true };
    }) as typeof flowJson);
    const client = renderWithClient(<ReportEditor datasetId="ds-stale" pins={[]} />);
    expect(await screen.findByLabelText(`Page ${stored}: Slide ${stored}`)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Add page' }));
    fireEvent.click(await screen.findByRole('button', { name: /^Blank$/i }));
    await waitFor(() =>
      expect(screen.getByLabelText(new RegExp(`^Page ${stored + 1}:`))).toBeTruthy()
    );

    // A read that started before the edit lands now with the old copy.
    const stale = documentWith(stored);
    stale.document.pages[0]!.title = 'Older title';
    act(() => {
      client.setQueryData(projectQueryKeys.reportDocument('ds-stale'), stale);
    });
    await new Promise(resolve => setTimeout(resolve, 50));
    expect(screen.getByLabelText(new RegExp(`^Page ${stored + 1}:`))).toBeTruthy();
    expect(
      screen.getByText(String(stored + 1), { selector: '.report-editor-pages-count' })
    ).toBeTruthy();
  });

  it('keeps a table rule added after the stored copy was read', async () => {
    const withTable = documentWith(1, () => [
      {
        id: 'tbl',
        kind: 'table',
        table_spec_id: 'spec-live',
        frame: { x: 0.08, y: 0.3, w: 0.84, h: 0.4 },
        table_style: { preset: 'default' },
        table_rules: [],
        table_edits: {},
        z_index: 1,
      },
    ]);
    const puts: string[] = [];
    mockedFlowJson.mockImplementation((async (
      path: string,
      init?: { method?: string; body?: string }
    ) => {
      if (init?.method === 'PUT') {
        puts.push(String(init.body));
        return { ok: true };
      }
      if (String(path).includes('/report/document')) return withTable;
      return defaultFlowJson(path, init);
    }) as typeof flowJson);
    const client = renderWithClient(<ReportEditor datasetId="ds-rule" pins={[]} />);
    const table = await waitFor(() => {
      const el = document.querySelector('.report-editor-object[data-kind="table"]');
      if (!el) throw new Error('no table yet');
      return el as HTMLElement;
    });
    fireEvent.click(table);
    const inspector = screen.getByLabelText('Object inspector');
    fireEvent.click(within(inspector).getByRole('button', { name: '+ Add rule' }));
    fireEvent.click(within(inspector).getByRole('option', { name: 'Amber when base under 50' }));
    expect(
      await within(inspector).findByRole('button', { name: 'Amber when base under 50' })
    ).toBeTruthy();

    const stale = JSON.parse(JSON.stringify(withTable));
    stale.document.pages[0].title = 'Older title';
    act(() => {
      client.setQueryData(projectQueryKeys.reportDocument('ds-rule'), stale);
    });
    await new Promise(resolve => setTimeout(resolve, 50));
    expect(
      within(screen.getByLabelText('Object inspector')).getByRole('button', {
        name: 'Amber when base under 50',
      })
    ).toBeTruthy();
    await waitFor(() => expect(puts.length).toBeGreaterThan(0));
  });

  it.each([2, 4])(
    'ignores a read that was already in flight when an edit saved (%i pages)',
    async stored => {
      const initial = documentWith(stored);
      const stale = documentWith(stored);
      stale.document.pages[0]!.title = 'Older title';
      let reads = 0;
      let release: (value: unknown) => void = () => undefined;
      const late = new Promise(resolve => {
        release = resolve;
      });
      mockedFlowJson.mockImplementation((async (path: string, init?: { method?: string }) => {
        if (init?.method === 'PUT') return { ok: true };
        if (String(path).includes('/report/document')) {
          reads += 1;
          return reads === 1 ? initial : late;
        }
        return { ok: true };
      }) as typeof flowJson);
      const client = renderWithClient(<ReportEditor datasetId="ds-inflight" pins={[]} />);
      expect(await screen.findByLabelText(`Page ${stored}: Slide ${stored}`)).toBeTruthy();

      // A background refetch starts, then the user edits and the edit saves.
      void client.invalidateQueries({ queryKey: projectQueryKeys.reportDocument('ds-inflight') });
      await waitFor(() => expect(reads).toBe(2));
      fireEvent.click(screen.getByRole('button', { name: 'Add page' }));
      fireEvent.click(await screen.findByRole('button', { name: /^Blank$/i }));
      await waitFor(() => expect(screen.getByText('Saved')).toBeTruthy());

      await act(async () => {
        release(stale);
        await new Promise(resolve => setTimeout(resolve, 30));
      });
      expect(screen.getByLabelText(new RegExp(`^Page ${stored + 1}:`))).toBeTruthy();
      expect(screen.queryByLabelText('Page 1: Older title')).toBeNull();
    }
  );

  it('adopts a newer stored copy when nothing here is waiting to save', async () => {
    const first = documentWith(2);
    mockedFlowJson.mockImplementation((async (path: string, init?: { method?: string }) => {
      if (String(path).includes('/report/document') && (!init?.method || init.method === 'GET')) {
        return first;
      }
      return { ok: true };
    }) as typeof flowJson);
    const client = renderWithClient(<ReportEditor datasetId="ds-fresh" pins={[]} />);
    expect(await screen.findByLabelText('Page 2: Slide 2')).toBeTruthy();
    act(() => {
      client.setQueryData(projectQueryKeys.reportDocument('ds-fresh'), documentWith(3));
    });
    expect(await screen.findByLabelText('Page 3: Slide 3')).toBeTruthy();
  });
});

describe('charts and tables draw something real (TEN-144)', () => {
  it.each([
    {
      name: 'crosstab without a Total column uses the first column',
      book: {
        banner_columns: [
          { id: 'north', label: 'North' },
          { id: 'south', label: 'South' },
        ],
        rows: [
          {
            id: 'a',
            kind: 'value',
            label: 'Aware',
            cells: [
              { banner_id: 'north', percent: 60 },
              { banner_id: 'south', percent: 30 },
            ],
          },
          {
            id: 'b',
            kind: 'value',
            label: 'Unaware',
            cells: [
              { banner_id: 'north', percent: 40 },
              { banner_id: 'south', percent: 70 },
            ],
          },
        ],
      },
      labels: ['Aware · North', 'Aware · South', 'Unaware · North', 'Unaware · South'],
      first: 60,
    },
    {
      name: 'a lone Total column',
      book: {
        banner_columns: [{ id: 'total', label: 'Total' }],
        rows: [
          {
            id: 'a',
            kind: 'value',
            label: 'Low',
            cells: [{ banner_id: 'total', percent: 25 }],
          },
          {
            id: 'b',
            kind: 'value',
            label: 'High',
            cells: [{ banner_id: 'total', percent: 75 }],
          },
        ],
      },
      labels: ['Low', 'High'],
      first: 25,
    },
    {
      name: 'a single unnamed column',
      book: {
        banner_columns: [{ id: 'c1', label: 'All' }],
        rows: [
          { id: 'a', kind: 'value', label: 'One', cells: [{ banner_id: 'c1', percent: 5 }] },
          { id: 'n', kind: 'net', label: 'Top 2', cells: [{ banner_id: 'c1', percent: 50 }] },
        ],
      },
      labels: ['One'],
      first: 5,
    },
  ])('builds bars: $name', ({ book, labels, first }) => {
    const bars = shareBarsFromBannerBook(book);
    expect(bars.map(bar => bar.label)).toEqual(labels);
    expect(bars[0]?.percent).toBe(first);
  });

  it.each([
    { name: 'a book with no banner columns', book: { banner_columns: [], rows: [] } },
    {
      name: 'a book with only mean rows',
      book: {
        banner_columns: [{ id: 'total' }],
        rows: [
          { id: 'm', kind: 'mean', label: 'Mean', cells: [{ banner_id: 'total', percent: 3 }] },
        ],
      },
    },
    { name: 'nothing at all', book: null },
  ])('draws no bars for $name', ({ book }) => {
    expect(shareBarsFromBannerBook(book as Record<string, unknown> | null)).toEqual([]);
  });

  it('draws every group on a comparison chart', () => {
    const book = {
      banner_columns: [
        { id: 'total', label: 'Total' },
        { id: 'east', label: 'East' },
        { id: 'west', label: 'West' },
      ],
      rows: [
        {
          id: 'yes',
          kind: 'value',
          label: 'Yes',
          cells: [
            { banner_id: 'total', percent: 60 },
            { banner_id: 'east', percent: 70 },
            { banner_id: 'west', percent: 50 },
          ],
        },
        {
          id: 'no',
          kind: 'value',
          label: 'No',
          cells: [
            { banner_id: 'total', percent: 40 },
            { banner_id: 'east', percent: 30 },
            { banner_id: 'west', percent: 50 },
          ],
        },
      ],
    };
    expect(shareBarsFromBannerBook(book).map(bar => [bar.label, bar.percent])).toEqual([
      ['Yes · East', 70],
      ['Yes · West', 50],
      ['No · East', 30],
      ['No · West', 50],
    ]);
  });

  it('TEN-294 draws theme shares when the saved table has no banner columns', () => {
    const book = {
      rows: [
        { label: 'Slower queues', n: 45, percent: 22.5 },
        { label: 'Fair prices', n: 36, percent: 18 },
      ],
    };
    expect(shareBarsFromBannerBook(book).map(bar => [bar.label, bar.percent])).toEqual([
      ['Slower queues', 22.5],
      ['Fair prices', 18],
    ]);
  });

  it('TEN-294 draws the QA satisfaction theme shares when the saved table has no banner columns', () => {
    const book = {
      title: 'Themes · Why did you give that satisfaction score?',
      rows: [
        { label: 'positive', n: 40, percent: 17.4 },
        { label: 'Price', n: 28, percent: 12 },
      ],
    };
    expect(shareBarsFromBannerBook(book).map(bar => [bar.label, bar.percent])).toEqual([
      ['positive', 17.4],
      ['Price', 12],
    ]);
  });

  it('TEN-294 draws theme share bars from coded open-end letters', () => {
    const book = {
      banner_columns: [{ id: 'total', label: 'Total' }],
      rows: [
        {
          label: 'Slower queues',
          kind: 'value',
          column: 'outlet_codes',
          cells: [{ banner_id: 'total', percent: 22.5, unweighted_n: 45 }],
        },
        {
          label: 'Fair prices',
          kind: 'value',
          column: 'outlet_codes',
          cells: [{ banner_id: 'total', percent: 18, unweighted_n: 36 }],
        },
      ],
    };
    expect(shareBarsFromBannerBook(book).map(bar => [bar.label, bar.percent])).toEqual([
      ['Slower queues', 22.5],
      ['Fair prices', 18],
    ]);
  });

  it.each(['spec-nope', 'spec-other'])(
    'says so when a chart on %s has nothing to draw',
    async spec => {
      mockedFlowJson.mockImplementation((async (path: string, init?: { method?: string }) => {
        if (String(path).includes('/report/document') && (!init?.method || init.method === 'GET')) {
          return documentWith(1, () => [
            {
              id: 'ch',
              kind: 'chart',
              table_spec_id: spec,
              frame: { x: 0.1, y: 0.2, w: 0.8, h: 0.6 },
              z_index: 1,
            },
          ]);
        }
        if (String(path).includes('/tables/')) {
          return { ok: true, banner_columns: [], rows: [] };
        }
        return { ok: true };
      }) as typeof flowJson);
      renderEditor(<ReportEditor datasetId="ds-chart" pins={[]} />);
      expect(await screen.findByText('Could not draw this chart.')).toBeTruthy();
      expect(screen.queryByText(/^Chart$/)).toBeNull();
    }
  );
});

describe('table and chart content follows the zoom (TEN-144)', () => {
  it('scales content with the page and leaves it alone at 100%', async () => {
    mockedFlowJson.mockImplementation(defaultFlowJson as typeof flowJson);
    renderEditor(<ReportEditor datasetId="ds-zoom" pins={[]} />);
    await screen.findByText('Awareness is up');
    const zoomBar = screen.getByRole('group', { name: 'Zoom' });
    const scaleOf = () =>
      document.querySelector(
        '.report-editor-object[data-kind="table"] .report-editor-object-scale'
      ) as HTMLElement;
    fireEvent.click(within(zoomBar).getByRole('button', { name: 'Zoom in' }));
    fireEvent.click(within(zoomBar).getByRole('button', { name: 'Zoom in' }));
    expect(within(zoomBar).getByText('150%')).toBeTruthy();
    expect(scaleOf().style.transform).toBe('scale(1.5)');
    expect(scaleOf().style.width).toBe(`${100 / 1.5}%`);
    const text = screen
      .getByText('Awareness is up')
      .closest('.report-editor-object') as HTMLElement;
    expect(text.style.fontSize).toBe(`${(22 * 820 * 1.5) / 13.333 / 72}px`);
    fireEvent.click(within(zoomBar).getByRole('button', { name: 'Zoom out' }));
    fireEvent.click(within(zoomBar).getByRole('button', { name: 'Zoom out' }));
    fireEvent.click(within(zoomBar).getByRole('button', { name: 'Zoom out' }));
    expect(within(zoomBar).getByText('75%')).toBeTruthy();
    expect(scaleOf().style.transform).toBe('scale(0.75)');
  });
});

describe('page sections collapse (TEN-144)', () => {
  it.each([
    {
      sections: ['One', 'One', 'Two'],
      collapse: 'One',
      hidden: ['Slide 1', 'Slide 2'],
      shown: ['Slide 3'],
    },
    {
      sections: ['A', 'B', 'B', 'B'],
      collapse: 'B',
      hidden: ['Slide 2', 'Slide 3', 'Slide 4'],
      shown: ['Slide 1'],
    },
    { sections: ['Only'], collapse: 'Only', hidden: ['Slide 1'], shown: [] as string[] },
  ])('hides and restores the pages of $collapse', async ({ sections, collapse, hidden, shown }) => {
    mockedFlowJson.mockImplementation((async (path: string, init?: { method?: string }) => {
      if (String(path).includes('/report/document') && (!init?.method || init.method === 'GET')) {
        const doc = documentWith(sections.length);
        doc.document.pages.forEach((item, index) => {
          (item as Record<string, unknown>).section = sections[index];
        });
        return doc;
      }
      return { ok: true };
    }) as typeof flowJson);
    renderEditor(<ReportEditor datasetId="ds-sec" pins={[]} />);
    const heading = await screen.findByRole('button', {
      name: new RegExp(`^${collapse}, \\d+ page`),
    });
    expect(heading.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(heading);
    expect(heading.getAttribute('aria-expanded')).toBe('false');
    for (const title of hidden) expect(screen.queryByTitle(title)).toBeNull();
    for (const title of shown) expect(screen.getByTitle(title)).toBeTruthy();
    fireEvent.click(heading);
    for (const title of hidden) expect(screen.getByTitle(title)).toBeTruthy();
  });
});

describe('typing on the canvas replaces the selected words (TEN-154)', () => {
  it.each([
    { box: 'Awareness is up', typed: 'Coffee quality is the top reason across every age group' },
    { box: 'Second box', typed: 'x' },
    { box: 'Awareness is up', typed: 'A second, longer headline.\nWith a second line' },
  ])('opens $box with its text selected and saves what is typed', async ({ box, typed }) => {
    renderEditor(<ReportEditor datasetId="ds-edit" pins={[]} />);
    fireEvent.doubleClick(await screen.findByText(box));
    const field = (await screen.findByLabelText('Edit text')) as HTMLTextAreaElement;
    // Opened with everything selected, so the first keystroke replaces the text.
    expect(field.selectionStart).toBe(0);
    expect(field.selectionEnd).toBe(box.length);
    fireEvent.change(field, { target: { value: typed } });
    fireEvent.keyDown(field, { key: 'Enter', metaKey: true });
    await waitFor(() => expect(screen.queryByLabelText('Edit text')).toBeNull());
    // TEN-294 may wrap the painted label; the saved body still holds the typed string.
    const flat = (value: string) => value.replace(/\n/g, ' ').replace(/\s+/g, ' ').trim();
    expect(
      screen.getAllByText((_, node) => {
        const content = node?.textContent ?? '';
        return (
          content === typed ||
          flat(content) === flat(typed) ||
          content.replace(/\n/g, '') === typed.replace(/\n/g, '')
        );
      }).length
    ).toBeGreaterThan(0);
    await waitFor(() => {
      const puts = mockedFlowJson.mock.calls.filter(([, init]) => init?.method === 'PUT');
      expect(puts.length).toBeGreaterThan(0);
      expect(String(puts[puts.length - 1]?.[1]?.body)).toContain(
        JSON.stringify(typed).slice(1, -1)
      );
    });
  });

  // QA 11 Dec nit: Escape must end editing and keep the draft (like blur), not revert.
  // Failed before the fix: Escape called cancel() and dropped typed words.
  it.each([
    { typed: 'Kept on escape' },
    { typed: 'Draft stays put' },
    { typed: 'Line one\nLine two' },
  ])('keeps typed text on Escape ($typed)', async ({ typed }) => {
    renderEditor(<ReportEditor datasetId="ds-edit" pins={[]} />);
    fireEvent.doubleClick(await screen.findByText('Second box'));
    const field = await screen.findByLabelText('Edit text');
    fireEvent.change(field, { target: { value: typed } });
    fireEvent.keyDown(field, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByLabelText('Edit text')).toBeNull());
    expect(screen.queryByText('Second box')).toBeNull();
    const flat = (value: string) => value.replace(/\n/g, ' ').replace(/\s+/g, ' ').trim();
    expect(
      screen.getAllByText((_, node) => {
        const content = node?.textContent ?? '';
        return (
          content === typed ||
          flat(content) === flat(typed) ||
          content.replace(/\n/g, '') === typed.replace(/\n/g, '')
        );
      }).length
    ).toBeGreaterThan(0);
    await waitFor(() => {
      const puts = mockedFlowJson.mock.calls.filter(([, init]) => init?.method === 'PUT');
      expect(puts.length).toBeGreaterThan(0);
      expect(String(puts[puts.length - 1]?.[1]?.body)).toContain(
        JSON.stringify(typed).slice(1, -1)
      );
    });
  });
});

describe('a link on selected words in a text box (TEN-143)', () => {
  it.each([
    { box: 'Awareness is up', start: 0, end: 9, words: 'Awareness' },
    { box: 'Second box', start: 7, end: 10, words: 'box' },
  ])('saves a link on "$words" only', async ({ box, start, end, words }) => {
    renderEditor(<ReportEditor datasetId="ds-link" pins={[]} />);
    fireEvent.doubleClick(await screen.findByText(box));
    const field = (await screen.findByLabelText('Edit text')) as HTMLTextAreaElement;
    field.setSelectionRange(start, end);
    fireEvent.select(field);
    fireEvent.blur(field);
    await waitFor(() => expect(screen.queryByLabelText('Edit text')).toBeNull());
    const toolbar = await screen.findByRole('toolbar', { name: 'Report formatting' });
    fireEvent.click(within(toolbar).getByRole('button', { name: 'Hyperlink' }));
    expect((await screen.findByTestId('report-link-scope')).textContent).toContain(words);
    fireEvent.change(screen.getByLabelText('Link web address'), {
      target: { value: 'https://example.com/more' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Apply link' }));
    await waitFor(() => {
      const puts = mockedFlowJson.mock.calls.filter(([, init]) => init?.method === 'PUT');
      expect(puts.length).toBeGreaterThan(0);
      const body = JSON.parse(String(puts[puts.length - 1]?.[1]?.body));
      const objects = JSON.stringify(body);
      expect(objects).toContain('https://example.com/more');
      const runs = (body.document?.pages ?? body.pages)
        .flatMap(
          (page: { objects: { id: string; runs?: { text: string; href?: string }[] }[] }) =>
            page.objects
        )
        .flatMap((obj: { runs?: { text: string; href?: string }[] }) => obj.runs ?? []);
      expect(
        runs.filter((run: { href?: string }) => run.href).map((run: { text: string }) => run.text)
      ).toEqual([words]);
      expect(runs.length).toBeGreaterThan(1);
    });
  });
});

describe('list bullets apply to every selected paragraph (TEN-143 C10)', () => {
  // Failed before the fix: Cmd-A + List → Bullets only tagged line 1 (QA 10 Dec).
  it.each([
    {
      name: 'three market lines',
      text: 'Depth on markets\nStrongest in Germany\nMostly decision makers',
    },
    {
      name: 'short alpha lines',
      text: 'Alpha lead\nBeta follow\nGamma close',
    },
    {
      name: 'numbered-looking plain lines',
      text: 'First point\nSecond point\nThird point',
    },
  ])('List → Bullets with full selection bullets every line ($name)', async ({ text }) => {
    mockedFlowJson.mockImplementation(async (path, init) => {
      if (String(path).includes('/report/document') && (!init?.method || init.method === 'GET')) {
        return {
          ok: true,
          has_document: true,
          document: {
            pages: [
              {
                id: 'page-list',
                title: 'List page',
                layout_id: 'title_only',
                objects: [
                  {
                    id: 'text-list',
                    kind: 'text',
                    frame: { x: 0.1, y: 0.15, w: 0.55, h: 0.08 },
                    text,
                    text_style: { font_size_pt: 18, list_style: 'none' },
                    z_index: 1,
                  },
                ],
              },
            ],
            default_labels: { net: 'NET', total: 'Total' },
          },
        };
      }
      return defaultFlowJson(path, init);
    });

    renderEditor(<ReportEditor datasetId="ds-list" pins={[]} />);
    const firstLine = text.split('\n')[0]!;
    // Select the box, then Cmd-A the Content field (same selection span as canvas Cmd-A).
    fireEvent.click(await screen.findByText(firstLine, { exact: false }));
    const panel = await screen.findByTestId('report-list-panel');
    const content = (await screen.findByLabelText('Content')) as HTMLTextAreaElement;
    expect(content.value).toBe(text);
    content.focus();
    content.setSelectionRange(0, text.length);
    fireEvent.select(content);

    fireEvent.click(within(panel).getByRole('button', { name: '• Bullets' }));

    await waitFor(() => {
      const puts = mockedFlowJson.mock.calls.filter(([, init]) => init?.method === 'PUT');
      expect(puts.length).toBeGreaterThan(0);
      const body = JSON.parse(String(puts[puts.length - 1]?.[1]?.body));
      const pages = body.document?.pages ?? body.pages;
      const obj = pages
        .flatMap((page: { objects: Record<string, unknown>[] }) => page.objects)
        .find((item: { id?: string }) => item.id === 'text-list');
      const paragraphs = (obj?.paragraphs || obj?.text_paragraphs || []) as {
        list_style?: string;
        listStyle?: string;
      }[];
      expect(paragraphs.length).toBe(3);
      expect(paragraphs.every(p => (p.list_style || p.listStyle) === 'bullet')).toBe(true);
    });

    // Indent controls (Paper: List · this line) bump selected lines only.
    fireEvent.click(within(panel).getByRole('button', { name: 'Increase indent' }));
    await waitFor(() => {
      const puts = mockedFlowJson.mock.calls.filter(([, init]) => init?.method === 'PUT');
      const body = JSON.parse(String(puts[puts.length - 1]?.[1]?.body));
      const pages = body.document?.pages ?? body.pages;
      const obj = pages
        .flatMap((page: { objects: Record<string, unknown>[] }) => page.objects)
        .find((item: { id?: string }) => item.id === 'text-list');
      const paragraphs = (obj?.paragraphs || []) as { list_indent?: number; listIndent?: number }[];
      expect(paragraphs.every(p => (p.list_indent ?? p.listIndent ?? 0) >= 1)).toBe(true);
    });
  });

  it('Coffee QA r21 List stepper bullets the shown line and the box grows so line 3 stays visible', async () => {
    const lines = 'Level one\nLevel two\nLevel three';
    const saved: Array<{
      pages: Array<{
        objects: Array<{
          id: string;
          text?: string;
          frame?: { h?: number };
          paragraphs?: Array<{ list_style?: string; listStyle?: string }>;
        }>;
      }>;
    }> = [];
    mockedFlowJson.mockImplementation(async (path, init) => {
      if (String(path).includes('/report/document') && (!init?.method || init.method === 'GET')) {
        return {
          ok: true,
          has_document: true,
          document: {
            pages: [
              {
                id: 'page-coffee',
                title: 'Coffee QA r21',
                layout_id: 'title_and_content',
                objects: [
                  {
                    id: 'coffee-title',
                    kind: 'text',
                    slot_id: 'title',
                    frame: { x: 0.06, y: 0.06, w: 0.88, h: 0.12 },
                    text: 'Coffee QA r21',
                    text_style: { font_size_pt: 28, bold: true },
                    z_index: 1,
                  },
                ],
              },
            ],
            default_labels: { net: 'NET', total: 'Total' },
          },
        };
      }
      if (init?.method === 'PUT') {
        const document = JSON.parse(String(init.body || '{}')).document;
        saved.push(document);
        return { ok: true, document, n_pages: document.pages.length };
      }
      return defaultFlowJson(path, init);
    });

    renderEditor(<ReportEditor datasetId="ds-coffee-r21" pins={[]} />);
    await screen.findByRole('toolbar', { name: 'Report formatting' });
    fireEvent.click(screen.getByRole('button', { name: 'Add text box' }));
    const slideReady = (await screen.findByLabelText('Coffee QA r21')) as HTMLElement;
    fireEvent.doubleClick(await within(slideReady).findByText('New text'));
    const box = (await screen.findByTestId('report-inline-text')) as HTMLTextAreaElement;
    fireEvent.change(box, { target: { value: lines } });
    fireEvent.blur(box);
    await waitFor(() => expect(screen.queryByTestId('report-inline-text')).toBeNull());
    const slide = screen.getByLabelText('Coffee QA r21') as HTMLElement;
    await within(slide).findByText(/Level three/);

    const created = within(slide)
      .getByText(/Level three/)
      .closest('.report-editor-object') as HTMLElement;
    expect(created).toBeTruthy();
    const paintedH = parseFloat(created.style.height) / 100;
    // Headline 22 pt, three lines: the frame must be tall enough that line 3 is not clipped.
    // 0.18 still lets a scaled page hide line 3 under padding; 0.20 keeps the third line inside.
    expect(paintedH).toBeGreaterThanOrEqual(0.2);
    expect(created.getAttribute('data-text-fit')).not.toBe('truncated');

    fireEvent.click(within(slide).getByText(/Level one/));
    const panel = await screen.findByTestId('report-list-panel');
    const stepper = () => within(panel).getByText(/^\d of 3$/);
    const setStepper = async (want: string) => {
      for (let i = 0; i < 6; i++) {
        if (stepper().textContent === want) return;
        const now = Number((stepper().textContent || '1').split(' ')[0]);
        const target = Number(want.split(' ')[0]);
        // QA 17 Dec moved this stepper with the panel arrows, then clicked Bullets.
        const next = within(panel).queryByRole('button', { name: 'Next line' });
        const prev = within(panel).queryByRole('button', { name: 'Previous line' });
        fireEvent.click(
          target > now
            ? next || within(panel).getByRole('button', { name: 'Increase indent' })
            : prev || within(panel).getByRole('button', { name: 'Decrease indent' })
        );
      }
      expect(stepper().textContent).toBe(want);
    };

    const bulletOnShownLine = async (shown: string, lineText: string) => {
      await setStepper(shown);
      fireEvent.click(within(panel).getByRole('button', { name: '• Bullets' }));
      await waitFor(() => {
        const para = within(slide).getByText(new RegExp(lineText)).closest('[data-list]');
        expect(para?.getAttribute('data-list')).toBe('bullet');
      });
    };

    await bulletOnShownLine('1 of 3', 'Level one');
    await bulletOnShownLine('2 of 3', 'Level two');
    await bulletOnShownLine('3 of 3', 'Level three');

    const paras = [...created.querySelectorAll('.report-editor-text-para')];
    expect(paras.map(node => node.getAttribute('data-list'))).toEqual([
      'bullet',
      'bullet',
      'bullet',
    ]);
    expect(paras.map(node => (node.textContent || '').replace(/^[•–○]\s*/, ''))).toEqual([
      'Level one',
      'Level two',
      'Level three',
    ]);
    expect(parseFloat(created.style.height) / 100).toBeGreaterThanOrEqual(0.2);

    await setStepper('2 of 3');
    fireEvent.click(within(panel).getByRole('button', { name: 'Increase indent' }));
    await waitFor(() => {
      const lineTwo = within(slide)
        .getByText(/Level two/)
        .closest('.report-editor-text-para');
      expect(lineTwo).toBeTruthy();
      const puts = mockedFlowJson.mock.calls.filter(([, init]) => init?.method === 'PUT');
      const body = JSON.parse(String(puts[puts.length - 1]?.[1]?.body));
      const pages = body.document?.pages ?? body.pages;
      const obj = pages
        .flatMap((page: { objects: Record<string, unknown>[] }) => page.objects)
        .find((item: { text?: string }) => item.text === lines);
      const paragraphs = (obj?.paragraphs || []) as { list_indent?: number; listIndent?: number }[];
      expect(paragraphs[1]?.list_indent ?? paragraphs[1]?.listIndent).toBe(1);
      expect(paragraphs[0]?.list_indent ?? paragraphs[0]?.listIndent ?? 0).toBe(0);
    });
  });
});

describe('on-canvas titles follow report language (TEN-143 C3)', () => {
  // Failed before the fix: footers went French but table + slide titles kept
  // "Base: answered · … weighted (unweighted …)" in English (QA 7 Dec).
  function ftShapedBook(opts: {
    title: string;
    baseLabel: string;
    weighted: number;
    unweighted: number;
  }) {
    const banners = Array.from({ length: 13 }, (_, i) => ({
      id: `b${i}`,
      label: i === 0 ? 'Total' : `Region ${i} · long category label that wraps on a dense banner`,
    }));
    return {
      ok: true,
      title: opts.title,
      base_label: opts.baseLabel,
      base_footer: `${opts.baseLabel} · Weighted · Letters: 95% vs column`,
      weight: {
        weight_aware: true,
        weighted_n: opts.weighted,
        unweighted_n: opts.unweighted,
      },
      significance_display: 'column_letters',
      significance_alpha: 0.05,
      letters: [{ stub_row_id: 'agree', banner_id: 'b0', letter: 'BCDEFGHIJKL' }],
      banner_columns: banners,
      rows: [
        {
          id: 'agree',
          label: 'Agree strongly with the statement about the brand',
          cells: banners.map((col, i) => ({
            banner_id: col.id,
            percent: i === 0 ? 69.2 : 40 + i,
          })),
        },
      ],
    };
  }

  it.each([
    {
      name: 'French weighted answered base in title',
      language: 'fr',
      title: 'Favourable — Base: answered · 6,522,467 weighted (unweighted 4,875)',
      slideTitle: 'Slide — Base: answered · 6,522,467 weighted (unweighted 4,875)',
      baseLabel: 'Base: answered · 6,522,467 weighted (unweighted 4,875)',
      weighted: 6522467,
      unweighted: 4875,
      expectTitleHas: ['Favourable', 'answered', '4,875'],
      expectSlideHas: ['Slide', 'answered'],
      expectMissing: [],
    },
    {
      name: 'German asked base in title',
      language: 'de',
      title: 'Frequency Table: Reach — Base: asked, n = 210',
      slideTitle: 'Reach — Base: asked, n = 210',
      baseLabel: 'Base: asked, n = 210',
      weighted: 210,
      unweighted: 180,
      expectTitleHas: ['Reach', 'asked', '210'],
      expectSlideHas: ['Reach', 'asked'],
      expectMissing: [],
    },
    {
      name: 'Spanish answered n in title',
      language: 'es',
      title: 'Brand pick — Base: answered, n = 40',
      slideTitle: 'Pick — Base: answered, n = 40',
      baseLabel: 'Base: answered, n = 40',
      weighted: 40,
      unweighted: 40,
      expectTitleHas: ['Brand pick', 'answered', '40'],
      expectSlideHas: ['Pick', 'answered'],
      expectMissing: [],
    },
  ])(
    'Report canvas shows the API table title and stamped footer ($name)',
    async ({
      language,
      title,
      slideTitle,
      baseLabel,
      weighted,
      unweighted,
      expectTitleHas,
      expectSlideHas,
      expectMissing,
    }) => {
      mockedFlowJson.mockImplementation(
        async (path: string, init?: { method?: string; body?: string }) => {
          if (String(path).includes('/tables/spec-live')) {
            return ftShapedBook({ title, baseLabel, weighted, unweighted });
          }
          if (
            String(path).includes('/report/document') &&
            (!init?.method || init.method === 'GET')
          ) {
            const doc = JSON.parse(JSON.stringify(defaultDocument));
            doc.document.output_language = language;
            doc.document.pages[0].objects[0].text = slideTitle;
            return doc;
          }
          return defaultFlowJson(path, init);
        }
      );
      renderEditor(<ReportEditor datasetId="ds-c3" pins={[]} />);
      await screen.findByText(/69/);
      const canvas = (document.body.textContent || '')
        .replace(/\u00a0/g, ' ')
        .replace(/\u202f/g, ' ');
      for (const part of expectTitleHas) expect(canvas).toContain(part);
      for (const part of expectSlideHas) expect(canvas).toContain(part);
      for (const part of expectMissing) expect(canvas).not.toContain(part);
      // Live FT-shaped paint: long letter cluster stays visible (no clipping of the cell text).
      const letterCell = Array.from(document.querySelectorAll('td[data-value="true"]')).find(node =>
        (node.textContent || '').includes('BCDEFGHIJKL')
      );
      expect(letterCell).toBeTruthy();
      if (letterCell) {
        expect(letterCell.scrollWidth).toBeLessThanOrEqual(letterCell.clientWidth + 1);
      }
    }
  );
});

describe('how-to-read Figures shown follows report language (TEN-143 C5)', () => {
  // Failed before the fix: methods pages had no Figures shown line, so French
  // reports never showed translated statistic names (QA 7 Dec: not testable).
  it.each([
    {
      name: 'French methods notes without Figures shown',
      language: 'fr',
      title: 'How to read this report',
      section: 'Methods',
      body: 'Comparisons use a 95% confidence level. No multiple-comparison correction is applied.',
      expectHas: ['Chiffres présentés', '% colonne'],
      expectMissing: ['Figures shown', 'Column %', 'column_proportion'],
    },
    {
      name: 'German how-to-read page',
      language: 'de',
      title: 'How to read',
      section: 'Methodology',
      body: 'A letter or an arrow compares a group with the rest of the sample.',
      expectHas: ['Angezeigte Werte', 'Spalten-%'],
      expectMissing: ['Figures shown', 'Column %'],
    },
    {
      name: 'Spanish methods already has Figures shown codes to translate',
      language: 'es',
      title: 'Methods',
      section: 'methods',
      body: 'Figures shown: Column %, Mean. Each figure comes from the saved result.',
      expectHas: ['Cifras mostradas', '% columna', 'Media'],
      expectMissing: ['Figures shown', 'Column %', 'Mean'],
    },
  ])(
    'Report canvas shows translated Figures shown ($name)',
    async ({ language, title, section, body, expectHas, expectMissing }) => {
      mockedFlowJson.mockImplementation(
        async (path: string, init?: { method?: string; body?: string }) => {
          if (
            String(path).includes('/report/document') &&
            (!init?.method || init.method === 'GET')
          ) {
            return {
              ok: true,
              has_document: true,
              document: {
                output_language: language,
                pages: [
                  {
                    id: 'methods',
                    title,
                    section,
                    layout_id: 'title_and_content',
                    objects: [
                      {
                        id: 'title-box',
                        kind: 'text',
                        slot_id: 'title',
                        frame: { x: 0.06, y: 0.06, w: 0.88, h: 0.1 },
                        text: title,
                        z_index: 1,
                      },
                      {
                        id: 'body-box',
                        kind: 'text',
                        frame: { x: 0.06, y: 0.2, w: 0.88, h: 0.5 },
                        text: body,
                        z_index: 2,
                      },
                    ],
                  },
                ],
                default_labels: { net: 'NET', total: 'Total' },
              },
            };
          }
          return defaultFlowJson(path, init);
        }
      );
      renderEditor(<ReportEditor datasetId="ds-c5" pins={[]} />);
      await screen.findByText(new RegExp(expectHas[0]));
      const canvas = document.body.textContent || '';
      for (const part of expectHas) expect(canvas).toContain(part);
      for (const part of expectMissing) expect(canvas).not.toContain(part);
    }
  );
});

describe('a table does not repeat the base the page already states (TEN-154)', () => {
  it('drops the base from the table footnote when a page text box says it', async () => {
    mockedFlowJson.mockImplementation((async (path: string, init?: { method?: string }) => {
      if (String(path).includes('/report/document') && (!init?.method || init.method === 'GET')) {
        const doc = JSON.parse(JSON.stringify(defaultDocument));
        doc.document.pages[0].objects.push({
          id: 'base-line',
          kind: 'text',
          frame: { x: 0.1, y: 0.92, w: 0.6, h: 0.05 },
          text: 'Base: all respondents (1,204)',
          z_index: 4,
        });
        return doc;
      }
      return defaultFlowJson(path, init);
    }) as typeof flowJson);
    renderEditor(<ReportEditor datasetId="ds-base" pins={[]} />);
    await screen.findByText('62%');
    expect(
      screen.getByText(/Base: all respondents \(1,204\) · Weighted · Letters: 95% vs column/)
    ).toBeTruthy();
  });
});

describe('commentary linked to its table, and footer switches in the editor (TEN-149)', () => {
  const tableBook = (percent: number) => ({
    ok: true,
    base_label: 'Base: all respondents (500)',
    banner_columns: [{ id: 'total', label: 'Total' }],
    rows: [
      { id: 'r1', label: 'Brand A', kind: 'value', cells: [{ banner_id: 'total', percent }] },
      {
        id: 'r2',
        label: 'Brand B',
        kind: 'value',
        cells: [{ banner_id: 'total', percent: 100 - percent }],
      },
    ],
  });

  function commentaryDocument(
    binding: Record<string, unknown>,
    text = 'Brand A leads at 60%.',
    tables = 1
  ) {
    return {
      ok: true,
      has_document: true,
      document: {
        pages: [
          {
            id: 'page-1',
            title: 'Brand tracker',
            objects: [
              {
                id: 'note',
                kind: 'text',
                frame: { x: 0.1, y: 0.1, w: 0.6, h: 0.1 },
                text,
                binding,
                z_index: 1,
              },
              ...Array.from({ length: tables }, (_, index) => ({
                id: `tbl-${index}`,
                kind: 'table',
                table_spec_id: `spec-${index}`,
                frame: { x: 0.08, y: 0.3, w: 0.84, h: 0.3 },
                z_index: 2 + index,
              })),
            ],
          },
        ],
        default_labels: { net: 'NET', total: 'Total' },
      },
    };
  }

  function serve(
    stored: unknown,
    options: {
      percent: number;
      rewriteTo?: string;
      reply?: (body: Record<string, unknown>) => unknown;
    }
  ) {
    mockedFlowJson.mockImplementation((async (
      path: string,
      init?: { method?: string; body?: string }
    ) => {
      const url = String(path);
      if (url.includes('/report/document') && (!init?.method || init.method === 'GET'))
        return stored;
      if (url.includes('/report/live-text/refresh')) {
        const body = JSON.parse(String(init?.body || '{}')) as Record<string, unknown>;
        if (options.reply) return options.reply(body);
        const document = body.document as {
          pages: Array<{ objects: Array<Record<string, unknown>> }>;
        };
        document.pages[0]!.objects = document.pages[0]!.objects.map(obj =>
          obj.id === 'note'
            ? {
                ...obj,
                text: options.rewriteTo || 'Rewritten.',
                binding: {
                  ...(obj.binding as object),
                  stale: false,
                  reason: null,
                  fingerprint: 'new',
                },
              }
            : obj
        );
        return { ok: true, document, rewritten: [{ page_id: 'page-1', object_id: 'note' }] };
      }
      if (url.includes('/tables/')) return tableBook(options.percent);
      return { ok: true };
    }) as typeof flowJson);
  }

  const refreshCalls = () =>
    mockedFlowJson.mock.calls.filter(([path]) => String(path).includes('/live-text/refresh'));

  it.each([
    { text: 'Brand A leads at 60%.', rewriteTo: 'Brand A now leads at 70%.' },
    { text: 'Most people pick A.', rewriteTo: 'Brand A is picked by 70%.' },
    { text: 'x', rewriteTo: 'Brand A: 70%.' },
  ])(
    'a flagged commentary says why and rewrites in one click: $text',
    async ({ text, rewriteTo }) => {
      serve(
        commentaryDocument(
          {
            kind: 'commentary',
            source_object_id: 'tbl-0',
            table_spec_id: 'spec-0',
            fingerprint: 'old',
          },
          text
        ),
        {
          percent: 70,
          rewriteTo,
        }
      );
      renderEditor(<ReportEditor datasetId="ds-1" pins={[]} />);
      fireEvent.click(await screen.findByText(text));
      expect(await screen.findByText(/numbers changed since this was written/)).toBeTruthy();
      expect(refreshCalls()).toHaveLength(0);
      fireEvent.click(screen.getByRole('button', { name: 'Rewrite from current numbers' }));
      expect(await screen.findByText(rewriteTo)).toBeTruthy();
      expect(refreshCalls()).toHaveLength(1);
      const sent = JSON.parse(String((refreshCalls()[0]![1] as { body: string }).body));
      expect(sent.rewrite).toEqual([{ page_id: 'page-1', object_id: 'note' }]);
      expect(sent.save).toBe(false);
    }
  );

  it('commentary set to follow its table rewrites itself, and unflagged commentary is left alone', async () => {
    serve(
      commentaryDocument({
        kind: 'commentary',
        source_object_id: 'tbl-0',
        table_spec_id: 'spec-0',
        fingerprint: 'old',
        auto: true,
      }),
      { percent: 70, rewriteTo: 'Brand A now leads at 70%.' }
    );
    renderEditor(<ReportEditor datasetId="ds-1" pins={[]} />);
    expect(await screen.findByText('Brand A now leads at 70%.')).toBeTruthy();
    expect(refreshCalls()).toHaveLength(1);
  });

  it('does not rewrite what the table still agrees with', async () => {
    serve(
      commentaryDocument({
        kind: 'commentary',
        source_object_id: 'tbl-0',
        table_spec_id: 'spec-0',
        auto: true,
      }),
      {
        percent: 60,
      }
    );
    renderEditor(<ReportEditor datasetId="ds-1" pins={[]} />);
    await screen.findByText('Brand A leads at 60%.');
    await new Promise(resolve => setTimeout(resolve, 80));
    expect(refreshCalls()).toHaveLength(0);
  });

  it('says so when the table has no shares to cite and keeps the wording', async () => {
    serve(
      commentaryDocument({
        kind: 'commentary',
        source_object_id: 'tbl-0',
        table_spec_id: 'spec-0',
        fingerprint: 'old',
      }),
      {
        percent: 70,
        reply: body => ({ ok: true, document: body.document, rewritten: [] }),
      }
    );
    renderEditor(<ReportEditor datasetId="ds-1" pins={[]} />);
    fireEvent.click(await screen.findByText('Brand A leads at 60%.'));
    fireEvent.click(await screen.findByRole('button', { name: 'Rewrite from current numbers' }));
    expect(await screen.findByText(/no shares to cite/)).toBeTruthy();
    expect(screen.getAllByText('Brand A leads at 60%.').length).toBeGreaterThan(0);
  });

  it('the follow-the-table choice is saved on the commentary', async () => {
    serve(
      commentaryDocument({
        kind: 'commentary',
        source_object_id: 'tbl-0',
        table_spec_id: 'spec-0',
      }),
      {
        percent: 60,
      }
    );
    renderEditor(<ReportEditor datasetId="ds-1" pins={[]} />);
    fireEvent.click(await screen.findByText('Brand A leads at 60%.'));
    const box = (await screen.findByLabelText(
      'Rewrite by itself when the table changes'
    )) as HTMLElement;
    expect(box.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(box);
    await waitFor(() => {
      const put = mockedFlowJson.mock.calls.filter(
        ([, init]) => (init as { method?: string } | undefined)?.method === 'PUT'
      );
      const body = JSON.parse(String((put.at(-1)![1] as { body: string }).body));
      expect(
        body.document.pages[0].objects.find((o: { id: string }) => o.id === 'note').binding.auto
      ).toBe(true);
    });
  });

  it.each([
    { prose: 'Brand A leads at 60%.', tableLabel: /T1 ·/ },
    { prose: 'Most people pick the top brand.', tableLabel: /T1 ·/ },
    { prose: 'Share among young adults is steady.', tableLabel: /T1 ·/ },
  ])(
    'Written from mouse pick links commentary and keeps the link in the save: $prose',
    async ({ prose, tableLabel }) => {
      Element.prototype.scrollIntoView = jest.fn();
      serve(
        {
          ok: true,
          has_document: true,
          document: {
            pages: [
              {
                id: 'page-1',
                title: 'Chart + commentary',
                objects: [
                  {
                    id: 'note',
                    kind: 'text',
                    frame: { x: 0.55, y: 0.2, w: 0.4, h: 0.4 },
                    text: prose,
                    z_index: 1,
                  },
                  {
                    id: 'tbl-0',
                    kind: 'table',
                    table_spec_id: 'spec-0',
                    frame: { x: 0.08, y: 0.2, w: 0.4, h: 0.5 },
                    z_index: 2,
                  },
                ],
              },
            ],
            default_labels: { net: 'NET', total: 'Total' },
          },
        },
        { percent: 60 }
      );
      renderEditor(<ReportEditor datasetId="ds-1" pins={[]} />);
      fireEvent.click(await screen.findByText(prose));
      const inspector = screen.getByLabelText('Object inspector');
      const trigger = within(inspector).getByRole('combobox', { name: 'Commentary table' });
      expect(trigger.textContent || '').toMatch(/Not linked/);
      fireEvent.click(trigger);
      fireEvent.click(await screen.findByRole('option', { name: tableLabel }));
      await waitFor(() => {
        const put = mockedFlowJson.mock.calls.filter(
          ([, init]) => (init as { method?: string } | undefined)?.method === 'PUT'
        );
        expect(put.length).toBeGreaterThan(0);
        const body = JSON.parse(String((put.at(-1)![1] as { body: string }).body));
        const note = body.document.pages[0].objects.find((o: { id: string }) => o.id === 'note');
        expect(note.binding?.kind).toBe('commentary');
        expect(note.binding?.source_object_id).toBe('tbl-0');
      });
      expect(
        within(inspector).getByRole('combobox', { name: 'Commentary table' }).textContent || ''
      ).not.toMatch(/Not linked/);
    }
  );

  it.each([
    {
      query: /T2 · Have you heard/,
      specId: 'spec-heard',
      labelBit: 'Have you heard',
      prose: 'Brand A leads at 60%.',
    },
    {
      query: /T4 · Bean preference/,
      specId: 'spec-bean',
      labelBit: 'Bean preference',
      prose: 'Most people pick the top brand.',
    },
    {
      query: /T6 · Satisfaction by region/,
      specId: 'spec-sat',
      labelBit: 'Satisfaction by region',
      prose: 'Share among young adults is steady.',
    },
  ])(
    'Written from links a saved table with no placed object (chart + commentary): $query',
    async ({ query, specId, labelBit, prose }) => {
      Element.prototype.scrollIntoView = jest.fn();
      mockedFlowJson.mockImplementation((async (
        path: string,
        init?: { method?: string; body?: string }
      ) => {
        const url = String(path);
        if (url.includes('/report/document') && (!init?.method || init.method === 'GET')) {
          return {
            ok: true,
            has_document: true,
            document: {
              pages: [
                {
                  id: 'page-2',
                  title: 'Chart + commentary',
                  objects: [
                    {
                      id: 'note',
                      kind: 'text',
                      frame: { x: 0.55, y: 0.2, w: 0.4, h: 0.4 },
                      text: prose,
                      z_index: 1,
                    },
                    {
                      id: 'chart-0',
                      kind: 'chart',
                      table_spec_id: 'spec-heard',
                      frame: { x: 0.08, y: 0.2, w: 0.4, h: 0.5 },
                      z_index: 2,
                    },
                  ],
                },
              ],
              default_labels: { net: 'NET', total: 'Total' },
            },
          };
        }
        if (/\/datasets\/[^/]+\/tables(\?.*)?$/.test(url)) {
          return {
            ok: true,
            specs: [
              { spec_id: 'spec-heard', label: 'Have you heard of Brew & Co?', number: 2 },
              { spec_id: 'spec-bean', label: 'Bean preference', number: 4 },
              { spec_id: 'spec-sat', label: 'Satisfaction by region', number: 6 },
            ],
          };
        }
        if (init?.method === 'PUT') {
          return { ok: true, document: JSON.parse(String(init.body || '{}')).document };
        }
        return { ok: true };
      }) as typeof flowJson);
      renderEditor(<ReportEditor datasetId="ds-1" pins={[]} />);
      fireEvent.click(await screen.findByText(prose));
      const inspector = screen.getByLabelText('Object inspector');
      const trigger = within(inspector).getByRole('combobox', { name: 'Commentary table' });
      expect(trigger.textContent || '').toMatch(/Not linked/);
      fireEvent.click(trigger);
      const option = await screen.findByRole('option', { name: query });
      fireEvent.pointerDown(option, { button: 0 });
      fireEvent.click(option);
      await waitFor(() => {
        const put = mockedFlowJson.mock.calls.filter(
          ([, init]) => (init as { method?: string } | undefined)?.method === 'PUT'
        );
        expect(put.length).toBeGreaterThan(0);
        const body = JSON.parse(String((put.at(-1)![1] as { body: string }).body));
        const note = body.document.pages[0].objects.find((o: { id: string }) => o.id === 'note');
        expect(note.binding?.kind).toBe('commentary');
        expect(note.binding?.table_spec_id).toBe(specId);
        expect(note.binding?.source_object_id == null).toBe(true);
      });
      expect(
        within(inspector).getByRole('combobox', { name: 'Commentary table' }).textContent || ''
      ).toContain(labelBit);
      expect(
        within(inspector).getByRole('combobox', { name: 'Commentary table' }).textContent || ''
      ).not.toMatch(/Not linked/);
    }
  );

  it.each([
    { search: 'Bean', specId: 'spec-bean', labelBit: 'Bean preference' },
    { search: 'Satisfaction', specId: 'spec-sat', labelBit: 'Satisfaction by region' },
    { search: 'heard', specId: 'spec-heard', labelBit: 'Have you heard' },
  ])(
    'Written from keyboard Enter links a saved table with no placed object: $search',
    async ({ search, specId, labelBit }) => {
      Element.prototype.scrollIntoView = jest.fn();
      mockedFlowJson.mockImplementation((async (
        path: string,
        init?: { method?: string; body?: string }
      ) => {
        const url = String(path);
        if (url.includes('/report/document') && (!init?.method || init.method === 'GET')) {
          return {
            ok: true,
            has_document: true,
            document: {
              pages: [
                {
                  id: 'page-2',
                  title: 'Chart + commentary',
                  objects: [
                    {
                      id: 'note',
                      kind: 'text',
                      frame: { x: 0.55, y: 0.2, w: 0.4, h: 0.4 },
                      text: 'Share looks steady.',
                      z_index: 1,
                    },
                  ],
                },
              ],
              default_labels: { net: 'NET', total: 'Total' },
            },
          };
        }
        if (/\/datasets\/[^/]+\/tables(\?.*)?$/.test(url)) {
          return {
            ok: true,
            specs: [
              { spec_id: 'spec-heard', label: 'Have you heard of Brew & Co?', number: 2 },
              { spec_id: 'spec-bean', label: 'Bean preference', number: 4 },
              { spec_id: 'spec-sat', label: 'Satisfaction by region', number: 6 },
            ],
          };
        }
        if (init?.method === 'PUT') {
          return { ok: true, document: JSON.parse(String(init.body || '{}')).document };
        }
        return { ok: true };
      }) as typeof flowJson);
      renderEditor(<ReportEditor datasetId="ds-1" pins={[]} />);
      fireEvent.click(await screen.findByText('Share looks steady.'));
      const inspector = screen.getByLabelText('Object inspector');
      const trigger = within(inspector).getByRole('combobox', { name: 'Commentary table' });
      fireEvent.click(trigger);
      const input = await screen.findByPlaceholderText(/Search tables/i);
      fireEvent.change(input, { target: { value: search } });
      fireEvent.keyDown(input, { key: 'ArrowDown' });
      fireEvent.keyDown(input, { key: 'Enter' });
      await waitFor(() => {
        const put = mockedFlowJson.mock.calls.filter(
          ([, init]) => (init as { method?: string } | undefined)?.method === 'PUT'
        );
        expect(put.length).toBeGreaterThan(0);
        const body = JSON.parse(String((put.at(-1)![1] as { body: string }).body));
        const note = body.document.pages[0].objects.find((o: { id: string }) => o.id === 'note');
        expect(note.binding?.kind).toBe('commentary');
        expect(note.binding?.table_spec_id).toBe(specId);
      });
      const linkedTrigger = within(inspector).getByRole('combobox', { name: 'Commentary table' });
      expect(linkedTrigger.textContent || '').toContain(labelBit);
      expect(linkedTrigger.textContent || '').not.toMatch(/Not linked/);
    }
  );

  it.each([
    { label: 'Page numbers on export', key: 'page_numbers' },
    { label: 'Base line under each table', key: 'base_line' },
  ])('the report-wide switch "$label" is saved with the report', async ({ label, key }) => {
    serve(
      commentaryDocument(
        { kind: 'commentary', source_object_id: 'tbl-0', table_spec_id: 'spec-0' },
        'Plain',
        2
      ),
      {
        percent: 60,
      }
    );
    renderEditor(<ReportEditor datasetId="ds-1" pins={[]} />);
    await screen.findByText('Plain');
    fireEvent.click(await screen.findByLabelText(label));
    await waitFor(() => {
      const put = mockedFlowJson.mock.calls.filter(
        ([, init]) => (init as { method?: string } | undefined)?.method === 'PUT'
      );
      expect(put.length).toBeGreaterThan(0);
      const body = JSON.parse(String((put.at(-1)![1] as { body: string }).body));
      expect(body.document.page_footer[key]).toBe(true);
      if (key === 'base_line') {
        const lines = body.document.pages[0].objects.filter(
          (o: { binding?: { kind?: string; auto?: boolean } }) =>
            o.binding?.kind === 'sample_size' && o.binding.auto
        );
        expect(lines).toHaveLength(2);
      }
    });
  });
});

describe('TEN-149 From lists tables on other pages', () => {
  function multiPageDoc() {
    return {
      ok: true,
      has_document: true,
      document: {
        pages: [
          {
            id: 'page-brief',
            title: 'Board briefing',
            layout_id: 'title_and_content',
            objects: [
              {
                id: 'note',
                kind: 'text',
                frame: { x: 0.1, y: 0.2, w: 0.7, h: 0.2 },
                text: 'Reach is up this wave.',
                text_style: { font_size_pt: 16 },
                z_index: 1,
                binding: {
                  kind: 'cell',
                  row_key: 'Prompted awareness',
                  col_key: 'Total',
                  table_spec_id: 'spec-live',
                },
              },
            ],
          },
          {
            id: 'page-table',
            title: 'Awareness by age',
            layout_id: 'title_and_content',
            objects: [
              {
                id: 'table-a',
                kind: 'table',
                table_spec_id: 'spec-live',
                frame: { x: 0.08, y: 0.28, w: 0.84, h: 0.5 },
                table_style: { preset: 'default' },
                table_rules: [],
                table_edits: {},
                z_index: 2,
              },
            ],
          },
        ],
        default_labels: { net: 'NET', total: 'Total' },
      },
    };
  }

  it.each([
    'Board briefing',
    'Implications-style page with no table',
    'Summary without a local grid',
  ])('From lists the table from another page when on %s', async title => {
    const payload = multiPageDoc();
    if (title !== 'Board briefing') {
      payload.document.pages[0]!.title = title;
    }
    mockedFlowJson.mockImplementation(async (path: string, init?: { method?: string }) => {
      if (String(path).includes('/report/document') && (!init?.method || init.method === 'GET')) {
        return payload;
      }
      return defaultFlowJson(path, init);
    });
    renderEditor(<ReportEditor datasetId="ds-1" pins={[]} />);
    fireEvent.click(await screen.findByText('Reach is up this wave.'));
    const inspector = screen.getByLabelText('Object inspector');
    const from = within(inspector).getByRole('combobox', { name: 'Source table' });
    expect(from).toBeTruthy();
    expect(within(inspector).queryByText('No table on this page')).toBeNull();
    expect(within(inspector).queryByText('No table in this report')).toBeNull();
    // Linked by tableSpecId to the table that lives on the other page.
    expect(from.textContent || '').toMatch(/Awareness by age/);
    expect(from.textContent || '').not.toMatch(/No table/);
  });

  it('Add text places the new box below the slide title', async () => {
    const saved: Array<{ pages: Array<{ objects: Array<{ id: string; frame: { y: number } }> }> }> =
      [];
    mockedFlowJson.mockImplementation(
      async (path: string, init?: { method?: string; body?: string }) => {
        if (init?.method === 'PUT') {
          const document = JSON.parse(String(init.body || '{}')).document;
          saved.push(document);
          return { ok: true, document, n_pages: document.pages.length };
        }
        return defaultFlowJson(path, init);
      }
    );
    renderEditor(<ReportEditor datasetId="ds-1" pins={[]} />);
    await screen.findByText('Awareness is up');
    fireEvent.click(screen.getByRole('button', { name: 'Text' }));
    await waitFor(() => expect(saved.length).toBeGreaterThan(0));
    const page = saved[saved.length - 1]!.pages[0]!;
    const title = page.objects.find(obj => obj.id === 'text-a');
    const created = page.objects.find(obj => obj.id !== 'text-a' && obj.id !== 'text-b');
    expect(title).toBeTruthy();
    expect(created).toBeTruthy();
    expect(created!.frame.y).toBeGreaterThan(title!.frame.y + 0.1);
  });

  it('Add text box on Coffee QA r21 slide 2 stays off the headline and does not raise Objects overlap', async () => {
    const headline = 'Satisfaction holds, but younger drinkers are less loyal than last wave';
    const coffeeDoc = {
      ok: true,
      has_document: true,
      document: {
        pages: [
          {
            id: 'page-cover',
            title: 'Coffee QA r21',
            layout_id: 'title_page',
            objects: [
              {
                id: 'cover-title',
                kind: 'text',
                slot_id: 'title',
                frame: { x: 0.06, y: 0.3, w: 0.88, h: 0.2 },
                text: 'Coffee QA r21',
                text_style: { font_size_pt: 36, bold: true },
                z_index: 1,
              },
            ],
          },
          {
            id: 'page-finding',
            title: headline,
            layout_id: 'title_and_content',
            objects: [
              {
                id: 'finding-headline',
                kind: 'text',
                slot_id: 'title',
                frame: { x: 0.06, y: 0.06, w: 0.88, h: 0.12 },
                text: headline,
                text_style: { font_size_pt: 28, bold: true },
                z_index: 1,
              },
              {
                id: 'finding-table',
                kind: 'table',
                slot_id: 'content',
                table_spec_id: 'spec-live',
                frame: { x: 0.06, y: 0.22, w: 0.88, h: 0.58 },
                table_style: { preset: 'default' },
                table_rules: [],
                table_edits: {},
                z_index: 2,
              },
              {
                id: 'finding-base',
                kind: 'text',
                frame: { x: 0.06, y: 0.88, w: 0.88, h: 0.08 },
                text: 'Base: all respondents (n=1,204)',
                text_style: { font_size_pt: 12 },
                z_index: 3,
              },
            ],
          },
        ],
        default_labels: { net: 'NET', total: 'Total' },
      },
    };
    const saved: Array<{
      pages: Array<{
        objects: Array<{
          id: string;
          text?: string;
          frame: { x: number; y: number; w: number; h: number };
        }>;
      }>;
    }> = [];
    mockedFlowJson.mockImplementation(
      async (path: string, init?: { method?: string; body?: string }) => {
        if (String(path).includes('/report/document') && (!init?.method || init.method === 'GET')) {
          return coffeeDoc;
        }
        if (init?.method === 'PUT') {
          const document = JSON.parse(String(init.body || '{}')).document;
          saved.push(document);
          return { ok: true, document, n_pages: document.pages.length };
        }
        return defaultFlowJson(path, init);
      }
    );

    renderEditor(<ReportEditor datasetId="ds-coffee-r21" pins={[]} />);
    await screen.findByRole('toolbar', { name: 'Report formatting' });
    fireEvent.click(await screen.findByRole('button', { name: `Page 2: ${headline}` }));
    const slide = (await screen.findByLabelText(headline)) as HTMLElement;
    await within(slide).findByText(headline);
    await waitFor(() => expect(slide.querySelector('[data-kind="table"]')).toBeTruthy());
    // Rest-of-deck fit runs after first paint and snaps the base under the table.
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 20));
    });

    fireEvent.click(screen.getByRole('button', { name: 'Add text box' }));
    await within(slide).findByText('New text');

    const frameOf = (node: Element) => {
      const el = node as HTMLElement;
      return {
        x: parseFloat(el.style.left) / 100,
        y: parseFloat(el.style.top) / 100,
        w: parseFloat(el.style.width) / 100,
        h: parseFloat(el.style.height) / 100,
      };
    };
    const overlaps = (
      a: { x: number; y: number; w: number; h: number },
      b: { x: number; y: number; w: number; h: number }
    ) =>
      a.x < b.x + b.w - 0.01 &&
      a.x + a.w > b.x + 0.01 &&
      a.y < b.y + b.h - 0.01 &&
      a.y + a.h > b.y + 0.01;

    const headlineNode = within(slide)
      .getByText(headline)
      .closest('.report-editor-object') as HTMLElement;
    const createdNode = within(slide)
      .getByText('New text')
      .closest('.report-editor-object') as HTMLElement;
    expect(headlineNode).toBeTruthy();
    expect(createdNode).toBeTruthy();
    expect(overlaps(frameOf(createdNode), frameOf(headlineNode))).toBe(false);
    expect(screen.queryByTestId('report-overlap-banner')).toBeNull();
    expect(screen.queryByText('Objects overlap.')).toBeNull();

    await waitFor(() => expect(saved.length).toBeGreaterThan(0));
    const page = saved[saved.length - 1]!.pages[1]!;
    const title = page.objects.find(obj => obj.id === 'finding-headline');
    const created = page.objects.find(obj => obj.text === 'New text');
    expect(title).toBeTruthy();
    expect(created).toBeTruthy();
    expect(overlaps(created!.frame, title!.frame)).toBe(false);
  });
});

describe('Cmd/Ctrl-click follows in-report page links (TEN-143 C7)', () => {
  // Failed before the fix: Hyperlink → Page in this report saved the page: href,
  // but nothing on the canvas followed it (QA 9 Dec).
  it.each([
    { label: 'See evidence', targetTitle: 'Evidence' },
    { label: 'Open appendix', targetTitle: 'Appendix' },
    { label: 'Methods notes', targetTitle: 'Methods' },
  ])('jumps to $targetTitle from "$label"', async ({ label, targetTitle }) => {
    mockedFlowJson.mockImplementation(async (path, init) => {
      if (String(path).includes('/report/document') && (!init?.method || init.method === 'GET')) {
        return {
          ok: true,
          has_document: true,
          document: {
            pages: [
              {
                id: 'page-start',
                title: 'Start',
                layout_id: 'title_and_content',
                objects: [
                  {
                    id: 'link-box',
                    kind: 'text',
                    frame: { x: 0.1, y: 0.2, w: 0.6, h: 0.15 },
                    text: label,
                    runs: [{ text: label, href: 'page:page-target' }],
                    text_style: { font_size_pt: 18, underline: true },
                    z_index: 1,
                  },
                ],
              },
              {
                id: 'page-target',
                title: targetTitle,
                layout_id: 'title_only',
                objects: [
                  {
                    id: 'target-title',
                    kind: 'text',
                    slot_id: 'title',
                    frame: { x: 0.1, y: 0.1, w: 0.7, h: 0.12 },
                    text: targetTitle,
                    text_style: { font_size_pt: 28, bold: true },
                    z_index: 1,
                  },
                ],
              },
            ],
            default_labels: { net: 'NET', total: 'Total' },
          },
        };
      }
      return defaultFlowJson(path, init);
    });
    renderEditor(<ReportEditor datasetId="ds-page-link" pins={[]} />);
    const linked = await screen.findByText(label);
    expect(screen.getByLabelText('Page 1: Start').getAttribute('data-active')).toBe('true');
    fireEvent.click(linked.closest('[data-kind="text"]') || linked, { metaKey: true });
    await waitFor(() => {
      expect(screen.getByLabelText(`Page 2: ${targetTitle}`).getAttribute('data-active')).toBe(
        'true'
      );
    });
    expect(screen.getByLabelText(targetTitle) || screen.getByText(targetTitle)).toBeTruthy();
  });

  it('follows a title link on a plain click and shows the title as linked', async () => {
    // QA 25 Dec: the slide 3 title was linked to page 5. Click did nothing and
    // the title did not look linked. The saved href sat on the object, not a run.
    mockedFlowJson.mockImplementation(async (path, init) => {
      if (String(path).includes('/report/document') && (!init?.method || init.method === 'GET')) {
        return {
          ok: true,
          has_document: true,
          document: {
            pages: [
              {
                id: 'page-start',
                title: 'Slide 3',
                layout_id: 'title_only',
                objects: [
                  {
                    id: 'title-link',
                    kind: 'text',
                    slot_id: 'title',
                    frame: { x: 0.08, y: 0.08, w: 0.8, h: 0.12 },
                    text: 'Open the later slide',
                    href: 'page:page-target',
                    text_style: { font_size_pt: 28, bold: true },
                    z_index: 1,
                  },
                ],
              },
              {
                id: 'page-target',
                title: 'Slide 5',
                layout_id: 'title_only',
                objects: [
                  {
                    id: 'target-title',
                    kind: 'text',
                    slot_id: 'title',
                    frame: { x: 0.1, y: 0.1, w: 0.7, h: 0.12 },
                    text: 'Slide 5',
                    text_style: { font_size_pt: 28, bold: true },
                    z_index: 1,
                  },
                ],
              },
            ],
            default_labels: { net: 'NET', total: 'Total' },
          },
        };
      }
      return defaultFlowJson(path, init);
    });
    renderEditor(<ReportEditor datasetId="ds-page-link-plain" pins={[]} />);
    const linked = await screen.findByText('Open the later slide');
    const box = linked.closest('[data-kind="text"]') as HTMLElement | null;
    expect(box).toBeTruthy();
    expect(box?.style.textDecoration || '').toMatch(/underline/);
    fireEvent.click(box || linked);
    await waitFor(() => {
      expect(screen.getByLabelText('Page 2: Slide 5').getAttribute('data-active')).toBe('true');
    });
  });
});

describe('French methods notes on the Report canvas (TEN-143 C2)', () => {
  it('translates weighting, bases by question and comparisons on the page', async () => {
    mockedFlowJson.mockImplementation(async (path, init) => {
      if (String(path).includes('/report/document') && (!init?.method || init.method === 'GET')) {
        return {
          ok: true,
          has_document: true,
          document: {
            output_language: 'fr',
            pages: [
              {
                id: 'methods',
                title: 'How to read this report',
                section: 'Methods',
                layout_id: 'title_and_content',
                objects: [
                  {
                    id: 'body',
                    kind: 'text',
                    frame: { x: 0.06, y: 0.2, w: 0.88, h: 0.5 },
                    text: 'Weighting: Raked weight. Bases by question: Taste: Base 40. Comparisons use a 95% confidence level.',
                    z_index: 1,
                  },
                ],
              },
            ],
            default_labels: { net: 'NET', total: 'Total' },
          },
        };
      }
      return defaultFlowJson(path, init);
    });
    renderEditor(<ReportEditor datasetId="ds-c2-fr" pins={[]} />);
    expect(await screen.findByText(/Pondération : Raked weight/)).toBeTruthy();
    const canvas = (document.body.textContent || '').replace(/\s+/g, ' ');
    expect(canvas).toContain('Bases par question : Taste: Base 40.');
    expect(canvas).toContain('Les comparaisons utilisent un niveau de confiance de 95 %');
    expect(canvas).not.toMatch(/Weighting:|Bases by question|Comparisons use/);
  });
});

describe('ReportEditor open does not rewrite a large deck', () => {
  it('mounts a multi-object deck without an update loop or a PUT', async () => {
    const RealResizeObserver = global.ResizeObserver;
    // Drive fit-zoom the way the browser does (jest.setup stubs RO as a no-op).
    global.ResizeObserver = jest.fn().mockImplementation(callback => ({
      observe: (el: Element) => {
        callback(
          [
            {
              target: el,
              contentRect: { width: 960, height: 640, top: 0, left: 0, bottom: 640, right: 960 },
            },
          ],
          {} as ResizeObserver
        );
      },
      unobserve: jest.fn(),
      disconnect: jest.fn(),
    }));
    const objects = Array.from({ length: 24 }, (_, index) => ({
      id: `obj-${index}`,
      kind: index % 3 === 0 ? 'table' : index % 3 === 1 ? 'chart' : 'text',
      frame: { x: 0.04, y: 0.04 + (index % 8) * 0.1, w: 0.4, h: 0.08 },
      text: index % 3 === 2 ? `Finding ${index}` : undefined,
      table_spec_id: index % 3 === 0 ? 'spec-live' : undefined,
      chart_spec_id: index % 3 === 1 ? 'chart-live' : undefined,
      binding:
        index % 3 === 2
          ? { kind: 'cell', table_spec_id: 'spec-live', row_id: 'aware', banner_id: 'total' }
          : undefined,
      text_style: { font_size_pt: 14, bold: false },
      z_index: index + 1,
    }));
    mockedFlowJson.mockImplementation(async (path: string, init?: RequestInit) => {
      if (String(path).includes('/report/document') && (!init?.method || init.method === 'GET')) {
        return {
          ok: true,
          has_document: true,
          document: {
            page_footer: { base_line: true, page_numbers: true },
            pages: [
              { id: 'page-a', title: 'One', layout_id: 'blank', objects },
              {
                id: 'page-b',
                title: 'Reach overview',
                layout_id: 'blank',
                objects: objects.slice(0, 8),
              },
            ],
          },
        };
      }
      return defaultFlowJson(path, init);
    });
    try {
      renderEditor(<ReportEditor datasetId="ds-large" pins={[]} />);
      expect(await screen.findByText('Finding 2')).toBeTruthy();
      await waitFor(() => {
        expect(screen.getByLabelText('One')).toBeTruthy();
      });
      await act(async () => {
        screen.getByLabelText('Page 2: Reach overview').click();
        await new Promise(resolve => setTimeout(resolve, 700));
      });
      await waitFor(() => {
        expect(screen.getByLabelText('Page 2: Reach overview').getAttribute('data-active')).toBe(
          'true'
        );
      });
      const puts = mockedFlowJson.mock.calls.filter(
        call => String(call[0]).includes('/report/document') && call[1]?.method === 'PUT'
      );
      expect(puts).toHaveLength(0);
    } finally {
      global.ResizeObserver = RealResizeObserver;
    }
  });
});
