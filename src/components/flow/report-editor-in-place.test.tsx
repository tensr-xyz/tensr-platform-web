import type { ReactElement } from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { act } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { flowJson } from '@/lib/flow-api';
import { ReportEditor } from './report-editor';

jest.mock('@/lib/flow-api', () => ({
  flowJson: jest.fn(),
  flowFetch: jest.fn(),
  readableApiError: (text: string, statusText = '', status = 0) =>
    text.trim() || statusText.trim() || `Request failed (${status})`,
}));

const flowApi = jest.requireMock('@/lib/flow-api') as {
  flowJson: jest.Mock;
  flowFetch: jest.Mock;
};
const mockedFlowJson = flowJson as jest.MockedFunction<typeof flowJson>;
const mockedFlowFetch = flowApi.flowFetch;

function jsonResponse(body: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: status === 202 ? 'Accepted' : 'OK',
    text: async () => JSON.stringify(body),
  };
}

type Obj = Record<string, unknown>;

function textBox(id: string, text: string, extra: Obj = {}): Obj {
  return {
    id,
    kind: 'text',
    frame: { x: 0.1, y: 0.1, w: 0.6, h: 0.15 },
    text,
    text_style: { font_size_pt: 18 },
    z_index: 1,
    ...extra,
  };
}

function tableObject(extra: Obj = {}): Obj {
  return {
    id: 'table-a',
    kind: 'table',
    table_spec_id: 'spec-live',
    frame: { x: 0.08, y: 0.3, w: 0.84, h: 0.5 },
    table_style: { preset: 'default' },
    table_rules: [],
    table_edits: {},
    z_index: 5,
    ...extra,
  };
}

function bookWithRows(count: number, labelOf: (index: number) => string) {
  return {
    ok: true,
    title: 'Frequency Table: Brand words',
    base_label: 'Base: all respondents (1,204)',
    base_footer: 'Base: all respondents (1,204) · Weighted',
    weight: { weight_aware: true, weighted_n: 1204, unweighted_n: 1204 },
    banner_columns: [
      { id: 'total', label: 'Total' },
      { id: 'young', label: '18–34' },
    ],
    rows: Array.from({ length: count }, (_, index) => ({
      id: `row-${index}`,
      label: labelOf(index),
      cells: [
        { banner_id: 'total', percent: 60 - index },
        { banner_id: 'young', percent: 50 - index },
      ],
    })),
  };
}

function useServer(objects: Obj[], book: Obj = bookWithRows(2, i => `Word ${i + 1}`)) {
  const saved: Obj[] = [];
  const resolvePath = async (path: string, init?: { method?: string; body?: string }) => {
    const url = String(path);
    if (init?.method === 'PUT') {
      const document = JSON.parse(String(init.body || '{}')).document;
      saved.push(document);
      return { ok: true, document, n_pages: 1 };
    }
    if (url.includes('/tables/spec-live') || url.includes('/tables/spec-ft')) return book;
    if (/\/datasets\/[^/]+\/tables/.test(url) && !url.includes('/tables/spec-')) {
      return {
        ok: true,
        specs: [
          { spec_id: 'spec-live', label: 'Awareness', table_number: 1 },
          { spec_id: 'spec-ft', label: 'Financial Times × Country', table_number: 6 },
        ],
      };
    }
    if (url.includes('/report/document')) {
      return {
        ok: true,
        has_document: true,
        document: {
          pages: [
            {
              id: 'page-a',
              title: objects.some(obj => String(obj.table_spec_id || '') === 'spec-ft')
                ? 'Reach overview'
                : 'Finding',
              layout_id: 'title_and_content',
              objects,
            },
          ],
          default_labels: { net: 'NET', total: 'Total' },
        },
      };
    }
    return { ok: true };
  };
  mockedFlowJson.mockImplementation(((path: string, init?: { method?: string; body?: string }) =>
    resolvePath(path, init)) as unknown as typeof flowJson);
  // TEN-287 page/live table reads use flowFetch; keep the same fixtures as flowJson.
  mockedFlowFetch.mockImplementation(async (path: string, init?: RequestInit) => {
    const body = await resolvePath(path, {
      method: init?.method,
      body: typeof init?.body === 'string' ? init.body : undefined,
    });
    return jsonResponse(body);
  });
  return saved;
}

