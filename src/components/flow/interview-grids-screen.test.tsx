/**
 * @jest-environment jsdom
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  InterviewGridsScreen,
  cellStateLabel,
  citationsStayInSection,
  columnTypeLabel,
  gridSegmentEntries,
  isWarnCellState,
  overviewPercentsMatchPanel,
  peopleCountLabel,
  readableGridLabel,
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
    expect(columnTypeLabel({ id: 'c4', type: 'synthesis' })).toBe('Summary');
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
      if (String(url).includes('/cell-evidence')) {
        return {
          evidence: {
            claim: 'Selected cell · Overview × Main switching trigger',
            display: '4 of 7',
            survey_display: 'no survey question',
            survey_note: 'no survey question',
            passages: [],
            sig_tested: false,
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

describe('interview grids C43 chat', () => {
  beforeEach(() => {
    flowJsonMock.mockReset();
    flowFetchMock.mockReset();
  });

  it('sends ask, shows propose card, confirms add column and refreshes table', async () => {
    const overviewId = 'row_overview';
    let columns = [{ id: 'col_a', title: 'Topic A', type: 'yes_no' as const }];
    let history: Array<{ id: string; role: string; content: string }> = [];
    let pending: {
      action: string;
      summary: string;
      title: string;
      detail: string;
      confirm_label: string;
    } | null = null;

    flowJsonMock.mockImplementation(async (url: string, init?: RequestInit) => {
      const method = (init?.method || 'GET').toUpperCase();
      if (url.endsWith('/interview-grids') && method === 'GET') {
        return { grids: [{ id: 'g1', title: 'Switching drivers' }] };
      }
      if (url.endsWith('/interview-grids/g1') && method === 'GET') {
        return {
          view: {
            id: 'g1',
            title: 'Switching drivers',
            columns,
            rows: [
              {
                id: overviewId,
                kind: 'overview',
                label: 'Overview',
                people_count: 4,
                cells: columns.map(col => ({
                  column_id: col.id,
                  type: col.type,
                  display: col.id === 'col_a' ? 'Yes 3 · 75%' : '—',
                  n: 4,
                })),
              },
            ],
          },
        };
      }
      if (url.endsWith('/interview-grids/g1/chat') && method === 'GET') {
        return { history, pending_action: pending };
      }
      if (url.endsWith('/interview-grids/g1/chat') && method === 'POST') {
        const body = JSON.parse(String(init?.body || '{}')) as { message?: string };
        history = [
          ...history,
          { id: 'u1', role: 'user', content: body.message || '' },
          {
            id: 'a1',
            role: 'assistant',
            content: "I'll add a column Price objection. Confirm to apply.",
          },
        ];
        pending = {
          action: 'add_column',
          summary: "I'll add 1 column · uses 1 question",
          title: 'Price objection',
          detail: 'Category: Price · Queue · Taste',
          confirm_label: 'Add column',
        };
        return {
          kind: 'propose',
          reply: history[history.length - 1].content,
          pending_action: pending,
          history,
        };
      }
      if (url.endsWith('/interview-grids/g1/chat/confirm') && method === 'POST') {
        columns = [
          ...columns,
          { id: 'col_price', title: 'Price objection', type: 'category' as const },
        ];
        pending = null;
        history = [
          ...history,
          { id: 'a2', role: 'assistant', content: 'Added column Price objection.' },
        ];
        return {
          applied: true,
          pending_action: null,
          history,
          view: {
            id: 'g1',
            title: 'Switching drivers',
            columns,
            rows: [
              {
                id: overviewId,
                kind: 'overview',
                label: 'Overview',
                people_count: 4,
                cells: columns.map(col => ({
                  column_id: col.id,
                  type: col.type,
                  display: '—',
                  n: 4,
                })),
              },
            ],
          },
        };
      }
      return {};
    });

    render(<InterviewGridsScreen projectId="proj1" />);

    await waitFor(() => {
      expect(screen.getByTestId('interview-grids-chat')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId('interview-grids-tab-chat'));

    fireEvent.change(screen.getByTestId('interview-grids-chat-input'), {
      target: { value: 'add a column on price objections for each segment' },
    });
    fireEvent.click(screen.getByTestId('interview-grids-chat-send'));

    await waitFor(() => {
      expect(screen.getByTestId('interview-grids-chat-propose')).toBeInTheDocument();
    });
    expect(screen.getByTestId('interview-grids-chat-propose')).toHaveTextContent('Price objection');
    expect(screen.getByTestId('interview-grids-chat-history')).toHaveTextContent(
      'add a column on price objections'
    );

    fireEvent.click(screen.getByTestId('interview-grids-chat-confirm'));

    await waitFor(() => {
      expect(screen.queryByTestId('interview-grids-chat-propose')).not.toBeInTheDocument();
    });
    await waitFor(() => {
      expect(screen.getByTestId('interview-grids-table')).toHaveTextContent('Price objection');
    });
  });

  it.each([
    'Who is most frustrated on Topic A?',
    'Summarise Topic A across people',
    'What does the overview show for Topic A?',
  ])('posts varied ask wordings through the chat input: %s', async wording => {
    const posts: string[] = [];
    flowJsonMock.mockImplementation(async (url: string, init?: RequestInit) => {
      const method = (init?.method || 'GET').toUpperCase();
      if (url.endsWith('/interview-grids') && method === 'GET') {
        return { grids: [{ id: 'g1', title: 'Grid' }] };
      }
      if (url.endsWith('/interview-grids/g1') && method === 'GET') {
        return {
          view: {
            id: 'g1',
            columns: [{ id: 'col_a', title: 'Topic A', type: 'yes_no' }],
            rows: [
              {
                id: 'ov',
                kind: 'overview',
                label: 'Overview',
                people_count: 3,
                cells: [{ column_id: 'col_a', type: 'yes_no', display: 'Yes 2 · 67%', n: 3 }],
              },
            ],
          },
        };
      }
      if (url.endsWith('/chat') && method === 'GET') {
        return { history: [], pending_action: null };
      }
      if (url.includes('/chat') && method === 'POST') {
        const body = JSON.parse(String(init?.body || '{}')) as { message?: string };
        posts.push(body.message || '');
        return {
          kind: 'answer',
          reply: 'Topic A shows Yes 2 · 67% across the overview [3 people].',
          history: [
            { id: 'u', role: 'user', content: body.message || '' },
            {
              id: 'a',
              role: 'assistant',
              content: 'Topic A shows Yes 2 · 67% across the overview [3 people].',
            },
          ],
          pending_action: null,
          citations: [{ people_count: 3 }],
        };
      }
      return {};
    });

    render(<InterviewGridsScreen projectId="proj1" />);
    await waitFor(() => expect(screen.getByTestId('interview-grids-tab-chat')).toBeInTheDocument());
    fireEvent.click(screen.getByTestId('interview-grids-tab-chat'));
    await waitFor(() => expect(screen.getByTestId('interview-grids-chat-input')).toBeEnabled());
    fireEvent.change(screen.getByTestId('interview-grids-chat-input'), {
      target: { value: wording },
    });
    fireEvent.click(screen.getByTestId('interview-grids-chat-send'));
    await waitFor(() => expect(posts).toContain(wording));
    await waitFor(() => {
      expect(screen.getByTestId('interview-grids-chat-history')).toHaveTextContent('[3 people]');
    });
  });
});

describe('interview grids C45 section scope', () => {
  beforeEach(() => {
    flowJsonMock.mockReset();
    flowFetchMock.mockReset();
  });

  it('labels scoped columns with the section scope line', () => {
    expect(
      columnTypeLabel({
        id: 'q',
        type: 'quotes_only',
        section_filter: '2',
        scope_label: 'Limited to section 2 · Choice drivers',
      })
    ).toContain('Limited to section 2');
    expect(
      columnTypeLabel({
        id: 'syn',
        type: 'synthesis',
        scope_label: 'Limited to section 1 · Warm-up',
      })
    ).toContain('Warm-up');
  });

  it.each([
    [
      [
        { passage_id: 'a', section_id: 'q-2', text: 'In scope A' },
        { passage_id: 'b', section_id: 'q-2', text: 'In scope B' },
      ],
      'q-2',
      true,
    ],
    [
      [
        { passage_id: 'a', section_id: 'q-2', text: 'In scope' },
        { passage_id: 'x', section_id: 'q-1', text: 'Foreign' },
      ],
      'q-2',
      false,
    ],
    [[{ people_count: 3 }], 'q-2', false],
  ])('citationsStayInSection %#', (citations, sectionId, expected) => {
    expect(citationsStayInSection(citations, sectionId)).toBe(expected);
  });

  it('shows column scope and chat scope when the answer is section-limited', async () => {
    flowJsonMock.mockImplementation(async (url: string, init?: RequestInit) => {
      const method = (init?.method || 'GET').toUpperCase();
      if (url.endsWith('/interview-grids') && method === 'GET') {
        return { grids: [{ id: 'g1', title: 'Scoped grid' }] };
      }
      if (url.endsWith('/interview-grids/g1') && method === 'GET') {
        return {
          view: {
            id: 'g1',
            columns: [
              {
                id: 'quotes',
                title: 'Best quote',
                type: 'quotes_only',
                section_filter: '2',
                scope_label: 'Limited to section 2 · Choice drivers',
              },
            ],
            rows: [
              {
                id: 'ov',
                kind: 'overview',
                label: 'Overview',
                people_count: 2,
                cells: [
                  {
                    column_id: 'quotes',
                    type: 'quotes_only',
                    display: '2 quotes · section 2 only',
                    n: 2,
                    scope_label: 'Limited to section 2 · Choice drivers',
                    citations: [
                      {
                        passage_id: 'p1',
                        section_id: 'q-2-choice',
                        section_number: 2,
                        text: 'Pick for quiet',
                      },
                    ],
                  },
                ],
              },
            ],
          },
        };
      }
      if (url.endsWith('/chat') && method === 'GET') {
        return { history: [], pending_action: null };
      }
      if (url.includes('/chat') && method === 'POST') {
        return {
          kind: 'answer',
          reply: 'Limited to section 2 · Choice drivers. 2 passage(s) from Alex, Blair.',
          scope_label: 'Limited to section 2 · Choice drivers',
          history: [
            { id: 'u', role: 'user', content: 'What did people say in section 2?' },
            {
              id: 'a',
              role: 'assistant',
              content: 'Limited to section 2 · Choice drivers. 2 passage(s) from Alex, Blair.',
              scope_label: 'Limited to section 2 · Choice drivers',
              citations: [
                {
                  passage_id: 'p1',
                  section_id: 'q-2-choice',
                  section_number: 2,
                  text: 'Pick for quiet',
                },
              ],
            },
          ],
          citations: [
            {
              passage_id: 'p1',
              section_id: 'q-2-choice',
              section_number: 2,
              text: 'Pick for quiet',
            },
          ],
        };
      }
      return {};
    });

    render(<InterviewGridsScreen projectId="proj-c45" />);
    await waitFor(() => {
      expect(screen.getByTestId('interview-grids-column-scope')).toHaveTextContent(
        'Limited to section 2'
      );
    });
    fireEvent.click(screen.getByTestId('interview-grids-tab-chat'));
    fireEvent.change(screen.getByTestId('interview-grids-chat-input'), {
      target: { value: 'What did people say in section 2?' },
    });
    fireEvent.click(screen.getByTestId('interview-grids-chat-send'));
    await waitFor(() => {
      expect(screen.getByTestId('interview-grids-chat-scope')).toHaveTextContent(
        'Limited to section 2 · Choice drivers'
      );
    });
  });
});

describe('interview grids C84 extras', () => {
  beforeEach(() => {
    flowJsonMock.mockReset();
    flowFetchMock.mockReset();
  });

  it.each([
    ['failed', 'Failed · Retry'],
    ['not_computed', 'Not computed · Compute grid'],
    ['undetermined', 'Undetermined'],
  ])('cellStateLabel %#', (state, label) => {
    expect(cellStateLabel(state)).toBe(label);
    expect(isWarnCellState(state)).toBe(state === 'failed' || state === 'not_computed');
  });

  it('shows Compute grid, unfinished banner, open row panel, and cell states', async () => {
    flowJsonMock.mockImplementation(async (url: string, init?: RequestInit) => {
      const method = (init?.method || 'GET').toUpperCase();
      if (url.endsWith('/interview-grids') && method === 'GET') {
        return { grids: [{ id: 'g84', title: 'Concepts by age' }] };
      }
      if (url.endsWith('/interview-grids/g84') && method === 'GET') {
        return {
          view: {
            id: 'g84',
            title: 'Concepts by age',
            unfinished_count: 2,
            unfinished_ready: false,
            columns: [
              { id: 'yn', title: 'Prefers B', type: 'yes_no' },
              {
                id: 'cat',
                title: 'Main objection',
                type: 'category',
                labels: [{ label: 'Price' }],
              },
            ],
            rows: [
              {
                id: 'ov',
                kind: 'overview',
                label: 'Overview',
                people_count: 2,
                cells: [
                  { column_id: 'yn', type: 'yes_no', display: '1 of 2' },
                  {
                    column_id: 'cat',
                    type: 'category',
                    display: 'Not computed · Compute grid',
                    state: 'not_computed',
                  },
                ],
              },
              {
                id: 'r1',
                kind: 'participant',
                label: 'UK04',
                people_count: 1,
                people: [{ id: 'uk04', label: 'UK04' }],
                cells: [
                  {
                    column_id: 'yn',
                    type: 'yes_no',
                    display: 'Yes ✓ checked',
                    state: 'ok',
                    checked: true,
                  },
                  { column_id: 'cat', type: 'category', display: 'Price', state: 'ok' },
                ],
              },
              {
                id: 'r2',
                kind: 'participant',
                label: 'FR03',
                people_count: 1,
                people: [{ id: 'fr03', label: 'FR03' }],
                cells: [
                  {
                    column_id: 'yn',
                    type: 'yes_no',
                    display: 'Undetermined',
                    state: 'undetermined',
                  },
                  { column_id: 'cat', type: 'category', display: 'No label', state: 'no_label' },
                ],
              },
            ],
          },
        };
      }
      if (url.endsWith('/chat') && method === 'GET') {
        return { history: [], pending_action: null };
      }
      if (url.endsWith('/compute') && method === 'POST') {
        return {
          view: {
            id: 'g84',
            unfinished_count: 0,
            unfinished_ready: true,
            columns: [{ id: 'yn', title: 'Prefers B', type: 'yes_no' }],
            rows: [
              {
                id: 'ov',
                kind: 'overview',
                label: 'Overview',
                people_count: 2,
                cells: [{ column_id: 'yn', display: '2 of 2' }],
              },
            ],
          },
          computed_ids: ['fr03'],
        };
      }
      if (url.endsWith('/row-panel') && method === 'POST') {
        return {
          panel: {
            title: 'UK04 · every question',
            footnote:
              'Answers are saved. Asking again gives the same answer, checked cells stay checked, and a new interview adds only its own row.',
            questions: [
              { column_id: 'yn', title: 'Prefers B', display: 'Yes ✓ checked' },
              { column_id: 'cat', title: 'Main objection', display: 'Price' },
            ],
          },
        };
      }
      return {};
    });

    render(<InterviewGridsScreen projectId="proj-c84" />);
    await waitFor(() => {
      expect(screen.getByTestId('interview-grids-unfinished')).toHaveTextContent('2 unfinished');
    });
    expect(screen.getByTestId('interview-grids-cell-undetermined')).toHaveTextContent(
      'Undetermined'
    );
    expect(screen.getByTestId('interview-grids-compute')).toBeInTheDocument();

    fireEvent.click(screen.getAllByTestId('interview-grids-open-row')[0]);
    await waitFor(() => {
      expect(screen.getByTestId('interview-grids-row-panel')).toHaveTextContent(
        'UK04 · every question'
      );
      expect(screen.getByTestId('interview-grids-row-panel')).toHaveTextContent(
        'Answers are saved'
      );
    });

    fireEvent.click(screen.getByTestId('interview-grids-compute'));
    await waitFor(() => {
      expect(flowJsonMock).toHaveBeenCalledWith(
        '/api/projects/proj-c84/interview-grids/g84/compute',
        expect.objectContaining({ method: 'POST' })
      );
    });
    await waitFor(() => {
      expect(screen.queryByTestId('interview-grids-unfinished')).not.toBeInTheDocument();
    });
  });

  it('column menu can duplicate and paste labels', async () => {
    const posts: string[] = [];
    flowJsonMock.mockImplementation(async (url: string, init?: RequestInit) => {
      const method = (init?.method || 'GET').toUpperCase();
      if (method === 'POST') posts.push(url);
      if (url.endsWith('/interview-grids') && method === 'GET') {
        return { grids: [{ id: 'g84b', title: 'Labels grid' }] };
      }
      if (url.includes('/g84b') && method === 'GET' && !url.includes('/chat')) {
        return {
          view: {
            id: 'g84b',
            unfinished_count: 0,
            columns: [
              {
                id: 'cat',
                title: 'Main objection',
                type: 'category',
                labels: [{ label: 'Price' }],
              },
            ],
            rows: [
              {
                id: 'ov',
                kind: 'overview',
                label: 'Overview',
                people_count: 1,
                cells: [{ column_id: 'cat', type: 'category', display: 'Price 1' }],
              },
            ],
          },
        };
      }
      if (url.endsWith('/chat') && method === 'GET') return { history: [] };
      if (url.endsWith('/columns/op') || url.endsWith('/labels')) {
        return {
          view: {
            id: 'g84b',
            columns: [
              {
                id: 'cat',
                title: 'Main objection',
                type: 'category',
                labels: [{ label: 'Price' }],
              },
              { id: 'cat2', title: 'Main objection (copy)', type: 'category' },
            ],
            rows: [],
          },
        };
      }
      return {};
    });

    render(<InterviewGridsScreen projectId="proj-c84b" />);
    await waitFor(() => expect(screen.getByTestId('interview-grids-table')).toBeInTheDocument());
    fireEvent.click(screen.getByTestId('interview-grids-col-menu-cat'));
    expect(screen.getByTestId('interview-grids-col-menu')).toBeInTheDocument();
    fireEvent.change(screen.getByTestId('interview-grids-label-paste'), {
      target: { value: 'Price\nTrust\nEffort' },
    });
    fireEvent.click(screen.getByTestId('interview-grids-paste-labels'));
    await waitFor(() => expect(posts.some(u => u.endsWith('/labels'))).toBe(true));
  });
});

describe('interview grids C14 base', () => {
  beforeEach(() => {
    flowJsonMock.mockReset();
    flowFetchMock.mockReset();
  });

  it('shows x of y, survey beside, footnote, and Evidence passages on cell click', async () => {
    const overviewId = 'row_all';
    const youngId = 'row_young';
    flowJsonMock.mockImplementation(async (url: string, init?: RequestInit) => {
      const method = (init?.method || 'GET').toUpperCase();
      if (url.endsWith('/interview-grids') && method === 'GET') {
        return { grids: [{ id: 'g14', title: 'Switching' }] };
      }
      if (url.endsWith('/interview-grids/g14') && method === 'GET') {
        return {
          view: {
            id: 'g14',
            title: 'Switching',
            sig_tested: false,
            footnote:
              'Interview counts are people, not a sample. Shown beside the survey figure for the same segment, never sig-tested. Every count opens the passages behind it.',
            columns: [
              { id: 'trust', title: 'Mentions bill trust', type: 'yes_no' },
              { id: 'bill', title: 'Highest bill OK', type: 'number' },
            ],
            rows: [
              {
                id: overviewId,
                kind: 'overview',
                label: 'All',
                people_count: 12,
                cells: [
                  {
                    column_id: 'trust',
                    type: 'yes_no',
                    display: '7 of 12',
                    x: 7,
                    y: 12,
                    survey_display: 'no survey question',
                  },
                  {
                    column_id: 'bill',
                    type: 'number',
                    display: '£69 avg · n 12',
                    n: 12,
                    survey_display: 'no survey question',
                  },
                ],
              },
              {
                id: youngId,
                kind: 'segment',
                label: '18-34',
                people_count: 6,
                cells: [
                  {
                    column_id: 'trust',
                    type: 'yes_no',
                    display: '5 of 6',
                    x: 5,
                    y: 6,
                    survey_display: '83% · survey 33%',
                  },
                  {
                    column_id: 'bill',
                    type: 'number',
                    display: '£88 avg · n 6',
                    n: 6,
                    survey_display: 'no survey question',
                  },
                ],
              },
            ],
          },
        };
      }
      if (url.endsWith('/chat') && method === 'GET') return { history: [] };
      if (String(url).includes('/cell-panel')) {
        return { panel: { groups: [] } };
      }
      if (String(url).includes('/cell-evidence')) {
        return {
          evidence: {
            claim: 'Selected cell · 18-34 × Mentions bill trust',
            display: '5 of 6',
            summary: '5 of 6 interviews say it.',
            survey_note: 'Survey, same segment: 83% · survey 33%. Shown together, not tested.',
            passages: [
              {
                id: 'p1',
                person_label: 'Priya',
                text: 'Bills keep changing',
                start: '12:24',
                end: '12:41',
              },
              {
                id: 'p2',
                person_label: 'Callum',
                text: 'I do not trust the bill',
              },
            ],
            sig_tested: false,
          },
        };
      }
      return {};
    });

    render(<InterviewGridsScreen projectId="proj-c14" />);
    await waitFor(() => expect(screen.getByTestId('interview-grids-table')).toBeInTheDocument());
    expect(screen.getByTestId('interview-grids-footnote')).toHaveTextContent('never sig-tested');
    expect(screen.getAllByTestId('interview-grids-survey-beside')[0]).toHaveTextContent(
      'no survey question'
    );
    expect(screen.getByText('7 of 12')).toBeInTheDocument();
    expect(screen.getByText('5 of 6')).toBeInTheDocument();

    fireEvent.click(screen.getByText('5 of 6'));
    await waitFor(() => {
      expect(screen.getByTestId('interview-grids-evidence-summary')).toHaveTextContent('5 of 6');
    });
    expect(screen.getByTestId('interview-grids-evidence-survey')).toHaveTextContent('survey 33%');
    expect(screen.getAllByTestId('interview-grids-evidence-passage').length).toBe(2);
    expect(screen.getByTestId('interview-grids-evidence')).toHaveTextContent('Bills keep changing');
  });

  it.each([['Mentions reliability'], ['Flags price worry'], ['Notes delivery delay']])(
    'add column dialog accepts type and optional survey map (%s)',
    async title => {
      let columns: Array<Record<string, unknown>> = [
        { id: 'trust', title: 'Mentions bill trust', type: 'yes_no' },
      ];
      flowJsonMock.mockImplementation(async (url: string, init?: RequestInit) => {
        const method = (init?.method || 'GET').toUpperCase();
        if (url.endsWith('/interview-grids') && method === 'GET') {
          return { grids: [{ id: 'g14b', title: 'Grid' }] };
        }
        if (url.includes('/interview-grids/g14b') && method === 'GET') {
          return {
            view: {
              id: 'g14b',
              columns,
              rows: [
                {
                  id: 'r1',
                  kind: 'overview',
                  label: 'All',
                  cells: [{ column_id: 'trust', type: 'yes_no', display: '1 of 2' }],
                },
              ],
              footnote: 'never sig-tested',
            },
          };
        }
        if (url.endsWith('/chat') && method === 'GET') return { history: [] };
        if (url.includes('/interview-grids/g14b') && method === 'PATCH') {
          const body = JSON.parse(String(init?.body || '{}')) as {
            columns?: Array<Record<string, unknown>>;
          };
          columns = body.columns || columns;
          return {
            view: {
              id: 'g14b',
              columns,
              rows: [
                {
                  id: 'r1',
                  kind: 'overview',
                  label: 'All',
                  cells: (columns as Array<{ id: string; type?: string }>).map(col => ({
                    column_id: col.id,
                    type: col.type || 'yes_no',
                    display: '1 of 2',
                    survey_display: col.survey_question ? 'survey mapped' : 'no survey question',
                  })),
                },
              ],
              footnote: 'never sig-tested',
            },
          };
        }
        return {};
      });

      render(<InterviewGridsScreen projectId="proj-c14b" />);
      await waitFor(() =>
        expect(screen.getByTestId('interview-grids-add-column')).toBeInTheDocument()
      );
      fireEvent.click(screen.getByTestId('interview-grids-add-column'));
      expect(screen.getByTestId('interview-grids-add-column-dialog')).toBeInTheDocument();
      fireEvent.click(screen.getByTestId('interview-grids-add-type-number'));
      fireEvent.change(screen.getByTestId('interview-grids-add-column-title'), {
        target: { value: title },
      });
      fireEvent.change(screen.getByTestId('interview-grids-add-column-survey'), {
        target: { value: 'Q14 Max monthly price' },
      });
      fireEvent.click(screen.getByTestId('interview-grids-add-column-save'));
      await waitFor(() => {
        expect(columns.some(c => c.title === title)).toBe(true);
      });
      const added = columns.find(c => c.title === title) as {
        type?: string;
        survey_question?: { label?: string };
      };
      expect(added.type).toBe('number');
      expect(added.survey_question?.label).toBe('Q14 Max monthly price');
    }
  );

  it('New grid posts project interviews as All, segment, and participant rows', async () => {
    const posts: Array<{ url: string; body: Record<string, unknown> }> = [];
    flowJsonMock.mockImplementation(async (url: string, init?: RequestInit) => {
      const method = (init?.method || 'GET').toUpperCase();
      if (url.endsWith('/interview-grids') && method === 'GET') {
        return { grids: [] };
      }
      if (url.endsWith('/interviews') && method === 'GET') {
        return {
          interviews: [
            {
              id: 'iv-held-1',
              filename: 'held_one.txt',
              speakers: [
                {
                  role: 'participant',
                  name: 'Nia',
                  segments: { Shift: 'Days' },
                },
              ],
            },
            {
              id: 'iv-held-2',
              filename: 'held_two.txt',
              speakers: [
                {
                  role: 'participant',
                  name: 'Omar',
                  segments: { Shift: 'Nights' },
                },
              ],
            },
          ],
        };
      }
      if (url.endsWith('/interview-grids') && method === 'POST') {
        const body = JSON.parse(String(init?.body || '{}')) as Record<string, unknown>;
        posts.push({ url, body });
        return {
          grid: { id: 'g-new', title: 'Untitled grid' },
          view: {
            id: 'g-new',
            title: 'Untitled grid',
            columns: [],
            rows: [
              { id: 'ov', kind: 'overview', label: 'All', cells: [] },
              { id: 'd', kind: 'segment', label: 'Days', cells: [] },
              { id: 'n', kind: 'segment', label: 'Nights', cells: [] },
              { id: 'p1', kind: 'participant', label: 'Nia', cells: [] },
              { id: 'p2', kind: 'participant', label: 'Omar', cells: [] },
            ],
          },
        };
      }
      if (url.includes('/interview-grids/g-new') && method === 'GET') {
        return { view: { id: 'g-new', title: 'Untitled grid', columns: [], rows: [] } };
      }
      if (url.endsWith('/chat') && method === 'GET') {
        return { history: [], pending_action: null };
      }
      return {};
    });

    render(<InterviewGridsScreen projectId="proj-c14-new" />);
    fireEvent.click(await screen.findByRole('button', { name: 'New grid' }));
    await waitFor(() => {
      expect(posts).toHaveLength(1);
    });
    const body = posts[0].body;
    expect(body.participants).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'iv-held-1', label: 'Nia' }),
        expect.objectContaining({ id: 'iv-held-2', label: 'Omar' }),
      ])
    );
    const rows = body.rows as Array<{ kind?: string; label?: string }>;
    expect(rows.map(row => row.kind)).toEqual(
      expect.arrayContaining(['overview', 'segment', 'participant'])
    );
    expect(rows.filter(row => row.kind === 'participant').map(row => row.label)).toEqual([
      'Nia',
      'Omar',
    ]);
  });

  it('New grid posts the project discussion guide when the screen has no guide text', async () => {
    const posts: Array<Record<string, unknown>> = [];
    flowJsonMock.mockImplementation(async (url: string, init?: RequestInit) => {
      const method = (init?.method || 'GET').toUpperCase();
      if (url.endsWith('/interview-grids') && method === 'GET') {
        return { grids: [] };
      }
      if (url.endsWith('/interviews') && method === 'GET') {
        return { interviews: [] };
      }
      if (url.endsWith('/discussion-guide') && method === 'GET') {
        return {
          guide: {
            sections: [
              {
                index: 2,
                title: 'Choice drivers',
                questions: ['What would make you change provider?'],
              },
            ],
          },
        };
      }
      if (url.endsWith('/interview-grids') && method === 'POST') {
        posts.push(JSON.parse(String(init?.body || '{}')) as Record<string, unknown>);
        return {
          grid: { id: 'g-guide', title: 'Untitled grid' },
          view: { id: 'g-guide', title: 'Untitled grid', columns: [], rows: [] },
        };
      }
      if (url.includes('/interview-grids/g-guide')) {
        return { view: { id: 'g-guide', title: 'Untitled grid', columns: [], rows: [] } };
      }
      if (url.endsWith('/chat')) {
        return { history: [], pending_action: null };
      }
      return {};
    });

    render(<InterviewGridsScreen projectId="proj-guide-grid" />);
    fireEvent.click(await screen.findByRole('button', { name: 'New grid' }));
    await waitFor(() => {
      expect(posts).toHaveLength(1);
    });
    expect(String(posts[0].guide_text || '')).toContain('What would make you change provider?');
  });
});

describe('interview grids Muse layout', () => {
  beforeEach(() => {
    flowJsonMock.mockReset();
    flowFetchMock.mockReset();
  });

  it('says 1 person, keeps full count text, and skips UUID and weight segments', async () => {
    expect(peopleCountLabel(1)).toBe('1 person');
    expect(peopleCountLabel(12)).toBe('12 people');
    expect(
      readableGridLabel(
        ['Pick a respondent →', 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee', 'p02_session'],
        'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee'
      )
    ).toBe('p02_session');
    expect(
      gridSegmentEntries({
        'Age band': '18-34',
        'Design weight': '1.04',
        resp_id: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',
      })
    ).toEqual([['Age band', '18-34']]);

    flowJsonMock.mockImplementation(async (url: string, init?: RequestInit) => {
      const method = (init?.method || 'GET').toUpperCase();
      if (url.endsWith('/interview-grids') && method === 'GET') {
        return { grids: [{ id: 'g-muse', title: 'Muse grid' }] };
      }
      if (url.includes('/interview-grids/g-muse') && method === 'GET') {
        return {
          view: {
            id: 'g-muse',
            title: 'Muse grid',
            columns: [
              {
                id: 'cat',
                title: 'Main objection',
                type: 'category',
                labels: [{ label: 'Bill shock' }],
              },
            ],
            rows: [
              {
                id: 'ov',
                kind: 'overview',
                label: 'All',
                people_count: 12,
                cells: [
                  {
                    column_id: 'cat',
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
              {
                id: 'p1',
                kind: 'participant',
                label: 'Jordan Lee',
                people_count: 1,
                people: [{ id: 'p1', label: 'Jordan Lee' }],
                cells: [{ column_id: 'cat', type: 'category', display: 'Price' }],
              },
            ],
          },
        };
      }
      if (url.endsWith('/chat') && method === 'GET') return { history: [] };
      return {};
    });

    render(<InterviewGridsScreen projectId="proj-muse" />);
    await waitFor(() => expect(screen.getByTestId('interview-grids-table')).toBeInTheDocument());
    expect(screen.getByText('1 person')).toBeInTheDocument();
    expect(screen.queryByText('1 people')).not.toBeInTheDocument();
    expect(
      screen.getByText('Bill shock 4 (57.1%) · Price 2 (28.6%) · Moving 1 (14.3%)')
    ).toBeInTheDocument();
    expect(screen.getByTestId('interview-grids-chat')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Compute grid' })).toBeInTheDocument();
  });
});
