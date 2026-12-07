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
    render(<PublicShareDrill book={book()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Aware · Scotland' }));
    const dialog = screen.getByLabelText('Number trace');
    expect(within(dialog).getByText('42%')).toBeInTheDocument();
    expect(within(dialog).getByText('Aware · Scotland')).toBeInTheDocument();
    expect(within(dialog).getByText('Respondents')).toBeInTheDocument();
    expect(within(dialog).getByText(/1,012 of 2,406/)).toBeInTheDocument();
    expect(within(dialog).getByText(/Design weight/)).toBeInTheDocument();
    expect(within(dialog).getByText(/Higher than North East/)).toBeInTheDocument();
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
    expect(within(dialog).getByText('55%')).toBeInTheDocument();
    expect(within(dialog).getByText('Unweighted')).toBeInTheDocument();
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
});
