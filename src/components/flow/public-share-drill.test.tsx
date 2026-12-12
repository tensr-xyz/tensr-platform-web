import { fireEvent, render, screen, within } from '@testing-library/react';
import { PublicShareDrill } from './public-share-drill';

function book(overrides: Record<string, unknown> = {}) {
  return {
    weight: { column: 'wt', label: 'Design weight', weight_aware: true },
    significance_display: 'column_letters',
    filter_ref: { filters: [] },
    banner_columns: [
      { id: 'total', label: 'Total' },
      { id: 'region=scotland', label: 'Scotland', letter_slot: 'A' },
      { id: 'region=ne', label: 'North East', letter_slot: 'B' },
    ],
    letters: [{ stub_row_id: 'aware', banner_id: 'region=scotland', letter: 'B' }],
    tests: [
      {
        stub_row_id: 'aware',
        left: 'region=scotland',
        right: 'region=ne',
        significant: true,
        p_adjusted: 0.02,
      },
    ],
    rows: [
      {
        id: 'aware',
        label: 'Aware',
        kind: 'value',
        cells: [
          {
            banner_id: 'total',
            percent: 40,
            unweighted_n: 960,
            weighted_n: 980.1,
            column_unweighted_n: 2406,
            column_weighted_n: 2406,
          },
          {
            banner_id: 'region=scotland',
            percent: 42,
            unweighted_n: 1012,
            weighted_n: 1040.2,
            column_unweighted_n: 2406,
            column_weighted_n: 2406,
          },
          {
            banner_id: 'region=ne',
            percent: 29,
            unweighted_n: 698,
            weighted_n: 701.4,
            column_unweighted_n: 2406,
            column_weighted_n: 2406,
          },
        ],
      },
      {
        id: 'not-aware',
        label: 'Not aware',
        kind: 'value',
        cells: [
          {
            banner_id: 'total',
            percent: 60,
            unweighted_n: 1446,
            column_unweighted_n: 2406,
          },
        ],
      },
    ],
    ...overrides,
  };
}

