/**
 * @jest-environment jsdom
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  InterviewGridsScreen,
  columnTypeLabel,
  overviewPercentsMatchPanel,
  type CellPanel,
  type GridBreakdown,
} from './interview-grids-screen';

jest.mock('@/lib/flow-api', () => ({
  flowJson: jest.fn(),
  flowFetch: jest.fn(),
}));

import { flowFetch, flowJson } from '@/lib/flow-api';

const flowJsonMock = flowJson as jest.MockedFunction<typeof flowJson>;
const flowFetchMock = flowFetch as jest.MockedFunction<typeof flowFetch>;

describe('interview grids C42', () => {
  beforeEach(() => {
    flowJsonMock.mockReset();
    flowFetchMock.mockReset();
  });

  it('labels Category columns with one-label and criteria count', () => {
    expect(
      columnTypeLabel({
        id: 'c1',
        type: 'category',
        one_label_only: true,
        labels: [{ label: 'A' }, { label: 'B' }, { label: 'C' }, { label: 'D' }],
      })
    ).toContain('one label');
    expect(columnTypeLabel({ id: 'c2', type: 'yes_no' })).toBe('Yes / No');
    expect(columnTypeLabel({ id: 'c3', type: 'quotes_only', section_filter: '2' })).toContain(
      'section 2'
    );
  });

  it.each([
    [
      [
        { label: 'Shock', count: 4, percent: 57.1 },
        { label: 'Price', count: 2, percent: 28.6 },
        { label: 'Moving', count: 1, percent: 14.3 },
      ],
      {
        groups: [
          { label: 'Shock', count: 4, percent: 57.1 },
          { label: 'Price', count: 2, percent: 28.6 },
          { label: 'Moving', count: 1, percent: 14.3 },
        ],
      },
      true,
    ],
    [
      [{ label: 'A', count: 2, percent: 50 }],
      { groups: [{ label: 'A', count: 3, percent: 50 }] },
      false,
    ],
    [
      [
        { label: 'Trust', count: 3, percent: 60 },
        { label: 'Speed', count: 2, percent: 40 },
      ],
      {
        groups: [
          { label: 'Trust', count: 3, percent: 60 },
          { label: 'Speed', count: 2, percent: 40 },
        ],
      },
      true,
    ],
  ])('overview percents match panel helper %#', (breakdown, panel, expected) => {
    expect(overviewPercentsMatchPanel(breakdown as GridBreakdown[], panel as CellPanel)).toBe(
      expected
    );
  });

  it('opens Grids table, selects Category overview cell, shows matching people panel', async () => {
    const overviewId = 'row_overview';
    const colId = 'col_trigger';
    flowJsonMock.mockImplementation(async (url: string, init?: RequestInit) => {
      if (url.endsWith('/interview-grids') && !init) {
        return { grids: [{ id: 'g1', title: 'Switching drivers' }] };
      }
      if (url.endsWith('/interview-grids/g1') && !init) {
        return {
          view: {
            id: 'g1',
            title: 'Switching drivers',
            guide_columns: { suggested_count: 5, word_for_word_count: 3 },
            display: { show_percentages: true },
            columns: [
              {
                id: colId,
                title: 'Main switching trigger',
                type: 'category',
                one_label_only: true,
                labels: [
                  { label: 'Bill shock', criteria: 'Unexpected bill' },
                  { label: 'Price', criteria: 'Cost' },
                ],
              },
            ],
            rows: [
              {
                id: overviewId,
                kind: 'overview',
                label: 'Overview',
                people_count: 7,
                cells: [
                  {
                    column_id: colId,
                    type: 'category',
                    display: 'Bill shock 4 (57.1%) · Price 2 (28.6%) · Moving 1 (14.3%)',
                    breakdown: [
                      { label: 'Bill shock', count: 4, percent: 57.1 },
                      { label: 'Price', count: 2, percent: 28.6 },
                      { label: 'Moving', count: 1, percent: 14.3 },
                    ],
                  },
                ],
              },
            ],
          },
        };
      }
      if (String(url).includes('/cell-panel')) {
        return {
          panel: {
            row_id: overviewId,
            row_label: 'Overview',
            column_id: colId,
            column_title: 'Main switching trigger',
            type: 'category',
            n: 7,
            groups: [
              {
                label: 'Bill shock',
                count: 4,
                percent: 57.1,
                people: [
                  { id: '1', label: 'Priya' },
                  { id: '2', label: 'Dev' },
                  { id: '3', label: 'Kai' },
                  { id: '4', label: 'Alex' },
                ],
                criteria: 'Unexpected bill',
              },
              {
                label: 'Price',
                count: 2,
                percent: 28.6,
                people: [
                  { id: '5', label: 'Jess' },
                  { id: '6', label: 'Sam' },
                ],
              },
              {
                label: 'Moving',
                count: 1,
                percent: 14.3,
                people: [{ id: '7', label: 'Ola' }],
              },
            ],
            criteria_hint: 'Unexpected bill',
          },
        };
      }
      return {};
    });

    render(<InterviewGridsScreen projectId="proj1" />);

    await waitFor(() => {
      expect(screen.getByTestId('interview-grids-table')).toBeInTheDocument();
    });
    expect(screen.getByTestId('interview-grids-overview')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('interview-grids-overview-category'));

    await waitFor(() => {
      expect(screen.getByTestId('interview-grids-cell-panel')).toBeInTheDocument();
    });
    expect(screen.getByTestId('interview-grids-cell-panel')).toHaveTextContent('Bill shock');
    expect(screen.getByTestId('interview-grids-cell-panel')).toHaveTextContent(
      'Priya, Dev, Kai, Alex'
    );
    expect(screen.getByTestId('interview-grids-percents-match')).toHaveTextContent(
      'Overview percentages match these counts'
    );
  });
});
