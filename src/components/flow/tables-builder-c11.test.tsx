/**
 * TEN-253 C11: Tables rail open + banner rebuild must keep the open table.
 * Tests the TablesBuilder entry point (Coffee check path), not helpers alone.
 */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const fetchTableBook = jest.fn();
const fetchDatasetTableList = jest.fn();
const fetchDatasetMetadata = jest.fn();
const fetchDatasetBannerBooks = jest.fn();
const fetchDatasetAudiencesCached = jest.fn();
const fetchColumnValues = jest.fn();
const loadProjectTables = jest.fn();
const flowJson = jest.fn();
const resolveTablePayload = jest.fn(async (body: unknown) => body);

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), prefetch: jest.fn() }),
}));

jest.mock('@/lib/flow-api', () => ({
  flowJson: (...args: unknown[]) => flowJson(...args),
  flowFetch: jest.fn(),
}));

jest.mock('@/lib/tables-async', () => {
  const actual = jest.requireActual('@/lib/tables-async') as Record<string, unknown>;
  return {
    ...actual,
    resolveTablePayload: (...args: unknown[]) => resolveTablePayload(...args),
    resolveTablePayloadRetry: async (body: unknown) => {
      let last: unknown;
      for (let attempt = 0; attempt < 4; attempt += 1) {
        try {
          return await resolveTablePayload(body);
        } catch (err) {
          last = err;
          const status = (err as { status?: number })?.status;
          if (status !== 202 && status !== 500) throw err;
        }
      }
      throw last;
    },
  };
});

jest.mock('@/components/flow/project-tables', () => {
  const actual = jest.requireActual('@/components/flow/project-tables');
  return {
    ...actual,
    loadProjectTables: (...args: unknown[]) => loadProjectTables(...args),
  };
});

jest.mock('@/hooks/api/use-project-data', () => {
  const actual = jest.requireActual('@/hooks/api/use-project-data');
  return {
    ...actual,
    fetchTableBook: (...args: unknown[]) => fetchTableBook(...args),
    fetchDatasetTableList: (...args: unknown[]) => fetchDatasetTableList(...args),
    fetchDatasetMetadata: (...args: unknown[]) => fetchDatasetMetadata(...args),
    fetchDatasetBannerBooks: (...args: unknown[]) => fetchDatasetBannerBooks(...args),
    fetchDatasetAudiencesCached: (...args: unknown[]) => fetchDatasetAudiencesCached(...args),
    fetchColumnValues: (...args: unknown[]) => fetchColumnValues(...args),
    seedTableBook: jest.fn(),
  };
});

jest.mock('@/components/flow/agent-thread', () => ({
  AgentThread: () => null,
}));

import { TablesBuilder } from '@/components/flow/survey-screens';

function book(
  id: string,
  stub: string,
  banners: string[],
  label: string,
  number?: number,
  extras?: {
    base_population?: 'answered' | 'asked' | 'all';
    base_label?: string;
    unweighted_n?: number;
  }
) {
  const basePopulation = extras?.base_population ?? 'answered';
  const unweighted = extras?.unweighted_n ?? 500;
  const baseLabel =
    extras?.base_label ??
    (basePopulation === 'asked'
      ? `Base: asked · 480 weighted (unweighted ${unweighted})`
      : basePopulation === 'all'
        ? `Base: all respondents · 800 weighted (unweighted 800)`
        : `Base: answered · 480 weighted (unweighted ${unweighted})`);
  return {
    spec: {
      id,
      label,
      stubs: [{ column: stub, nets: [{ label: 'Top 2 box', values: ['4', '5'] }] }],
      banners: banners.map(column => ({ column })),
      statistics: ['column_proportion'],
      nest_banners: false,
      decimals: { column_proportion: 0 },
      base_population: basePopulation,
    },
    stubs: [{ column: stub, label }],
    banner_columns: banners.map(column => ({ id: column, label: column })),
    rows: [
      {
        id: 'r1',
        label: 'Row',
        kind: 'value',
        cells: banners.map(column => ({ banner_id: column, percent: 20 })),
      },
    ],
    table_number: number ?? (id === 'spec-t6' ? 6 : 8),
    base_population: basePopulation,
    base_label: baseLabel,
    base_footer: `Base: ${basePopulation === 'all' ? 'all respondents' : basePopulation} ${unweighted} of 800`,
    answered_n: unweighted,
    respondent_n: 800,
    weight: {
      weight_aware: true,
      weighted_n: basePopulation === 'all' ? 800 : 480,
      unweighted_n: unweighted,
    },
  };
}

function renderBuilder() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <TablesBuilder datasetId="ds-coffee" projectId="proj-1" ready />
    </QueryClientProvider>
  );
}

const META = {
  columns: [
    {
      name: 'spend',
      label: 'Monthly spend',
      type: 'numeric',
      value_labels: { '1': 'One', '2': 'Two', '3': 'Three', '4': 'Four', '5': 'Five' },
    },
    {
      name: 'sat_reason',
      label: 'Satisfaction reason',
      type: 'string',
      value_labels: { a: 'A', b: 'B' },
    },
    { name: 'age', label: 'Age band', type: 'numeric', value_labels: { '1': '18-34' } },
    { name: 'gender', label: 'Gender', type: 'numeric', value_labels: { '1': 'Female' } },
    { name: 'region', label: 'Region', type: 'numeric', value_labels: { '1': 'London' } },
  ],
  weight_columns: [],
  active_weight_column: null,
};