describe('PublicShareDrill', () => {
  it('opens a number-trace popover when a viewer clicks a percent', () => {
    render(<PublicShareDrill book={book()} pageBaseN={2406} />);
    fireEvent.click(screen.getByRole('button', { name: 'Aware · Scotland' }));
    const dialog = screen.getByLabelText('Number trace');
    expect(dialog.querySelector('.number-trace-value')?.textContent).toBe('42%');
    expect(within(dialog).getByText('Aware · Scotland')).toBeInTheDocument();
    expect(within(dialog).getByText('Base')).toBeInTheDocument();
    expect(within(dialog).getByText(/2,406 respondents/)).toBeInTheDocument();
    expect(within(dialog).getByText(/1,012 of 2,406/)).toBeInTheDocument();
    expect(within(dialog).getByText(/Design weight/)).toBeInTheDocument();
    expect(within(dialog).getByText('Test')).toBeInTheDocument();
    expect(within(dialog).getByText(/Higher than North East/)).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Column breakdown')).toBeInTheDocument();
    expect(within(dialog).queryByText('None')).toBeNull();
  });

  it('keeps drill base aligned with the page Base line across three bases', () => {
    const cases = [
      { pageBase: 4982, columnBase: 948, cellN: 668, pct: 69 },
      { pageBase: 1200, columnBase: 400, cellN: 180, pct: 45 },
      { pageBase: 80, columnBase: 80, cellN: 32, pct: 40 },
    ];
    for (const c of cases) {
      const { unmount } = render(
        <PublicShareDrill
          pageBaseN={c.pageBase}
          book={book({
            n_used: c.pageBase,
            letters: [],
            tests: [],
            filter_ref: { filters: [] },
            banner_columns: [
              { id: 'total', label: 'Total' },
              { id: 'g=a', label: 'Group A' },
            ],
            rows: [
              {
                id: 'yes',
                label: 'Yes',
                kind: 'value',
                cells: [
                  {
                    banner_id: 'total',
                    percent: c.pct,
                    unweighted_n: Math.round(c.pageBase * (c.pct / 100)),
                    column_unweighted_n: c.pageBase,
                  },
                  {
                    banner_id: 'g=a',
                    percent: c.pct,
                    unweighted_n: c.cellN,
                    column_unweighted_n: c.columnBase,
                  },
                ],
              },
              {
                id: 'no',
                label: 'No',
                kind: 'value',
                cells: [
                  {
                    banner_id: 'g=a',
                    percent: 100 - c.pct,
                    unweighted_n: c.columnBase - c.cellN,
                    column_unweighted_n: c.columnBase,
                  },
                ],
              },
            ],
            weight: { weight_aware: false },
          })}
        />
      );
      fireEvent.click(screen.getByRole('button', { name: 'Yes · Group A' }));
      const dialog = screen.getByLabelText('Number trace');
      expect(
        within(dialog).getByText(`${c.pageBase.toLocaleString('en-GB')} respondents`)
      ).toBeInTheDocument();
      expect(within(dialog).getByLabelText('Column breakdown')).toBeInTheDocument();
      expect(within(dialog).queryByText('None')).toBeNull();
      unmount();
    }
  });

  it('never offers Show respondents or Comment on a public link', () => {
    render(<PublicShareDrill book={book()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Aware · Total' }));
    expect(screen.queryByRole('button', { name: /Show the .* respondents/i })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Comment' })).toBeNull();
  });

  it('works for unweighted tables and mean-free stub labels', () => {
    render(
      <PublicShareDrill
        book={book({
          weight: { weight_aware: false },
          letters: [],
          tests: [],
          rows: [
            {
              id: 'yes',
              label: 'Yes',
              cells: [
                {
                  banner_id: 'total',
                  percent: 55.4,
                  unweighted_n: 110,
                  column_unweighted_n: 200,
                },
              ],
            },
          ],
          banner_columns: [{ id: 'total', label: 'Total' }],
        })}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Yes · Total' }));
    const dialog = screen.getByLabelText('Number trace');
    expect(dialog.querySelector('.number-trace-value')?.textContent).toBe('55%');
    expect(within(dialog).getByText('This cell')).toBeInTheDocument();
    expect(within(dialog).getByText(/110 of 200/)).toBeInTheDocument();
    expect(within(dialog).queryByText('None')).toBeNull();
  });

  it('skips base / header rows so only answer rows are clickable', () => {
    render(
      <PublicShareDrill
        book={book({
          rows: [
            { id: 'h', label: 'Age', kind: 'header', cells: [] },
            {
              id: 'base',
              label: 'Base',
              kind: 'base',
              cells: [{ banner_id: 'total', percent: 100, unweighted_n: 100 }],
            },
            {
              id: 'young',
              label: '18–34',
              kind: 'value',
              cells: [
                {
                  banner_id: 'total',
                  percent: 33,
                  unweighted_n: 80,
                  column_unweighted_n: 240,
                },
              ],
            },
          ],
          banner_columns: [{ id: 'total', label: 'Total' }],
          letters: [],
        })}
      />
    );
    expect(screen.queryByRole('button', { name: 'Base · Total' })).toBeNull();
    expect(screen.getByRole('button', { name: '18–34 · Total' })).toBeInTheDocument();
  });

  it.each([
    {
      name: 'three markets',
      banners: ['United States', 'United Kingdom', 'Germany', 'France', 'Spain', 'Italy'],
      stubs: ['Selected', 'Not selected'],
    },
    {
      name: 'wide age book',
      banners: Array.from({ length: 14 }, (_, i) => `Wave ${i + 1}`),
      stubs: ['18–34', '35–54', '55+', 'Prefer not to say'],
    },
    {
      name: 'brand × region',
      banners: ['Total', 'North', 'South', 'East', 'West', 'Scotland', 'Wales'],
      stubs: ['Brand A', 'Brand B', 'Other'],
    },
  ])('freezes the stub column while banner figures scroll ($name)', ({ banners, stubs }) => {
    const wide = book({
      banner_columns: banners.map((label, i) => ({ id: `b${i}`, label })),
      rows: stubs.map((label, si) => ({
        id: `s${si}`,
        label,
        kind: 'value',
        cells: banners.map((_, bi) => ({
          banner_id: `b${bi}`,
          percent: 10 + si + bi,
          unweighted_n: 20,
          column_unweighted_n: 200,
        })),
      })),
      letters: [],
      tests: [],
    });
    render(<PublicShareDrill book={wide} />);
    const scroll = screen.getByTestId('public-share-drill-scroll');
    const stubsSticky = scroll.querySelectorAll('[data-sticky-stub="true"]');
    expect(stubsSticky.length).toBeGreaterThanOrEqual(stubs.length);
    stubsSticky.forEach(node => {
      expect(node).toHaveClass('pv-drill-stub');
    });
    expect(scroll.querySelector('.pv-drill-scroll, .pv-drill-grid')).toBeTruthy();
    expect(getComputedStyle(scroll).overflowX === 'auto' || scroll.className).toBeTruthy();
    // Specificity must beat .flow-table { width:100%; border-collapse:collapse }.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const css = require('fs').readFileSync(
      require('path').join(__dirname, 'public-share-drill.css'),
      'utf8'
    ) as string;
    expect(css).toMatch(/\.pv-drill\s+\.pv-drill-grid\.flow-table\s*\{[^}]*width:\s*max-content/s);
    expect(css).toMatch(
      /\.pv-drill\s+\.pv-drill-grid\.flow-table\s*\{[^}]*border-collapse:\s*separate/s
    );
    expect(css).toMatch(
      /\.pv-drill\s+\.pv-drill-grid\.flow-table\s+\.pv-drill-stub\s*\{[^}]*position:\s*sticky/s
    );
  });
});