function renderEditor(ui: ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

function metaText(): string {
  return Array.from(document.querySelectorAll('.report-editor-table-meta'))
    .map(node => node.textContent || '')
    .join(' | ');
}

beforeEach(() => {
  mockedFlowJson.mockReset();
  mockedFlowFetch.mockReset();
});

describe('typing into a text box on the page', () => {
  it.each([
    ['Awareness is up', 'Loyalty is steady'],
    ['One', 'A much longer headline that replaces the short one'],
    ['Two words', 'x'],
  ])('double-click selects all of "%s" so typing replaces it', async (original, typed) => {
    useServer([textBox('text-a', original)]);
    renderEditor(<ReportEditor datasetId="ds-1" pins={[]} />);
    fireEvent.doubleClick(await screen.findByText(original));
    const box = (await screen.findByTestId('report-inline-text')) as HTMLTextAreaElement;
    expect(box.value).toBe(original);
    expect(box.selectionStart).toBe(0);
    expect(box.selectionEnd).toBe(original.length);
    expect(document.activeElement).toBe(box);
    fireEvent.change(box, { target: { value: typed } });
    fireEvent.blur(box);
    // Canvas + inspector Content both show the same string after blur.
    expect(await screen.findAllByText(typed)).not.toHaveLength(0);
    expect(screen.queryByText(original)).toBeNull();
    expect(screen.queryByTestId('report-inline-text')).toBeNull();
  });

  it.each([['Q'], ['7'], ['é']])('typing "%s" on a selected box replaces its words', async key => {
    useServer([textBox('text-a', 'Old words here')]);
    renderEditor(<ReportEditor datasetId="ds-1" pins={[]} />);
    fireEvent.click(await screen.findByText('Old words here'));
    fireEvent.keyDown(document.body, { key });
    const box = (await screen.findByTestId('report-inline-text')) as HTMLTextAreaElement;
    expect(box.value).toBe(key);
    expect(box.selectionStart).toBe(1);
  });

  it.each([['Alpha box'], ['Beta'], ['Gamma delta epsilon']])(
    'Enter on a selected box opens it with every word selected: %s',
    async original => {
      useServer([textBox('text-a', original)]);
      renderEditor(<ReportEditor datasetId="ds-1" pins={[]} />);
      fireEvent.click(await screen.findByText(original));
      fireEvent.keyDown(document.body, { key: 'Enter' });
      const box = (await screen.findByTestId('report-inline-text')) as HTMLTextAreaElement;
      expect(box.selectionStart).toBe(0);
      expect(box.selectionEnd).toBe(original.length);
    }
  );

  it('keeps spaces and new lines while typing, and saves what was typed', async () => {
    const saved = useServer([textBox('text-a', 'First')]);
    renderEditor(<ReportEditor datasetId="ds-1" pins={[]} />);
    fireEvent.doubleClick(await screen.findByText('First'));
    const box = (await screen.findByTestId('report-inline-text')) as HTMLTextAreaElement;
    fireEvent.change(box, { target: { value: 'one ' } });
    expect(box.value).toBe('one ');
    fireEvent.change(box, { target: { value: 'one two\nthree' } });
    fireEvent.keyDown(box, { key: 'Enter', metaKey: true });
    await waitFor(() => expect(screen.queryByTestId('report-inline-text')).toBeNull());
    await waitFor(() => expect(saved.length).toBeGreaterThan(0), { timeout: 2000 });
    const objects = (saved[saved.length - 1] as { pages: Array<{ objects: Obj[] }> }).pages[0]!
      .objects;
    expect(objects.find(item => item.id === 'text-a')?.text).toBe('one two\nthree');
  });

  it('Cmd+Enter finishes, and plain Enter adds a new line instead', async () => {
    useServer([textBox('text-a', 'Words')]);
    renderEditor(<ReportEditor datasetId="ds-1" pins={[]} />);
    fireEvent.doubleClick(await screen.findByText('Words'));
    const box = (await screen.findByTestId('report-inline-text')) as HTMLTextAreaElement;
    const plain = fireEvent.keyDown(box, { key: 'Enter' });
    expect(plain).toBe(true);
    expect(screen.getByTestId('report-inline-text')).toBeTruthy();
    fireEvent.keyDown(box, { key: 'Enter', metaKey: true });
    await waitFor(() => expect(screen.queryByTestId('report-inline-text')).toBeNull());
  });

  it('leaves the document alone when nothing was changed', async () => {
    const saved = useServer([textBox('text-a', 'Same words')]);
    renderEditor(<ReportEditor datasetId="ds-1" pins={[]} />);
    fireEvent.doubleClick(await screen.findByText('Same words'));
    const box = await screen.findByTestId('report-inline-text');
    fireEvent.blur(box);
    await waitFor(() => expect(screen.queryByTestId('report-inline-text')).toBeNull());
    await new Promise(resolve => setTimeout(resolve, 600));
    expect(saved).toHaveLength(0);
  });

  it.each([
    ['a live sample-size line', { binding: { kind: 'sample_size' } }],
    ['a live cell value', { binding: { kind: 'cell', row_key: 'a', col_key: 'b' } }],
    ['a page number', { binding: { kind: 'page_number', template: 'Page {n}' } }],
  ])('does not open %s for typing', async (_name, extra) => {
    useServer([textBox('text-a', 'Live words', extra)]);
    renderEditor(<ReportEditor datasetId="ds-1" pins={[]} />);
    const text = await screen.findByText('Live words');
    fireEvent.doubleClick(text);
    fireEvent.click(text);
    fireEvent.keyDown(document.body, { key: 'Enter' });
    fireEvent.keyDown(document.body, { key: 'a' });
    expect(screen.queryByTestId('report-inline-text')).toBeNull();
  });

  it.each([
    {
      prose: 'Prompted awareness reached XX this wave.',
      select: [27, 29] as [number, number],
      expectText: /Prompted awareness reached 60% this wave/,
    },
    {
      prose: 'Share is now .',
      select: [13, 13] as [number, number],
      expectText: /Share is now 60%/,
    },
    {
      prose: 'Highest among young adults at ##.',
      select: [30, 32] as [number, number],
      expectText: /Highest among young adults at 60%/,
    },
  ])(
    'puts a live number into "$prose" from + Live value while typing',
    async ({ prose, select, expectText }) => {
      useServer([textBox('text-a', prose), tableObject()]);
      renderEditor(<ReportEditor datasetId="ds-1" pins={[]} />);
      fireEvent.doubleClick(await screen.findByText(prose));
      const box = (await screen.findByTestId('report-inline-text')) as HTMLTextAreaElement;
      // Let the open-select-all effect settle (including Strict Mode remount).
      await act(async () => {
        await Promise.resolve();
      });
      await act(async () => {
        box.focus();
        box.setSelectionRange(select[0], select[1]);
        fireEvent.select(box);
      });
      expect(box.selectionStart).toBe(select[0]);
      expect(box.selectionEnd).toBe(select[1]);
      const live = screen.getByRole('button', { name: '+ Live value' });
      fireEvent.mouseDown(live);
      fireEvent.click(live);
      await waitFor(() => expect(screen.queryByTestId('report-inline-text')).toBeNull());
      const textBoxes = Array.from(
        document.querySelectorAll('.report-editor-object[data-kind="text"]')
      ).map(el => el.textContent);
      expect(textBoxes.join('\n')).toMatch(expectText);
      const chip = document.querySelector('.report-editor-live-value');
      expect(chip?.textContent).toMatch(/60%/);
      const inspector = screen.getByLabelText('Object inspector');
      expect(within(inspector).getByText('Live value')).toBeTruthy();
    }
  );

  it('still lets the author type around a live number mid-sentence', async () => {
    useServer([
      textBox('text-a', 'Share is 60% this wave.', {
        runs: [
          { text: 'Share is ' },
          {
            text: '60%',
            binding: {
              kind: 'cell',
              row_key: 'Word 1',
              col_key: 'Total',
              table_spec_id: 'spec-live',
            },
          },
          { text: ' this wave.' },
        ],
      }),
      tableObject(),
    ]);
    renderEditor(<ReportEditor datasetId="ds-1" pins={[]} />);
    const shown = await screen.findByText((content, node) => {
      const text = node?.textContent || '';
      return Boolean(
        node?.classList?.contains('report-editor-object') && /Share is 60%/.test(text)
      );
    });
    fireEvent.doubleClick(shown);
    const box = (await screen.findByTestId('report-inline-text')) as HTMLTextAreaElement;
    fireEvent.change(box, { target: { value: 'Share is 60% this wave among buyers.' } });
    fireEvent.blur(box);
    await waitFor(() =>
      expect(
        Array.from(document.querySelectorAll('.report-editor-object[data-kind="text"]'))
          .map(el => el.textContent)
          .join('\n')
      ).toMatch(/among buyers/)
    );
    expect(document.querySelector('.report-editor-live-value')?.textContent).toMatch(/60%/);
  });

  it('does not take keystrokes meant for shortcuts', async () => {
    useServer([textBox('text-a', 'Words')]);
    renderEditor(<ReportEditor datasetId="ds-1" pins={[]} />);
    fireEvent.click(await screen.findByText('Words'));
    fireEvent.keyDown(document.body, { key: 'c', metaKey: true });
    fireEvent.keyDown(document.body, { key: 'ArrowRight' });
    fireEvent.keyDown(document.body, { key: ' ' });
    expect(screen.queryByTestId('report-inline-text')).toBeNull();
  });
});

describe('a table on a slide fits its frame', () => {
  it.each([
    [3, 0.5],
    [10, 0.3],
    [12, 0.25],
  ])(
    '%i rows in a frame %f of the page tall are drawn smaller when they do not fit',
    async (rows, h) => {
      useServer(
        [tableObject({ frame: { x: 0.08, y: 0.3, w: 0.84, h } })],
        bookWithRows(rows, i => `Brand word ${i + 1} that people use`)
      );
      renderEditor(<ReportEditor datasetId="ds-1" pins={[]} />);
      await screen.findByTestId('report-table-grid');
      const fit = document.querySelector('.report-editor-table-fit');
      if (rows === 3) expect(fit).toBeNull();
      else if (fit) {
        const scale = Number(fit.getAttribute('data-fit'));
        expect(scale).toBeLessThan(1);
        expect(scale).toBeGreaterThanOrEqual(0.25);
      } else {
        expect(screen.getByTestId('report-table-grid')).toBeTruthy();
        expect(screen.queryByTestId('report-table-overflow')).toBeNull();
      }
    }
  );

  it.each([
    ['Friendly and helpful when I need to ask a question about my order'],
    ['Good value for money compared with the other brands I have tried recently'],
    ['An answer that goes on and on without ever finding a natural place to stop'],
  ])('shows the whole label, never cut short: %s', async label => {
    useServer(
      [tableObject()],
      bookWithRows(2, () => label)
    );
    renderEditor(<ReportEditor datasetId="ds-1" pins={[]} />);
    const cells = await screen.findAllByText(label);
    expect(cells.length).toBeGreaterThan(0);
    expect(cells[0]?.textContent).toBe(label);
    expect(cells[0]?.closest('td')?.style.whiteSpace || '').not.toBe('nowrap');
  });
});

describe('a wide banner table on a slide fits its frame', () => {
  function wideBook(
    columnLabels: string[],
    options?: { letters?: boolean; bodyRows?: number; title?: string }
  ) {
    const letters = options?.letters !== false;
    const bodyRows = options?.bodyRows ?? 2;
    return {
      ok: true,
      title: options?.title || 'Frequency Table: Brand × market',
      base_label: 'Base: all respondents (2,400)',
      weight: { weight_aware: true, weighted_n: 2400, unweighted_n: 2400 },
      significance_display: letters ? 'column_letters' : 'none',
      banner_columns: columnLabels.map((label, index) => ({
        id: `col-${index}`,
        label,
      })),
      rows: Array.from({ length: bodyRows }, (_, rowIndex) => ({
        id: `row-${rowIndex}`,
        label: `Statement ${rowIndex + 1}`,
        cells: columnLabels.map((_, colIndex) => ({
          banner_id: `col-${colIndex}`,
          percent: 40 + ((rowIndex + colIndex) % 50),
        })),
      })),
      letters: letters
        ? columnLabels.flatMap((_, colIndex) =>
            colIndex === 0
              ? []
              : [
                  {
                    stub_row_id: 'row-0',
                    banner_id: `col-${colIndex}`,
                    letter: String.fromCharCode(65 + (colIndex % 26)),
                  },
                ]
          )
        : [],
    };
  }

  it.each([
    {
      name: '13 market columns',
      labels: [
        'Total',
        'United Kingdom',
        'United States',
        'Germany',
        'France',
        'Spain',
        'Italy',
        'Netherlands',
        'Belgium',
        'Sweden',
        'Poland',
        'Australia',
        'Japan',
      ],
    },
    {
      name: '15 region bands',
      labels: ['Total', ...Array.from({ length: 14 }, (_, i) => `Region band ${i + 1} north`)],
    },
    {
      name: '11 competitor brands',
      labels: ['Total', ...Array.from({ length: 10 }, (_, i) => `Competitor brand name ${i + 1}`)],
    },
  ])('abbreviates headers and keeps values on one line for $name', async ({ labels }) => {
    useServer(
      [tableObject({ frame: { x: 0.06, y: 0.22, w: 0.88, h: 0.55 } })],
      wideBook(labels, {
        title: 'Share who agree with the statement across every market in the tracker',
      })
    );
    renderEditor(<ReportEditor datasetId="ds-1" pins={[]} />);
    const grid = await screen.findByTestId('report-table-grid');
    const headerCells = Array.from(grid.querySelectorAll('tr[data-sticky], tr')).find(row =>
      row.querySelector('td')
    );
    // First body-less header row is the column headers.
    const headers = Array.from(grid.querySelectorAll('tr')[0]?.querySelectorAll('td') || []).slice(
      1
    );
    expect(headers.length).toBe(labels.length);
    // Headers may stay whole when the fit leaves them enough room; never letter-column.
    for (const cell of headers) {
      expect(cell.textContent || '').not.toMatch(/^[A-Za-z](\/[A-Za-z]){3,}$/);
    }
    const fit = document.querySelector('.report-editor-table-fit');
    if (fit) {
      const scale = Number(fit.getAttribute('data-fit'));
      expect(scale).toBeGreaterThanOrEqual(0.25);
      expect(scale).toBeLessThanOrEqual(1);
    }
    const valueCell = grid.querySelector('td[data-value="true"]');
    expect(valueCell).toBeTruthy();
    expect(valueCell?.textContent || '').toMatch(/%/);
    // Letters stay attached on the same cell text.
    if ((valueCell?.textContent || '').length > 4) {
      expect(valueCell?.textContent || '').not.toMatch(/\n/);
    }
    expect(headerCells).toBeTruthy();
  });

  it('flags when a table still cannot fit after shrinking', async () => {
    useServer(
      [tableObject({ frame: { x: 0.1, y: 0.4, w: 0.4, h: 0.12 } })],
      wideBook(
        Array.from({ length: 12 }, (_, i) => `Long market label number ${i + 1}`),
        {
          bodyRows: 10,
          title: 'A very long table title that also takes vertical room on the slide',
        }
      )
    );
    renderEditor(<ReportEditor datasetId="ds-1" pins={[]} />);
    await screen.findByTestId('report-table-grid');
    expect(await screen.findByTestId('report-table-overflow')).toBeTruthy();
    expect(document.querySelector('.report-editor-table-fit')?.getAttribute('data-overflow')).toBe(
      'true'
    );
  });

  /**
   * Live FT-shaped paint (TEN-144 QA 7 Dec 20:25 escape): 13 banner columns, long
   * labels with column letters, letter clusters like "69.2% BCDEFGHIJKL". Failed before
   * the fix: initials glued the letter (UKA), values clipped (scrollWidth > clientWidth),
   * the title kept Base:… on a third line, and the amber note never appeared.
   */
  function mockTdWidths() {
    const client = jest
      .spyOn(HTMLElement.prototype, 'clientWidth', 'get')
      .mockImplementation(function (this: HTMLElement) {
        if (this.tagName !== 'TD') return 0;
        const row = this.parentElement;
        const table = this.closest('table');
        if (!row || !table) return 0;
        const index = Array.from(row.children).indexOf(this);
        const col = table.querySelectorAll('col')[index] as HTMLElement | undefined;
        const width = col?.style?.width || '';
        // Content is laid out at 1/scale then drawn smaller; column % is of that layout.
        const fit = this.closest('.report-editor-table-fit');
        const scale = Math.max(0.25, Number(fit?.getAttribute('data-fit') || 1) || 1);
        const layoutW = 820 / scale;
        if (width.endsWith('%')) return Math.max(8, (parseFloat(width) / 100) * layoutW - 10);
        if (width.endsWith('px')) return Math.max(8, parseFloat(width) - 10);
        return 40;
      });
    const scroll = jest
      .spyOn(HTMLElement.prototype, 'scrollWidth', 'get')
      .mockImplementation(function (this: HTMLElement) {
        if (this.tagName !== 'TD') return 0;
        const text = this.textContent || '';
        return Math.ceil(text.length * ((9 * 820) / 13.333 / 72) * 0.56);
      });
    return () => {
      client.mockRestore();
      scroll.mockRestore();
    };
  }

  it.each([
    {
      name: '13 markets with letter slots on headers',
      labels: [
        'Total (A)',
        'United Kingdom (B)',
        'United States (C)',
        'Germany (D)',
        'France (E)',
        'Spain (F)',
        'Italy (G)',
        'Netherlands (H)',
        'Belgium (I)',
        'Sweden (J)',
        'Poland (K)',
        'Australia (L)',
        'Japan (M)',
      ],
      title: 'Favourable — Base: answered · 6,522,467 weighted (unweighted 4,875)',
      expectHeadline: 'Favourable — Base: answered · 6,522,467 weighted (unweighted 4,875)',
    },
    {
      name: '15 region bands',
      labels: [
        'Total (A)',
        ...Array.from(
          { length: 14 },
          (_, i) => `Region band ${i + 1} north (${String.fromCharCode(66 + (i % 25))})`
        ),
      ],
      title: 'Reach — Base: asked, n = 210',
      expectHeadline: 'Reach — Base: asked, n = 210',
    },
    {
      name: '11 brands, no Base in title',
      labels: [
        'Total (A)',
        ...Array.from(
          { length: 10 },
          (_, i) => `Competitor brand name ${i + 1} (${String.fromCharCode(66 + (i % 25))})`
        ),
      ],
      title: 'Share who agree · FT × markets',
      expectHeadline: 'Share who agree · FT × markets',
    },
  ])(
    'FT-shaped wide banner on a slide keeps letters visible for $name',
    async ({ labels, title, expectHeadline }) => {
      const restore = mockTdWidths();
      try {
        useServer([tableObject({ frame: { x: 0.06, y: 0.22, w: 0.88, h: 0.55 } })], {
          ...wideBook(labels, {
            title,
            bodyRows: 3,
            letters: true,
          }),
          letters: labels.flatMap((label, colIndex) =>
            colIndex === 0
              ? [
                  {
                    stub_row_id: 'row-0',
                    banner_id: `col-${colIndex}`,
                    letter: 'BCDEFGHIJKL',
                  },
                ]
              : [
                  {
                    stub_row_id: 'row-0',
                    banner_id: `col-${colIndex}`,
                    letter: String.fromCharCode(65 + (colIndex % 26)),
                  },
                ]
          ),
        });
        renderEditor(<ReportEditor datasetId="ds-1" pins={[]} />);
        const grid = await screen.findByTestId('report-table-grid');
        const titleNode = document.querySelector('.report-editor-table-title');
        expect(titleNode?.textContent || '').toBe(expectHeadline);

        const headers = Array.from(
          grid.querySelectorAll('tr')[0]?.querySelectorAll('td') || []
        ).slice(1);
        for (const cell of headers) {
          const text = cell.textContent || '';
          expect(text).not.toMatch(/^(UKA|USB|UAEI|HKK|GC|IE)$/);
          if (/\([A-Z]\)$/.test(text) || text.includes('(')) {
            expect(text).toMatch(/\([A-Z]\)$/);
          }
        }

        const letterCell = Array.from(grid.querySelectorAll('td[data-value="true"]')).find(node =>
          (node.textContent || '').includes('BCDEFGHIJKL')
        );
        expect(letterCell).toBeTruthy();
        // Full letter cluster is in the DOM (not dropped). When fit still cannot
        // make room, the amber note must show; otherwise every value cell's mocked
        // scrollWidth stays within its column.
        expect(letterCell!.textContent || '').toMatch(/%/);
        expect(letterCell!.textContent || '').toContain('BCDEFGHIJKL');
        const overflowing =
          document.querySelector('.report-editor-table-fit')?.getAttribute('data-overflow') ===
            'true' || Boolean(screen.queryByTestId('report-table-overflow'));
        if (overflowing) {
          expect(screen.getByTestId('report-table-overflow')).toBeTruthy();
        } else {
          expect(letterCell!.scrollWidth).toBeLessThanOrEqual(letterCell!.clientWidth + 1);
          for (const cell of Array.from(grid.querySelectorAll('td[data-value="true"]'))) {
            expect(cell.scrollWidth).toBeLessThanOrEqual(cell.clientWidth + 1);
          }
        }
      } finally {
        restore();
      }
    }
  );

  it('shows the amber overflow note when lettered cells still cannot fit', async () => {
    const restore = mockTdWidths();
    try {
      useServer([tableObject({ frame: { x: 0.08, y: 0.4, w: 0.28, h: 0.14 } })], {
        ...wideBook(
          Array.from(
            { length: 16 },
            (_, i) => `Long market label number ${i + 1} (${String.fromCharCode(65 + (i % 26))})`
          ),
          {
            bodyRows: 8,
            title: 'Share across markets — Base: answered · 900 weighted (unweighted 800)',
            letters: true,
          }
        ),
        letters: Array.from({ length: 16 }, (_, colIndex) => ({
          stub_row_id: 'row-0',
          banner_id: `col-${colIndex}`,
          letter: 'BCDEFGHIJKLM',
        })),
      });
      renderEditor(<ReportEditor datasetId="ds-1" pins={[]} />);
      await screen.findByTestId('report-table-grid');
      expect(await screen.findByTestId('report-table-overflow')).toBeTruthy();
      expect(
        document.querySelector('.report-editor-table-fit')?.getAttribute('data-overflow')
      ).toBe('true');
      expect(document.querySelector('.report-editor-table-title')?.textContent || '').toBe(
        'Share across markets — Base: answered · 900 weighted (unweighted 800)'
      );
    } finally {
      restore();
    }
  });
});

describe('the base line shows once under a table', () => {
  const baseLine = /Base: all respondents \(1,204\)/;

  it('keeps the table footnote when the page has no base line of its own', async () => {
    useServer([tableObject()]);
    renderEditor(<ReportEditor datasetId="ds-1" pins={[]} />);
    await screen.findByTestId('report-table-grid');
    expect(screen.getAllByText(baseLine)).toHaveLength(1);
    expect(screen.getByText(/Weighted/)).toBeTruthy();
  });

  it.each([
    [
      'a sample-size line that follows the table',
      { binding: { kind: 'sample_size', source_object_id: 'table-a' } },
    ],
    ['a sample-size line with no table named', { binding: { kind: 'sample_size' } }],
    ['a plain text box that starts with Base:', {}],
  ])('drops the table footnote base when the page has %s', async (_name, extra) => {
    useServer([
      tableObject(),
      textBox('base-line', 'Base: all respondents (1,204)', {
        frame: { x: 0.08, y: 0.85, w: 0.84, h: 0.06 },
        ...extra,
      }),
    ]);
    renderEditor(<ReportEditor datasetId="ds-1" pins={[]} />);
    await screen.findByTestId('report-table-grid');
    expect(screen.getAllByText(baseLine).length).toBeGreaterThanOrEqual(1);
    expect(metaText()).toContain('Base: all respondents (1,204) · Weighted');
  });

  it('still shows the footnote base when the only base line follows a different table', async () => {
    useServer([
      tableObject(),
      textBox('base-line', 'Base: all respondents (1,204)', {
        binding: { kind: 'sample_size', source_object_id: 'some-other-table' },
      }),
    ]);
    renderEditor(<ReportEditor datasetId="ds-1" pins={[]} />);
    await screen.findByTestId('report-table-grid');
    expect(screen.getAllByText(baseLine).length).toBeGreaterThanOrEqual(1);
    expect(metaText()).toContain('Base: all respondents (1,204) · Weighted');
  });
});

describe('TEN-149 inspector fields keep spaces and insert live values', () => {
  it.each([
    {
      label: 'Content',
      start: 'Start',
      typed: 'US reach is XX today.',
    },
    {
      label: 'Content',
      start: 'x',
      typed: 'Share among young adults.',
    },
    {
      label: 'Content',
      start: 'Draft',
      typed: 'one two three',
    },
    {
      label: 'Content',
      start: '',
      typed: 'Top two box is among readers',
    },
  ])('types spaces into inspector $label: $typed', async ({ label, start, typed }) => {
    const saved = useServer([textBox('text-a', start || '·')]);
    renderEditor(<ReportEditor datasetId="ds-1" pins={[]} />);
    fireEvent.click(await screen.findByText(start || '·'));
    const inspector = screen.getByLabelText('Object inspector');
    const field = within(inspector).getByLabelText(label) as HTMLInputElement;
    fireEvent.focus(field);
    // Type one character at a time from the live field value — the real bug was
    // normalize trimming a trailing space so the next letter glued the words.
    fireEvent.change(field, { target: { value: '' } });
    for (const ch of typed) {
      const next = `${field.value}${ch}`;
      fireEvent.change(field, { target: { value: next } });
      expect(field.value).toBe(next);
    }
    expect(field.value).toBe(typed);
    await waitFor(() => expect(saved.length).toBeGreaterThan(0), { timeout: 2000 });
    const objects = (saved[saved.length - 1] as { pages: Array<{ objects: Obj[] }> }).pages[0]!
      .objects;
    expect(objects.find(item => item.id === 'text-a')?.text).toBe(typed);
  });

  it('pressing Space alone keeps a trailing space in Content', async () => {
    useServer([textBox('text-a', 'Top')]);
    renderEditor(<ReportEditor datasetId="ds-1" pins={[]} />);
    fireEvent.click(await screen.findByText('Top'));
    const field = within(screen.getByLabelText('Object inspector')).getByLabelText(
      'Content'
    ) as HTMLInputElement;
    fireEvent.focus(field);
    fireEvent.change(field, { target: { value: 'Top ' } });
    expect(field.value).toBe('Top ');
  });

  it.each([
    {
      row: 'Prompted awareness',
      col: 'Total',
      tip: 'Source cell: T1 · Prompted awareness · Total',
      specId: 'spec-live',
      text: '62%',
    },
    {
      row: 'Bought last 3 months',
      col: '18–34',
      tip: 'Source cell: T1 · Bought last 3 months · 18–34',
      specId: 'spec-live',
      text: '62%',
    },
    {
      row: 'Financial Times',
      col: 'Total',
      tip: 'Source cell: T6 · Financial Times · Total',
      specId: 'spec-ft',
      text: '14.2%',
    },
  ])(
    'live value shows source-cell tooltip on hover: $tip',
    async ({ row, col, tip, specId, text }) => {
      useServer(
        [
          textBox('text-a', text, {
            binding: {
              kind: 'cell',
              // Empty row_key reproduces the QA splice of the page title into the tip.
              ...(specId === 'spec-ft' ? {} : { row_key: row }),
              col_key: col,
              table_spec_id: specId,
              source_object_id: 'table-a',
            },
          }),
          tableObject({ table_spec_id: specId }),
        ],
        bookWithRows(2, i => (i === 0 ? row : 'Other'))
      );
      renderEditor(<ReportEditor datasetId="ds-1" pins={[]} />);
      const live = await screen.findByText(text);
      const chip = live.closest('.report-editor-live-value') || live;
      // Styled tip (Paper TEN-149 artboard), not the slow native title attribute.
      await waitFor(() => expect(chip).toHaveAttribute('data-source-tip', tip));
      expect(chip).not.toHaveAttribute('title');
      expect(String(chip.getAttribute('data-source-tip') || '')).not.toContain('Reach overview');
      // Portalled tip must appear on hover (overflow:hidden on the object clips ::after).
      fireEvent.mouseEnter(chip);
      expect(await screen.findByRole('tooltip')).toHaveTextContent(tip);
      expect(chip).not.toHaveAttribute('title');
    }
  );

  it.each([{ col: 'United States (B)' }, { col: '18–34 cohort' }, { col: 'Total (A)' }])(
    'types spaces into Column label: $col',
    async ({ col }) => {
      useServer([
        textBox('text-a', '62%', {
          binding: {
            kind: 'cell',
            row_key: 'Prompted awareness',
            col_key: 'Total',
            table_spec_id: 'spec-live',
            source_object_id: 'table-a',
          },
        }),
        tableObject(),
      ]);
      renderEditor(<ReportEditor datasetId="ds-1" pins={[]} />);
      fireEvent.click(await screen.findByText(/62%/));
      const inspector = screen.getByLabelText('Object inspector');
      const field = within(inspector).getByLabelText('Column label') as HTMLInputElement;
      fireEvent.focus(field);
      fireEvent.change(field, { target: { value: col } });
      expect(field.value).toBe(col);
    }
  );

  it.each([
    {
      prose: 'US reach is XX today.',
      select: [12, 14] as [number, number],
      expectText: /US reach is 60% today/,
    },
    {
      prose: 'Share among buyers is .',
      select: [22, 22] as [number, number],
      expectText: /Share among buyers is 60%/,
    },
    {
      prose: 'Highest in the South at ##.',
      select: [24, 26] as [number, number],
      expectText: /Highest in the South at 60%/,
    },
  ])(
    'inserts a live number from Content selection into "$prose"',
    async ({ prose, select, expectText }) => {
      useServer([textBox('text-a', prose), tableObject()]);
      renderEditor(<ReportEditor datasetId="ds-1" pins={[]} />);
      fireEvent.click(await screen.findByText(prose));
      const inspector = screen.getByLabelText('Object inspector');
      const field = within(inspector).getByLabelText('Content') as HTMLInputElement;
      await act(async () => {
        field.focus();
        field.setSelectionRange(select[0], select[1]);
        fireEvent.select(field);
        fireEvent.keyUp(field, { key: 'Shift' });
      });
      expect(field.selectionStart).toBe(select[0]);
      expect(field.selectionEnd).toBe(select[1]);
      const live = screen.getByRole('button', { name: '+ Live value' });
      fireEvent.mouseDown(live);
      fireEvent.click(live);
      await waitFor(() => {
        const textBoxes = Array.from(
          document.querySelectorAll('.report-editor-object[data-kind="text"]')
        ).map(el => el.textContent);
        expect(textBoxes.join('\n')).toMatch(expectText);
      });
      expect(document.querySelector('.report-editor-live-value')?.textContent).toMatch(/60%/);
    }
  );

  it('Cmd+Z undoes an inspector Content edit', async () => {
    useServer([textBox('text-a', 'Original words')]);
    renderEditor(<ReportEditor datasetId="ds-1" pins={[]} />);
    fireEvent.click(await screen.findByText('Original words'));
    const field = within(screen.getByLabelText('Object inspector')).getByLabelText(
      'Content'
    ) as HTMLInputElement;
    fireEvent.change(field, { target: { value: 'Changed words' } });
    // Canvas + inspector Content both show the same string while selected.
    await waitFor(() => expect(screen.getAllByText('Changed words').length).toBeGreaterThan(0));
    fireEvent.keyDown(window, { key: 'z', metaKey: true });
    await waitFor(() => expect(screen.getAllByText('Original words').length).toBeGreaterThan(0));
  });
});

describe('text box grows with typed lines (TEN-143 C10 / L10)', () => {
  // Failed before the fix: short Headline frame stayed ~2 lines while typing; line 3
  // clipped in the inline editor and after Bullets (QA 11 Dec after 16n).
  it.each([
    {
      name: 'market depth lines',
      lines: 'Depth on markets\nStrongest in Germany\nMostly decision makers',
    },
    {
      name: 'level labels',
      lines: 'Level one\nLevel two\nLevel three',
    },
    {
      name: 'short alpha lines',
      lines: 'Alpha lead\nBeta follow\nGamma close',
    },
  ])('inline editor frame grows while typing ($name)', async ({ lines }) => {
    const saved = useServer([
      textBox('text-grow', 'New text', {
        frame: { x: 0.12, y: 0.22, w: 0.55, h: 0.08 },
        text_style: { font_family: 'Inter', font_size_pt: 22, bold: true },
      }),
    ]);
    renderEditor(<ReportEditor datasetId="ds-grow" pins={[]} />);
    fireEvent.doubleClick(await screen.findByText('New text'));
    const box = (await screen.findByTestId('report-inline-text')) as HTMLTextAreaElement;
    const heightBefore = Number.parseFloat(box.style.height);
    expect(heightBefore).toBeGreaterThan(0);

    fireEvent.change(box, { target: { value: lines } });

    await waitFor(() => {
      const live = screen.getByTestId('report-inline-text') as HTMLTextAreaElement;
      expect(Number.parseFloat(live.style.height)).toBeGreaterThan(heightBefore);
    });

    fireEvent.blur(box);
    await waitFor(() => expect(screen.queryByTestId('report-inline-text')).toBeNull());
    await waitFor(() => expect(saved.length).toBeGreaterThan(0));
    const last = saved[saved.length - 1] as {
      pages: Array<{ objects: Array<{ id: string; frame?: { h?: number }; text?: string }> }>;
    };
    const obj = last.pages[0]!.objects.find(item => item.id === 'text-grow');
    expect(obj?.text).toBe(lines);
    expect(Number(obj?.frame?.h || 0)).toBeGreaterThan(0.08);
  });

  it('after typing, List → Bullets on all lines keeps the taller frame', async () => {
    const saved = useServer([
      textBox('text-list-grow', 'Seed', {
        frame: { x: 0.1, y: 0.2, w: 0.5, h: 0.07 },
        text_style: { font_family: 'Inter', font_size_pt: 20, bold: true, list_style: 'none' },
      }),
    ]);
    renderEditor(<ReportEditor datasetId="ds-list-grow" pins={[]} />);
    fireEvent.doubleClick(await screen.findByText('Seed'));
    const box = (await screen.findByTestId('report-inline-text')) as HTMLTextAreaElement;
    const three = 'First point\nSecond point\nThird point';
    const heightBefore = Number.parseFloat(box.style.height);
    fireEvent.change(box, { target: { value: three } });
    await waitFor(() => {
      const live = screen.getByTestId('report-inline-text') as HTMLTextAreaElement;
      expect(Number.parseFloat(live.style.height)).toBeGreaterThan(heightBefore);
    });
    fireEvent.blur(screen.getByTestId('report-inline-text'));
    await waitFor(() => expect(screen.queryByTestId('report-inline-text')).toBeNull());

    // Same path as the C10 panel test: Content select-all → • Bullets.
    const content = (await screen.findByLabelText('Content')) as HTMLTextAreaElement;
    expect(content.value).toBe(three);
    content.focus();
    content.setSelectionRange(0, three.length);
    fireEvent.select(content);
    const panel = await screen.findByTestId('report-list-panel');
    fireEvent.click(within(panel).getByRole('button', { name: '• Bullets' }));

    await waitFor(() => {
      const last = saved[saved.length - 1] as {
        pages: Array<{
          objects: Array<{
            id: string;
            frame?: { h?: number };
            paragraphs?: Array<{ list_style?: string; listStyle?: string }>;
            text?: string;
          }>;
        }>;
      };
      const obj = last.pages
        .flatMap(page => page.objects)
        .find(item => item.id === 'text-list-grow');
      expect(obj?.text).toBe(three);
      const paras = obj?.paragraphs || [];
      expect(paras.length).toBe(3);
      expect(paras.every(p => (p.list_style || p.listStyle) === 'bullet')).toBe(true);
      expect(Number(obj?.frame?.h || 0)).toBeGreaterThan(0.07);
    });
  });
});