describe('TablesBuilder C11 rail open and banner rebuild', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    resolveTablePayload.mockImplementation(async (body: unknown) => body);
    fetchDatasetTableList.mockResolvedValue({ specs: [], saved_work_unmatched: [] });
    fetchDatasetBannerBooks.mockResolvedValue({ books: [] });
    fetchDatasetAudiencesCached.mockResolvedValue({ audiences: [] });
    fetchColumnValues.mockResolvedValue({ values: ['1', '2', '3', '4', '5'] });
    fetchDatasetMetadata.mockResolvedValue(META);
    loadProjectTables.mockResolvedValue([
      {
        id: 'spec-t6',
        label: 'Monthly spend',
        datasetId: 'ds-coffee',
        filename: 'coffee.sav',
        number: 6,
      },
      {
        id: 'spec-t8',
        label: 'Satisfaction reason',
        datasetId: 'ds-coffee',
        filename: 'coffee.sav',
        number: 8,
      },
    ]);
  });

  it('keeps the later rail open when an earlier fetchTableBook resolves late', async () => {
    const t6 = book('spec-t6', 'spend', ['age', 'gender', 'region'], 'Monthly spend', 6);
    const t8 = book('spec-t8', 'sat_reason', ['age'], 'Satisfaction reason', 8);
    let releaseSlowT6: (value: unknown) => void = () => undefined;

    loadProjectTables.mockResolvedValue([
      {
        id: 'spec-t8',
        label: 'Satisfaction reason',
        datasetId: 'ds-coffee',
        filename: 'coffee.sav',
        number: 8,
      },
      {
        id: 'spec-t6',
        label: 'Monthly spend',
        datasetId: 'ds-coffee',
        filename: 'coffee.sav',
        number: 6,
      },
    ]);
    fetchTableBook.mockImplementation((_qc: unknown, _ds: string, id: string) => {
      if (id === 'spec-t8') return Promise.resolve(t8);
      if (id === 'spec-t6') {
        return new Promise(resolve => {
          releaseSlowT6 = resolve;
        });
      }
      return Promise.reject(new Error(`unknown ${id}`));
    });
    flowJson.mockResolvedValue({});

    renderBuilder();
    await waitFor(() => expect(screen.getByText(/T8 ·/)).toBeTruthy());

    fireEvent.click(screen.getByText('T6').closest('button') || screen.getByText('T6'));
    fireEvent.click(screen.getByText('T8').closest('button') || screen.getByText('T8'));
    await waitFor(() => expect(screen.getByText(/T8 ·/)).toBeTruthy());

    await act(async () => {
      releaseSlowT6(t6);
    });
    await waitFor(() => expect(screen.getByText(/T8 ·/)).toBeTruthy());
    expect(screen.queryByText(/T6 ·/)).toBeNull();
  });

  it.each([
    { name: 'remove Age band then Gender', remove: ['Age band', 'Gender'] },
    { name: 'remove Gender only', remove: ['Gender'] },
    { name: 'remove Region then Age band', remove: ['Region', 'Age band'] },
  ])('banner edit keeps preview and Save keeps the open spec id ($name)', async ({ remove }) => {
    const start = ['age', 'gender', 'region'];
    const t6 = book('spec-t6', 'spend', start, 'Monthly spend', 6);
    fetchTableBook.mockResolvedValue(t6);

    const posts: { spec_id?: string; save?: boolean; banner?: { column?: string }[] }[] = [];
    flowJson.mockImplementation((path: string, init?: RequestInit) => {
      if (path.includes('/tables') && init?.method === 'POST') {
        const payload = JSON.parse(String(init.body || '{}')) as {
          spec_id?: string;
          save?: boolean;
          banner?: { column?: string }[];
        };
        posts.push(payload);
        const banners = (payload.banner || [])
          .map(item => String(item.column || ''))
          .filter(Boolean);
        if (!payload.spec_id && !payload.save) {
          return Promise.resolve({
            ...book('spec-minted', 'spend', [], 'Monthly spend', 9),
            banner_columns: [],
            rows: [],
          });
        }
        return Promise.resolve(
          book(
            payload.spec_id || 'spec-minted',
            'spend',
            banners.length ? banners : start,
            'Monthly spend',
            6
          )
        );
      }
      return Promise.resolve({});
    });

    renderBuilder();
    await waitFor(() => expect(screen.getByText(/T6 ·/)).toBeTruthy());
    expect(screen.getByRole('button', { name: /Top 2 box/i }).getAttribute('data-active')).toBe(
      'true'
    );

    for (const label of remove) {
      fireEvent.click(screen.getByRole('button', { name: `Remove ${label}` }));
    }

    await waitFor(() => {
      expect(screen.queryByText('This table has no banner columns yet.')).toBeNull();
    });
    expect(screen.getByRole('button', { name: /Top 2 box/i }).getAttribute('data-active')).toBe(
      'true'
    );

    fireEvent.click(screen.getByRole('button', { name: /^Save table$|^Save$/i }));

    await waitFor(() => expect(posts.some(row => row.save)).toBe(true));
    const saved = posts.filter(row => row.save);
    expect(saved.length).toBeGreaterThan(0);
    for (const row of saved) {
      expect(row.spec_id).toBe('spec-t6');
    }
  });

  it('blocks opening another table only when dirty, with the unsaved message', async () => {
    fetchTableBook.mockResolvedValue(book('spec-t6', 'spend', ['age'], 'Monthly spend', 6));
    flowJson.mockImplementation((path: string, init?: RequestInit) => {
      if (path.includes('/tables') && init?.method === 'POST') {
        const payload = JSON.parse(String(init.body || '{}')) as {
          banner?: { column?: string }[];
        };
        const banners = (payload.banner || [])
          .map(item => String(item.column || ''))
          .filter(Boolean);
        return Promise.resolve(
          book('spec-t6', 'spend', banners.length ? banners : ['age'], 'Monthly spend', 6)
        );
      }
      return Promise.resolve({});
    });

    renderBuilder();
    await waitFor(() => expect(screen.getByText(/T6 ·/)).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /Nest banners/i }));

    await waitFor(() => {
      fireEvent.click(screen.getByText('T8').closest('button') || screen.getByText('T8'));
      expect(
        screen.getByText('This table has unsaved changes. Save it before opening another.')
      ).toBeTruthy();
    });
    expect(screen.getByText(/T6 ·/)).toBeTruthy();
  });

  it.each([
    {
      from: 'spec-t6',
      to: 'spec-t8',
      fromNum: 'T6',
      toNum: 'T8',
      fromLabel: /T6 ·/,
      toLabel: /T8 ·/,
    },
    {
      from: 'spec-t8',
      to: 'spec-t1',
      fromNum: 'T8',
      toNum: 'T1',
      fromLabel: /T8 ·/,
      toLabel: /T1 ·/,
    },
    {
      from: 'spec-t6',
      to: 'spec-t1',
      fromNum: 'T6',
      toNum: 'T1',
      fromLabel: /T6 ·/,
      toLabel: /T1 ·/,
    },
  ])(
    'rail open $toNum replaces the previous table after a slow open',
    async ({ from, to, fromNum, toNum, fromLabel, toLabel }) => {
      const books: Record<string, ReturnType<typeof book>> = {
        'spec-t1': book('spec-t1', 'spend', ['region', 'gender', 'age'], 'Monthly spend', 1),
        'spec-t6': book('spec-t6', 'spend', ['age', 'gender', 'region'], 'Monthly spend', 6),
        'spec-t8': book('spec-t8', 'sat_reason', ['age'], 'Satisfaction reason', 8),
      };
      loadProjectTables.mockResolvedValue([
        {
          id: 'spec-t1',
          label: 'Monthly spend',
          datasetId: 'ds-coffee',
          filename: 'coffee.sav',
          number: 1,
        },
        {
          id: 'spec-t6',
          label: 'Monthly spend',
          datasetId: 'ds-coffee',
          filename: 'coffee.sav',
          number: 6,
        },
        {
          id: 'spec-t8',
          label: 'Satisfaction reason',
          datasetId: 'ds-coffee',
          filename: 'coffee.sav',
          number: 8,
        },
      ]);

      let releaseTo: (value: unknown) => void = () => undefined;
      fetchTableBook.mockImplementation((_qc: unknown, _ds: string, id: string) => {
        if (id === to) {
          return new Promise(resolve => {
            releaseTo = resolve;
          });
        }
        return Promise.resolve(books[id] || books[from]);
      });
      flowJson.mockResolvedValue({});

      renderBuilder();
      await waitFor(() => expect(screen.getByText(fromNum)).toBeTruthy());
      fireEvent.click(screen.getByText(fromNum).closest('button') || screen.getByText(fromNum));
      await waitFor(() => expect(screen.getByText(fromLabel)).toBeTruthy());

      fireEvent.click(screen.getByText(toNum).closest('button') || screen.getByText(toNum));
      await waitFor(() => expect(screen.getByTestId('tables-opening')).toBeTruthy());
      expect(screen.queryByText(fromLabel)).toBeNull();
      // Header must not keep the previous table title while the next open is in flight.
      expect(screen.queryByRole('heading', { level: 2, name: fromLabel })).toBeNull();

      await act(async () => {
        releaseTo(books[to]);
      });
      await waitFor(() => expect(screen.getByText(toLabel)).toBeTruthy());
      expect(screen.queryByTestId('tables-opening')).toBeNull();
    }
  );

  it('ignores a late auto-open of T1 after the user opened T8', async () => {
    const t1 = book('spec-t1', 'spend', ['region', 'gender', 'age'], 'Monthly spend', 1);
    const t8 = book('spec-t8', 'sat_reason', ['age'], 'Satisfaction reason', 8);
    let releaseT1: (value: unknown) => void = () => undefined;

    loadProjectTables.mockResolvedValue([
      {
        id: 'spec-t1',
        label: 'Monthly spend',
        datasetId: 'ds-coffee',
        filename: 'coffee.sav',
        number: 1,
      },
      {
        id: 'spec-t8',
        label: 'Satisfaction reason',
        datasetId: 'ds-coffee',
        filename: 'coffee.sav',
        number: 8,
      },
    ]);
    fetchTableBook.mockImplementation((_qc: unknown, _ds: string, id: string) => {
      if (id === 'spec-t1') {
        return new Promise(resolve => {
          releaseT1 = resolve;
        });
      }
      return Promise.resolve(t8);
    });
    flowJson.mockResolvedValue({});

    renderBuilder();
    await waitFor(() => expect(screen.getByText('T8')).toBeTruthy());
    fireEvent.click(screen.getByText('T8').closest('button') || screen.getByText('T8'));
    await waitFor(() => expect(screen.getByText(/T8 ·/)).toBeTruthy());

    await act(async () => {
      releaseT1(t1);
    });
    await waitFor(() => expect(screen.getByText(/T8 ·/)).toBeTruthy());
    expect(screen.queryByText(/T1 ·/)).toBeNull();
  });

  it.each([
    { click: 'T1', clickId: 'spec-t1', defaultId: 'spec-t9', clickLabel: /T1 ·/, defaultNum: 'T9' },
    { click: 'T6', clickId: 'spec-t6', defaultId: 'spec-t9', clickLabel: /T6 ·/, defaultNum: 'T9' },
    { click: 'T8', clickId: 'spec-t8', defaultId: 'spec-t9', clickLabel: /T8 ·/, defaultNum: 'T9' },
  ])(
    'clicking $click while the project list is still loading opens $click, not $defaultNum',
    async ({ click, clickId, defaultId, clickLabel, defaultNum }) => {
      const books: Record<string, ReturnType<typeof book>> = {
        'spec-t1': book('spec-t1', 'spend', ['region'], 'Monthly spend', 1),
        'spec-t6': book('spec-t6', 'spend', ['age'], 'Monthly spend', 6),
        'spec-t8': book('spec-t8', 'sat_reason', ['age'], 'Satisfaction reason', 8),
        'spec-t9': book('spec-t9', 'spend', ['gender'], 'Needs rebuild', 9),
      };
      let releaseProject: (value: unknown) => void = () => undefined;
      fetchDatasetTableList.mockResolvedValue({
        specs: [
          {
            spec_id: 'spec-t1',
            label: 'Monthly spend',
            dataset_id: 'ds-coffee',
            table_number: 1,
          },
          {
            spec_id: 'spec-t6',
            label: 'Monthly spend',
            dataset_id: 'ds-coffee',
            table_number: 6,
          },
          {
            spec_id: 'spec-t8',
            label: 'Satisfaction reason',
            dataset_id: 'ds-coffee',
            table_number: 8,
          },
        ],
        saved_work_unmatched: [],
      });
      loadProjectTables.mockImplementation(
        () =>
          new Promise(resolve => {
            releaseProject = resolve;
          })
      );
      fetchTableBook.mockImplementation((_qc: unknown, _ds: string, id: string) =>
        Promise.resolve(books[id] || books['spec-t1'])
      );
      flowJson.mockResolvedValue({});

      renderBuilder();
      // File list paints before the project merge finishes.
      await waitFor(() => expect(screen.getByText(click)).toBeTruthy());
      fireEvent.click(screen.getByText(click).closest('button') || screen.getByText(click));
      await waitFor(() => expect(screen.getByText(clickLabel)).toBeTruthy());

      await act(async () => {
        releaseProject([
          {
            id: defaultId,
            label: 'Needs rebuild',
            datasetId: 'ds-coffee',
            filename: 'coffee.sav',
            number: 9,
          },
          {
            id: clickId,
            label: books[clickId].spec.label,
            datasetId: 'ds-coffee',
            filename: 'coffee.sav',
            number: Number(click.replace('T', '')),
          },
        ]);
      });
      await waitFor(() => expect(screen.getByText(clickLabel)).toBeTruthy());
      expect(screen.queryByText(new RegExp(`${defaultNum} ·`))).toBeNull();
      expect(fetchTableBook.mock.calls.some(([, , id]) => id === clickId)).toBe(true);
    }
  );

  it('with a chart open, clicking another saved table shows that table and leaves Save off', async () => {
    const t8 = book('spec-t8', 'sat_reason', ['age'], 'Satisfaction reason', 8);
    const t6 = book('spec-t6', 'spend', ['region'], 'Monthly spend', 6);
    loadProjectTables.mockResolvedValue([
      {
        id: 'spec-t8',
        label: 'Satisfaction reason',
        datasetId: 'ds-coffee',
        filename: 'coffee.sav',
        number: 8,
      },
      {
        id: 'spec-t6',
        label: 'Monthly spend',
        datasetId: 'ds-coffee',
        filename: 'coffee.sav',
        number: 6,
      },
    ]);
    fetchTableBook.mockImplementation((_qc: unknown, _ds: string, id: string) =>
      Promise.resolve(id === 'spec-t6' ? t6 : t8)
    );
    flowJson.mockResolvedValue({});

    renderBuilder();
    await waitFor(() => expect(screen.getByText(/T8 ·/)).toBeTruthy());
    const chartButtons = screen.getAllByRole('button', { name: 'Chart' });
    fireEvent.click(chartButtons[chartButtons.length - 1]);
    await waitFor(() =>
      expect(screen.getAllByRole('button', { name: 'Table' }).length).toBeGreaterThan(0)
    );

    fireEvent.click(screen.getByText('T6').closest('button') || screen.getByText('T6'));
    await waitFor(() => expect(screen.getByText(/T6 · Monthly spend/)).toBeTruthy());
    expect(screen.queryByText(/T8 · Satisfaction reason/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Save table' })).toBeNull();
  });

  it('clicking A then B then A shows A again (no stale previous table)', async () => {
    const t1 = book('spec-t1', 'spend', ['region'], 'Monthly spend', 1);
    const t6 = book('spec-t6', 'spend', ['age'], 'Monthly spend', 6);
    loadProjectTables.mockResolvedValue([
      {
        id: 'spec-t1',
        label: 'Monthly spend',
        datasetId: 'ds-coffee',
        filename: 'coffee.sav',
        number: 1,
      },
      {
        id: 'spec-t6',
        label: 'Monthly spend',
        datasetId: 'ds-coffee',
        filename: 'coffee.sav',
        number: 6,
      },
    ]);
    fetchTableBook.mockImplementation((_qc: unknown, _ds: string, id: string) =>
      Promise.resolve(id === 'spec-t6' ? t6 : t1)
    );
    flowJson.mockResolvedValue({});

    renderBuilder();
    await waitFor(() => expect(screen.getByText('T1')).toBeTruthy());
    fireEvent.click(screen.getByText('T1').closest('button') || screen.getByText('T1'));
    await waitFor(() => expect(screen.getByText(/T1 ·/)).toBeTruthy());
    fireEvent.click(screen.getByText('T6').closest('button') || screen.getByText('T6'));
    await waitFor(() => expect(screen.getByText(/T6 ·/)).toBeTruthy());
    expect(screen.queryByText(/T1 ·/)).toBeNull();
    fireEvent.click(screen.getByText('T1').closest('button') || screen.getByText('T1'));
    await waitFor(() => expect(screen.getByText(/T1 ·/)).toBeTruthy());
    expect(screen.queryByText(/T6 ·/)).toBeNull();
  });

  it.each([
    { click: 'T8', clickId: 'spec-t8', clickLabel: /T8 ·/, defaultId: 'spec-t9' },
    { click: 'T6', clickId: 'spec-t6', clickLabel: /T6 ·/, defaultId: 'spec-t9' },
    { click: 'T1', clickId: 'spec-t1', clickLabel: /T1 ·/, defaultId: 'spec-t9' },
  ])(
    'clicking $click while default T9 is opening keeps $click heading when open fails',
    async ({ click, clickId, clickLabel, defaultId }) => {
      const books: Record<string, ReturnType<typeof book>> = {
        'spec-t1': book('spec-t1', 'spend', ['region'], 'Monthly spend', 1),
        'spec-t6': book('spec-t6', 'spend', ['age'], 'Monthly spend', 6),
        'spec-t8': book('spec-t8', 'sat_reason', ['age'], 'Satisfaction reason', 8),
        'spec-t9': book('spec-t9', 'spend', ['gender'], 'Needs rebuild', 9),
      };
      let releaseDefault: (value: unknown) => void = () => undefined;
      loadProjectTables.mockResolvedValue([
        {
          id: defaultId,
          label: 'Needs rebuild',
          datasetId: 'ds-coffee',
          filename: 'coffee.sav',
          number: 9,
        },
        {
          id: 'spec-t1',
          label: 'Monthly spend',
          datasetId: 'ds-coffee',
          filename: 'coffee.sav',
          number: 1,
        },
        {
          id: 'spec-t6',
          label: 'Monthly spend',
          datasetId: 'ds-coffee',
          filename: 'coffee.sav',
          number: 6,
        },
        {
          id: 'spec-t8',
          label: 'Satisfaction reason',
          datasetId: 'ds-coffee',
          filename: 'coffee.sav',
          number: 8,
        },
      ]);
      fetchTableBook.mockImplementation((_qc: unknown, _ds: string, id: string) => {
        if (id === defaultId) {
          return new Promise(resolve => {
            releaseDefault = resolve;
          });
        }
        if (id === clickId) {
          const err = Object.assign(new Error('Could not open that saved table.'), { status: 202 });
          return Promise.reject(err);
        }
        return Promise.resolve(books[id]);
      });
      flowJson.mockImplementation((path: string) => {
        if (String(path).includes('/rebuild')) {
          return Promise.resolve({ ok: true, dataset_id: 'ds-coffee' });
        }
        return Promise.resolve({});
      });

      renderBuilder();
      await waitFor(() => expect(screen.getByText(click)).toBeTruthy());
      // Default auto-open must not claim T9 in the heading before its book lands.
      expect(screen.queryByText(/T9 ·/)).toBeNull();
      fireEvent.click(screen.getByText(click).closest('button') || screen.getByText(click));
      await waitFor(() => expect(screen.getByText(clickLabel)).toBeTruthy());
      expect(screen.queryByText(/T9 ·/)).toBeNull();
      expect(screen.queryByText(/^Save a table$/)).toBeNull();

      await act(async () => {
        releaseDefault(books[defaultId]);
      });
      await waitFor(() => expect(screen.getByText(clickLabel)).toBeTruthy());
      expect(screen.queryByText(/T9 ·/)).toBeNull();
      expect(screen.queryByText(/^Save a table$/)).toBeNull();
    }
  );

  it.each([
    {
      id: 'spec-t8',
      num: 'T8',
      label: /T8 ·/,
      body: book('spec-t8', 'sat_reason', ['age'], 'Satisfaction reason', 8),
    },
    {
      id: 'spec-t1',
      num: 'T1',
      label: /T1 ·/,
      body: book('spec-t1', 'spend', ['region'], 'Monthly spend', 1),
    },
    {
      id: 'spec-t6',
      num: 'T6',
      label: /T6 ·/,
      body: book('spec-t6', 'spend', ['age'], 'Monthly spend', 6),
    },
  ])('failed open of $num recovers via rebuild', async ({ id, num, label, body }) => {
    // Default auto-open targets a different table so the first fail is the user click.
    loadProjectTables.mockResolvedValue([
      {
        id: 'spec-t9',
        label: 'Needs rebuild',
        datasetId: 'ds-coffee',
        filename: 'coffee.sav',
        number: 9,
      },
      {
        id: 'spec-t1',
        label: 'Monthly spend',
        datasetId: 'ds-coffee',
        filename: 'coffee.sav',
        number: 1,
      },
      {
        id: 'spec-t6',
        label: 'Monthly spend',
        datasetId: 'ds-coffee',
        filename: 'coffee.sav',
        number: 6,
      },
      {
        id: 'spec-t8',
        label: 'Satisfaction reason',
        datasetId: 'ds-coffee',
        filename: 'coffee.sav',
        number: 8,
      },
    ]);
    let opens = 0;
    fetchTableBook.mockImplementation((_qc: unknown, _ds: string, specId: string) => {
      if (specId !== id) {
        return Promise.resolve(
          book(specId, 'spend', ['region'], 'Other table', Number(specId.replace(/\D/g, '') || 9))
        );
      }
      opens += 1;
      if (opens === 1) {
        const err = Object.assign(new Error('Could not open that saved table.'), { status: 202 });
        return Promise.reject(err);
      }
      return Promise.resolve(body);
    });
    flowJson.mockImplementation((path: string) => {
      if (String(path).includes('/rebuild')) {
        return Promise.resolve({ ok: true, dataset_id: 'ds-coffee' });
      }
      return Promise.resolve({});
    });

    renderBuilder();
    await waitFor(() => expect(screen.getByText(num)).toBeTruthy());
    fireEvent.click(screen.getByText(num).closest('button') || screen.getByText(num));
    await waitFor(() => expect(screen.getByText(label)).toBeTruthy());
    await waitFor(() =>
      expect(flowJson.mock.calls.some(([p]) => String(p).includes('/rebuild'))).toBe(true)
    );
    await waitFor(() => expect(opens).toBeGreaterThanOrEqual(2));
    await waitFor(() => expect(screen.getByText(label)).toBeTruthy());
    expect(screen.queryByText(/^Save a table$/)).toBeNull();
  });

  it.each([
    {
      name: 'Asked on nested Region×Gender×Age',
      want: 'asked' as const,
      option: 'Asked',
      unweighted: 500,
      banners: ['region', 'gender', 'age'],
    },
    {
      name: 'All respondents on a single banner',
      want: 'all' as const,
      option: 'All respondents',
      unweighted: 800,
      banners: ['gender'],
    },
    {
      name: 'back to Answered after Asked',
      want: 'answered' as const,
      option: 'Answered',
      unweighted: 473,
      banners: ['region', 'gender'],
      startBase: 'asked' as const,
    },
  ])(
    'Base menu → $name re-runs the open table and updates the caption (TEN-290 / TEN-163 C7)',
    async ({ want, option, unweighted, banners, startBase }) => {
      const start = startBase ?? 'answered';
      const t9 = book('spec-t9', 'satisfaction', banners, 'How satisfied are you overall?', 9, {
        base_population: start,
        unweighted_n: start === 'answered' ? 500 : unweighted,
      });
      loadProjectTables.mockResolvedValue([
        {
          id: 'spec-t9',
          label: 'How satisfied are you overall?',
          datasetId: 'ds-coffee',
          filename: 'coffee.sav',
          number: 9,
        },
      ]);
      fetchDatasetMetadata.mockResolvedValue({
        ...META,
        columns: [
          ...META.columns,
          {
            name: 'satisfaction',
            label: 'How satisfied are you overall?',
            type: 'numeric',
            value_labels: { '1': 'Low', '5': 'High' },
          },
        ],
      });
      fetchTableBook.mockResolvedValue(t9);

      const posts: { base_population?: string; save?: boolean; spec_id?: string }[] = [];
      flowJson.mockImplementation((path: string, init?: RequestInit) => {
        if (path.includes('/tables') && init?.method === 'POST') {
          const payload = JSON.parse(String(init.body || '{}')) as {
            base_population?: string;
            save?: boolean;
            spec_id?: string;
            banner?: { column?: string }[];
          };
          posts.push(payload);
          const nextBanners = (payload.banner || [])
            .map(item => String(item.column || ''))
            .filter(Boolean);
          return Promise.resolve(
            book(
              payload.spec_id || 'spec-t9',
              'satisfaction',
              nextBanners.length ? nextBanners : banners,
              'How satisfied are you overall?',
              9,
              {
                base_population:
                  (payload.base_population as 'answered' | 'asked' | 'all') || 'answered',
                unweighted_n: unweighted,
              }
            )
          );
        }
        return Promise.resolve({});
      });

      renderBuilder();
      await waitFor(() => expect(screen.getByText(/T9 ·/)).toBeTruthy());
      await waitFor(() =>
        expect(screen.getByText(/How satisfied are you overall\? · Base:/i)).toBeTruthy()
      );

      fireEvent.click(screen.getByRole('button', { name: 'Base' }));
      const choice = await waitFor(() =>
        screen
          .getAllByRole('option')
          .find(node => node.querySelector('.tables-base-option-label')?.textContent === option)
      );
      expect(choice).toBeTruthy();
      fireEvent.click(choice!);

      await waitFor(() => {
        const preview = posts.find(row => !row.save && row.base_population === want);
        expect(preview).toBeTruthy();
        expect(preview?.spec_id).toBe('spec-t9');
      });
      const captionRe =
        want === 'all'
          ? /How satisfied are you overall\? · Base:\s*all respondents/i
          : new RegExp(`How satisfied are you overall\\? · Base:\\s*${want}`, 'i');
      await waitFor(() => {
        expect(screen.getByText(captionRe)).toBeTruthy();
      });
      // Footnote under the grid must follow the same population (not hardcode answered).
      const footWho = want === 'all' ? 'all respondents' : want;
      await waitFor(() => {
        expect(
          screen.getByText(new RegExp(`Base:\\s*${footWho}\\s+${unweighted}`, 'i'))
        ).toBeTruthy();
      });
      if (want !== 'answered') {
        expect(screen.queryByText(/Base:\s*answered\s+\d+\s+of/i)).toBeNull();
      }
      expect(screen.getByRole('button', { name: 'Base' }).textContent).toMatch(
        want === 'all'
          ? /Base · All respondents/
          : want === 'asked'
            ? /Base · Asked/
            : /Base · Answered/
      );
    }
  );

  it('Base menu → Asked lands after a thin 202 poll and does not leave the open error (TEN-163 C7)', async () => {
    const banners = ['region', 'gender', 'age'];
    const t9 = book('spec-t9', 'satisfaction', banners, 'How satisfied are you overall?', 9, {
      base_population: 'answered',
      unweighted_n: 500,
    });
    const asked = book('spec-t9', 'satisfaction', banners, 'How satisfied are you overall?', 9, {
      base_population: 'asked',
      unweighted_n: 500,
    });
    loadProjectTables.mockResolvedValue([
      {
        id: 'spec-t9',
        label: 'How satisfied are you overall?',
        datasetId: 'ds-coffee',
        filename: 'coffee.sav',
        number: 9,
      },
    ]);
    fetchDatasetMetadata.mockResolvedValue({
      ...META,
      columns: [
        ...META.columns,
        {
          name: 'satisfaction',
          label: 'How satisfied are you overall?',
          type: 'numeric',
          value_labels: { '1': 'Low', '5': 'High' },
        },
      ],
    });
    fetchTableBook.mockResolvedValue(t9);

    flowJson.mockImplementation((path: string, init?: RequestInit) => {
      if (path.includes('/tables') && init?.method === 'POST') {
        return Promise.resolve({ status: 'pending', run_id: 'run-asked' });
      }
      return Promise.resolve({});
    });

    let askedPolls = 0;
    resolveTablePayload.mockImplementation(async (body: unknown) => {
      const payload = body as { run_id?: string };
      if (payload?.run_id === 'run-asked') {
        askedPolls += 1;
        if (askedPolls === 1) {
          const err = Object.assign(
            new Error('Tensr could not open that saved table. Try again in a moment.'),
            { status: 202 }
          );
          throw err;
        }
        return asked;
      }
      return body;
    });

    renderBuilder();
    await waitFor(() => expect(screen.getByText(/T9 ·/)).toBeTruthy());
    await waitFor(() =>
      expect(screen.getByText(/How satisfied are you overall\? · Base:\s*answered/i)).toBeTruthy()
    );

    fireEvent.click(screen.getByRole('button', { name: 'Base' }));
    const choice = await waitFor(() =>
      screen
        .getAllByRole('option')
        .find(node => node.querySelector('.tables-base-option-label')?.textContent === 'Asked')
    );
    expect(choice).toBeTruthy();
    fireEvent.click(choice!);

    await waitFor(() => {
      expect(screen.getByText(/How satisfied are you overall\? · Base:\s*asked/i)).toBeTruthy();
    });
    expect(screen.queryByText(/could not open that saved table/i)).toBeNull();
    expect(screen.queryByText(/Base:\s*answered\s+\d+\s+of/i)).toBeNull();
    expect(screen.getByRole('button', { name: 'Base' }).textContent).toMatch(/Base · Asked/);
  });

  it.each([
    { from: 'T1', fromId: 'spec-t1', to: 'T6', toId: 'spec-t6', fromStub: 'Monthly spend' },
    { from: 'T6', fromId: 'spec-t6', to: 'T8', toId: 'spec-t8', fromStub: 'Monthly spend' },
    { from: 'T8', fromId: 'spec-t8', to: 'T1', toId: 'spec-t1', fromStub: 'Satisfaction reason' },
  ])(
    'TEN-287: opening $to shows Loader and keeps $from stub chip until the book lands',
    async ({ from, fromId, to, toId, fromStub }) => {
      const books: Record<string, ReturnType<typeof book>> = {
        'spec-t1': book('spec-t1', 'spend', ['region'], 'Monthly spend', 1),
        'spec-t6': book('spec-t6', 'spend', ['age'], 'Monthly spend', 6),
        'spec-t8': book('spec-t8', 'sat_reason', ['age'], 'Satisfaction reason', 8),
      };
      loadProjectTables.mockResolvedValue([
        {
          id: 'spec-t1',
          label: 'Monthly spend',
          datasetId: 'ds-coffee',
          filename: 'coffee.sav',
          number: 1,
        },
        {
          id: 'spec-t6',
          label: 'Monthly spend',
          datasetId: 'ds-coffee',
          filename: 'coffee.sav',
          number: 6,
        },
        {
          id: 'spec-t8',
          label: 'Satisfaction reason',
          datasetId: 'ds-coffee',
          filename: 'coffee.sav',
          number: 8,
        },
      ]);
      let releaseTo: (value: unknown) => void = () => undefined;
      fetchTableBook.mockImplementation((_qc: unknown, _ds: string, id: string) => {
        if (id === toId) {
          return new Promise(resolve => {
            releaseTo = resolve;
          });
        }
        return Promise.resolve(books[id] || books[fromId]);
      });
      flowJson.mockResolvedValue({});

      renderBuilder();
      await waitFor(() => expect(screen.getByText(from)).toBeTruthy());
      fireEvent.click(screen.getByText(from).closest('button') || screen.getByText(from));
      await waitFor(() => expect(screen.getByText(new RegExp(`${from} ·`))).toBeTruthy());
      expect(screen.getByLabelText(`Remove ${fromStub}`)).toBeTruthy();

      fireEvent.click(screen.getByText(to).closest('button') || screen.getByText(to));
      await waitFor(() => expect(screen.getByTestId('tables-opening')).toBeTruthy());
      expect(screen.getByText('Opening table')).toBeTruthy();
      // Stub chip must not flash empty / swap while the next book is still loading.
      expect(screen.getByLabelText(`Remove ${fromStub}`)).toBeTruthy();
      expect(screen.getByLabelText('Table stub')).toBeDisabled();

      await act(async () => {
        releaseTo(books[toId]);
      });
      await waitFor(() => expect(screen.queryByTestId('tables-opening')).toBeNull());
      expect(screen.getByText(new RegExp(`${to} ·`))).toBeTruthy();
    }
  );

  it('fresh load rebuilds the first table instead of leaving Save a table', async () => {
    const t6 = book('spec-t6', 'spend', ['age', 'gender', 'region'], 'Monthly spend', 6);
    fetchTableBook.mockRejectedValue(
      Object.assign(new Error('Tensr is still building that table.'), { status: 202 })
    );
    flowJson.mockImplementation((path: string) => {
      if (String(path).includes('/rebuild')) {
        return Promise.resolve({ ...t6, ok: true, dataset_id: 'ds-coffee' });
      }
      return Promise.resolve({});
    });

    renderBuilder();
    await waitFor(() => expect(screen.getByText(/T6 ·/)).toBeTruthy());
    expect(screen.queryByText(/^Save a table$/)).toBeNull();
    expect(screen.queryByText('This table has no banner columns yet.')).toBeNull();
  });

  it('opens the first saved table from the file list before the project merge finishes', async () => {
    const t6 = book('spec-t6', 'spend', ['age', 'gender', 'region'], 'Monthly spend', 6);
    let releaseProject: (value: unknown) => void = () => undefined;
    fetchDatasetTableList.mockResolvedValue({
      specs: [
        {
          spec_id: 'spec-t6',
          label: 'Monthly spend',
          dataset_id: 'ds-coffee',
          table_number: 6,
        },
      ],
      saved_work_unmatched: [],
    });
    loadProjectTables.mockImplementation(
      () =>
        new Promise(resolve => {
          releaseProject = resolve;
        })
    );
    fetchTableBook.mockResolvedValue(t6);
    flowJson.mockResolvedValue({});

    renderBuilder();
    await waitFor(() => expect(screen.getByText(/T6 ·/)).toBeTruthy());
    expect(fetchTableBook.mock.calls.some(([, , id]) => id === 'spec-t6')).toBe(true);
    expect(screen.queryByText(/^Save a table$/)).toBeNull();

    await act(async () => {
      releaseProject([
        {
          id: 'spec-t6',
          label: 'Monthly spend',
          datasetId: 'ds-coffee',
          filename: 'coffee.sav',
          number: 6,
        },
      ]);
    });
    await waitFor(() => expect(screen.getByText(/T6 ·/)).toBeTruthy());
    expect(fetchTableBook.mock.calls.filter(([, , id]) => id === 'spec-t6')).toHaveLength(1);
  });

  it('shows the worker progress line while the first table is still building', async () => {
    const t6 = book('spec-t6', 'spend', ['age'], 'Monthly spend', 6);
    let releaseBook: (value: unknown) => void = () => undefined;
    fetchDatasetTableList.mockResolvedValue({
      specs: [
        {
          spec_id: 'spec-t6',
          label: 'Monthly spend',
          dataset_id: 'ds-coffee',
          table_number: 6,
        },
      ],
      saved_work_unmatched: [],
    });
    loadProjectTables.mockResolvedValue([
      {
        id: 'spec-t6',
        label: 'Monthly spend',
        datasetId: 'ds-coffee',
        filename: 'coffee.sav',
        number: 6,
      },
    ]);
    fetchTableBook.mockImplementation(
      (
        _qc: unknown,
        _ds: string,
        _id: string,
        options?: { onPending?: (run: { result?: unknown }) => void }
      ) => {
        options?.onPending?.({
          result: { tables_done: 3, tables_total: 8, progress_message: '3 of 8 tables' },
        });
        return new Promise(resolve => {
          releaseBook = resolve;
        });
      }
    );
    flowJson.mockResolvedValue({});

    renderBuilder();
    await waitFor(() => expect(screen.getByText('3 of 8 tables')).toBeTruthy());
    expect(screen.getByTestId('tables-opening')).toBeTruthy();

    await act(async () => {
      releaseBook(t6);
    });
    await waitFor(() => expect(screen.getByText(/T6 ·/)).toBeTruthy());
    expect(screen.queryByTestId('tables-opening')).toBeNull();
  });

  it('hides the old numbers and says Loading table while significance rebuilds', async () => {
    const t6 = book('spec-t6', 'spend', ['age', 'gender'], 'Monthly spend', 6);
    fetchDatasetTableList.mockResolvedValue({
      specs: [
        {
          spec_id: 'spec-t6',
          label: 'Monthly spend',
          dataset_id: 'ds-coffee',
          table_number: 6,
        },
      ],
      saved_work_unmatched: [],
    });
    loadProjectTables.mockResolvedValue([
      {
        id: 'spec-t6',
        label: 'Monthly spend',
        datasetId: 'ds-coffee',
        filename: 'coffee.sav',
        number: 6,
      },
    ]);
    fetchTableBook.mockResolvedValue(t6);
    let releaseRebuild: (value: unknown) => void = () => undefined;
    flowJson.mockImplementation((path: string, init?: RequestInit) => {
      if (path.includes('/tables') && init?.method === 'POST') {
        return new Promise(resolve => {
          releaseRebuild = resolve;
        });
      }
      return Promise.resolve({});
    });

    renderBuilder();
    await waitFor(() => expect(screen.getByText(/T6 ·/)).toBeTruthy());
    expect(screen.getAllByText('20%').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: /Significance/ }));
    fireEvent.click(screen.getByText('Compare rows inside each column'));
    await waitFor(() => expect(screen.getByTestId('tables-opening')).toBeTruthy());
    expect(screen.getByText('Loading table')).toBeTruthy();
    expect(screen.queryByText('20%')).toBeNull();

    await act(async () => {
      releaseRebuild(t6);
    });
    await waitFor(() => expect(screen.queryByTestId('tables-opening')).toBeNull());
    expect(screen.getAllByText('20%').length).toBeGreaterThan(0);
  });

  it('reopening a combined table shows its own grid after another table was open (TEN-164 C2)', async () => {
    // QA 21 Dec: Tables opened T15, then T9 Combined table. The page kept T15's
    // income stub and banner and labelled them T9. Clearing the book to open T9
    // must not preview the previous stub onto the combined table's id.
    const income = {
      ...book('spec-t15', 'income', ['gender'], 'Personal annual income before tax', 15),
      rows: [
        {
          id: 'band',
          label: 'Under £30,000',
          kind: 'value',
          cells: [{ banner_id: 'gender', percent: 40 }],
        },
      ],
    };
    const combined = {
      entered: true,
      title: 'Combined table',
      value_kind: 'percent',
      spec: {
        id: 'spec-t9',
        title: 'Combined table',
        entered: true,
        entered_grid: {
          title: 'Combined table',
          value_kind: 'percent',
          row_labels: ['Female'],
          column_labels: ['Total'],
          values: [[32]],
        },
        stubs: [{ column: 'entered', label: 'Combined table' }],
        banners: [],
        statistics: ['column_proportion'],
      },
      stubs: [{ column: 'entered', label: 'Combined table' }],
      banner_columns: [{ id: 'col:0', label: 'Total' }],
      rows: [
        {
          id: 'entered:Female',
          label: 'Combined female share',
          kind: 'value',
          cells: [{ banner_id: 'col:0', percent: 32 }],
        },
      ],
      table_number: 9,
    };
    loadProjectTables.mockResolvedValue([
      {
        id: 'spec-t15',
        label: 'Personal annual income before tax',
        datasetId: 'ds-coffee',
        filename: 'ft.sav',
        number: 15,
      },
      {
        id: 'spec-t9',
        label: 'Combined table (counts)',
        datasetId: 'ds-coffee',
        filename: 'ft.sav',
        number: 9,
      },
    ]);
    let releaseCombined: (value: unknown) => void = () => undefined;
    fetchTableBook.mockImplementation((_qc: unknown, _ds: string, id: string) => {
      if (id === 'spec-t15') return Promise.resolve(income);
      if (id === 'spec-t9') {
        return new Promise(resolve => {
          releaseCombined = resolve;
        });
      }
      return Promise.reject(new Error(`unknown ${id}`));
    });
    let releasePreview: (value: unknown) => void = () => undefined;
    const previewPosts: { spec_id?: string; stubs?: { column?: string }[] }[] = [];
    flowJson.mockImplementation((path: string, init?: RequestInit) => {
      if (path.includes('/tables') && init?.method === 'POST') {
        const payload = JSON.parse(String(init.body || '{}')) as {
          spec_id?: string;
          stubs?: { column?: string }[];
        };
        previewPosts.push(payload);
        return new Promise(resolve => {
          releasePreview = resolve;
        });
      }
      return Promise.resolve({});
    });

    renderBuilder();
    await waitFor(() => expect(screen.getByText(/T15 ·/)).toBeTruthy());
    expect(screen.getByText('Under £30,000')).toBeTruthy();

    fireEvent.click(screen.getByText('T9').closest('button') || screen.getByText('T9'));
    await act(async () => {
      releaseCombined(combined);
    });
    await waitFor(() => expect(screen.getByText('Combined female share')).toBeTruthy());

    await act(async () => {
      releasePreview(income);
    });
    await waitFor(() => expect(screen.getByText('Combined female share')).toBeTruthy());
    expect(screen.queryByText('Under £30,000')).toBeNull();
    expect(screen.queryByText(/Personal annual income before tax by/)).toBeNull();
    expect(previewPosts.filter(post => post.spec_id === 'spec-t9')).toEqual([]);
  });
});
