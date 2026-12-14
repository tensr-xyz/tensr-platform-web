import type { ReactElement } from 'react';
import { createEvent, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { flowJson } from '@/lib/flow-api';
import { fetchAnalysisRun } from '@/lib/analysis-runs';
import { runDocument } from '@/components/flow/run-document';
import { ReportEditor } from './report-editor';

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
jest.mock('@/lib/analysis-runs', () => ({ fetchAnalysisRun: jest.fn() }));

let runTables: Array<{ title: string; columns: string[]; rows: string[][] }> = [];
jest.mock('@/components/flow/run-document', () => ({
  ...jest.requireActual('@/components/flow/run-document'),
  runDocument: jest.fn(),
}));

const mockedFetchRun = fetchAnalysisRun as jest.MockedFunction<typeof fetchAnalysisRun>;
const mockedRunDocument = runDocument as jest.MockedFunction<typeof runDocument>;
const mockedFlowJson = flowJson as jest.MockedFunction<typeof flowJson>;

function documentWithRunTable() {
  return {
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
              id: 'table-run',
              kind: 'table',
              run_id: 'run-1',
              frame: { x: 0.08, y: 0.2, w: 0.84, h: 0.5 },
              table_style: { preset: 'default' },
              table_rules: [],
              table_edits: {},
              z_index: 1,
            },
          ],
        },
      ],
      default_labels: { net: 'NET', total: 'Total' },
    },
  };
}

function renderEditor(ui: ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

const rowLabels = () =>
  Array.from(document.querySelectorAll('tr[data-row-id] td:first-child')).map(
    cell => cell.textContent
  );

describe.each([
  {
    name: 'shares by region',
    tables: [
      {
        title: 'Satisfaction by region',
        columns: ['', 'North', 'South'],
        rows: [
          ['Satisfied', '55.0%', '20.5%'],
          ['Neutral', '25.0%', '30.0%'],
          ['Dissatisfied', '20.0%', '49.5%'],
        ],
      },
    ],
    first: 'Satisfied',
    second: 'Neutral',
  },
  {
    name: 'means by wave',
    tables: [
      {
        title: 'Rating by wave',
        columns: ['', 'Wave 1', 'Wave 2'],
        rows: [
          ['Taste', '6.1', '7.4'],
          ['Price', '8.2', '5.0'],
          ['Packaging', '7.7', '7.9'],
          ['Delivery', '4.0', '6.5'],
        ],
      },
    ],
    first: 'Taste',
    second: 'Price',
  },
  {
    name: 'one value column',
    tables: [
      {
        title: 'Brand use',
        columns: ['', 'Share'],
        rows: [
          ['Brand A', '40%'],
          ['Brand B', '35%'],
        ],
      },
    ],
    first: 'Brand A',
    second: 'Brand B',
  },
])('a table added from an analysis result ($name)', ({ tables, first, second }) => {
  beforeEach(() => {
    runTables = tables;
    mockedFetchRun.mockResolvedValue({ op: 'crosstab', result: {}, report: {} } as never);
    mockedRunDocument.mockImplementation(
      () => ({ title: 'Result', summary: '', tables: runTables }) as never
    );
    mockedFlowJson.mockImplementation((async (path: string, init?: { method?: string }) => {
      if (String(path).includes('/report/document') && (!init?.method || init.method === 'GET')) {
        return documentWithRunTable();
      }
      if (init?.method === 'PUT') return { ok: true };
      if (/\/datasets\/[^/]+\/tables$/.test(String(path))) return { ok: true, specs: [] };
      return { ok: true };
    }) as unknown as typeof flowJson);
  });

  it('opens row actions on right-click and renames, moves and hides rows', async () => {
    renderEditor(<ReportEditor datasetId="ds-1" pins={[]} />);
    const firstCell = await screen.findByText(first);

    fireEvent.contextMenu(firstCell);
    const menu = await screen.findByRole('menu', { name: 'Row actions' });
    fireEvent.click(within(menu).getByRole('menuitem', { name: 'Rename' }));
    fireEvent.change(within(menu).getByLabelText('New row label'), {
      target: { value: 'Renamed row' },
    });
    fireEvent.click(within(menu).getByRole('button', { name: 'Save label' }));
    expect(await screen.findByText('Renamed row')).toBeTruthy();

    fireEvent.contextMenu(screen.getByText(second));
    fireEvent.click(
      within(await screen.findByRole('menu', { name: 'Row actions' })).getByRole('menuitem', {
        name: 'Move up',
      })
    );
    await waitFor(() => expect(rowLabels()[0]).toBe(second));

    fireEvent.contextMenu(screen.getByText(second));
    fireEvent.click(
      within(await screen.findByRole('menu', { name: 'Row actions' })).getByRole('menuitem', {
        name: 'Hide row',
      })
    );
    await waitFor(() => expect(rowLabels()).not.toContain(second));
  });

  it('opens column actions on a column heading and sorts rows by it', async () => {
    renderEditor(<ReportEditor datasetId="ds-1" pins={[]} />);
    const heading = await screen.findByText(tables[0]!.columns[1]!);
    fireEvent.contextMenu(heading);
    fireEvent.click(
      within(await screen.findByRole('menu', { name: 'Column actions' })).getByRole('menuitem', {
        name: 'Sort by this column, low to high',
      })
    );
    const inspector = screen.getByLabelText('Object inspector');
    expect(
      await within(inspector).findByRole('button', {
        name: `Sort rows by ${tables[0]!.columns[1]} (low to high)`,
      })
    ).toBeTruthy();
  });

  it('colours a row and compares other cells with a column from the right-click menus', async () => {
    renderEditor(<ReportEditor datasetId="ds-1" pins={[]} />);
    fireEvent.contextMenu(await screen.findByText(first));
    fireEvent.click(
      within(await screen.findByRole('menu', { name: 'Row actions' })).getByRole('menuitem', {
        name: 'Colour row',
      })
    );
    const inspector = screen.getByLabelText('Object inspector');
    expect(
      await within(inspector).findByRole('button', { name: 'Colour 1 chosen row' })
    ).toBeTruthy();

    const column = tables[0]!.columns[1]!;
    fireEvent.contextMenu(screen.getByText(column));
    fireEvent.click(
      within(await screen.findByRole('menu', { name: 'Column actions' })).getByRole('menuitem', {
        name: 'Colour cells above this column',
      })
    );
    expect(
      await within(inspector).findByRole('button', { name: /^Colour cells above / })
    ).toBeTruthy();
  });

  it('names the source as this analysis result instead of leaving the picker blank', async () => {
    renderEditor(<ReportEditor datasetId="ds-1" pins={[]} />);
    fireEvent.click(await screen.findByText(first));
    const inspector = screen.getByLabelText('Object inspector');
    expect(await within(inspector).findByText('This analysis result')).toBeTruthy();
  });
});

describe.each([
  {
    name: 'four shares',
    rows: [
      ['Red', '40%', '10%'],
      ['Green', '30%', '20%'],
      ['Blue', '20%', '30%'],
      ['Other', '10%', '40%'],
    ],
    drag: 'Other',
    over: 'Red',
    moved: ['Other', 'Red', 'Green', 'Blue'],
    mergeOver: 'Green',
  },
  {
    name: 'three means',
    rows: [
      ['Taste', '6.1', '7.4'],
      ['Price', '8.2', '5.0'],
      ['Packaging', '7.7', '7.9'],
    ],
    drag: 'Taste',
    over: 'Packaging',
    moved: ['Price', 'Taste', 'Packaging'],
    mergeOver: 'Price',
  },
  {
    name: 'two rows',
    rows: [
      ['Brand A', '40%', '10%'],
      ['Brand B', '35%', '20%'],
    ],
    drag: 'Brand B',
    over: 'Brand A',
    moved: ['Brand B', 'Brand A'],
    mergeOver: 'Brand A',
  },
])('dragging rows on the page ($name)', ({ rows, drag, over, moved, mergeOver }) => {
  beforeEach(() => {
    mockedFetchRun.mockResolvedValue({ op: 'crosstab', result: {}, report: {} } as never);
    mockedRunDocument.mockImplementation(
      () =>
        ({
          title: 'Result',
          summary: '',
          tables: [{ title: 'T', columns: ['', 'North', 'South'], rows }],
        }) as never
    );
    mockedFlowJson.mockImplementation((async (path: string, init?: { method?: string }) => {
      if (String(path).includes('/report/document') && (!init?.method || init.method === 'GET')) {
        return documentWithRunTable();
      }
      if (init?.method === 'PUT') return { ok: true };
      if (/\/datasets\/[^/]+\/tables$/.test(String(path))) return { ok: true, specs: [] };
      return { ok: true };
    }) as unknown as typeof flowJson);
    jest.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({
      top: 0,
      height: 100,
      bottom: 100,
      left: 0,
      right: 0,
      width: 0,
    } as DOMRect);
  });
  afterEach(() => jest.restoreAllMocks());

  const rowFor = (label: string) => screen.getByText(label).closest('tr') as HTMLTableRowElement;
  // jsdom has no DragEvent, so the pointer position is set on the event itself.
  const dragAt = (
    kind: 'dragOver' | 'drop',
    row: HTMLElement,
    transfer: object,
    clientY: number
  ) => {
    const event = createEvent[kind](row, { dataTransfer: transfer });
    Object.defineProperty(event, 'clientY', { value: clientY });
    fireEvent(row, event);
  };
  const dataTransfer = () => ({ setData: jest.fn(), effectAllowed: '', dropEffect: '' });

  it('moves a row above another by dropping on its top edge', async () => {
    renderEditor(<ReportEditor datasetId="ds-1" pins={[]} />);
    await screen.findByText(drag);
    const transfer = dataTransfer();
    fireEvent.dragStart(rowFor(drag), { dataTransfer: transfer });
    dragAt('dragOver', rowFor(over), transfer, 5);
    expect(rowFor(over).getAttribute('data-drop')).toBe('before');
    dragAt('drop', rowFor(over), transfer, 5);
    await waitFor(() => expect(rowLabels().slice(0, moved.length)).toEqual(moved));
  });

  it('merges two rows into a NET by dropping on the middle of one', async () => {
    renderEditor(<ReportEditor datasetId="ds-1" pins={[]} />);
    await screen.findByText(drag);
    const transfer = dataTransfer();
    fireEvent.dragStart(rowFor(drag), { dataTransfer: transfer });
    dragAt('dragOver', rowFor(mergeOver), transfer, 50);
    expect(rowFor(mergeOver).getAttribute('data-drop')).toBe('onto');
    dragAt('drop', rowFor(mergeOver), transfer, 50);
    await waitFor(() => expect(rowLabels()).toContain('NET'));
    expect(rowLabels()).not.toContain(drag);
    expect(rowLabels()).not.toContain(mergeOver);
  });

  it('ignores a drop onto the row being dragged', async () => {
    renderEditor(<ReportEditor datasetId="ds-1" pins={[]} />);
    await screen.findByText(drag);
    const before = rowLabels();
    const transfer = dataTransfer();
    fireEvent.dragStart(rowFor(drag), { dataTransfer: transfer });
    dragAt('dragOver', rowFor(drag), transfer, 50);
    expect(rowFor(drag).getAttribute('data-drop')).toBeNull();
    dragAt('drop', rowFor(drag), transfer, 50);
    expect(rowLabels()).toEqual(before);
  });
});
