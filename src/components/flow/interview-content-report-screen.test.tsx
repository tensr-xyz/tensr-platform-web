/**
 * @jest-environment jsdom
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  InterviewContentReportScreen,
  subThemeLine,
  visiblePeople,
  type ReportPerson,
  type ReportSubTheme,
} from './interview-content-report-screen';

jest.mock('@/lib/flow-api', () => ({
  flowJson: jest.fn(),
  flowFetch: jest.fn(),
}));

jest.mock('@/lib/dataset-job', () => ({
  downloadStartedJob: jest.fn(async () => ({})),
}));

import { flowFetch, flowJson } from '@/lib/flow-api';
import { downloadStartedJob } from '@/lib/dataset-job';

const flowJsonMock = flowJson as jest.MockedFunction<typeof flowJson>;
const flowFetchMock = flowFetch as jest.MockedFunction<typeof flowFetch>;

const QUESTIONS = [
  {
    id: 'q-1-warm-up',
    number: 1,
    title: 'Warm-up',
    probes: ['How do you start?', 'What next?'],
    probe_count: 2,
    interview_count: 3,
    skipped_count: 0,
  },
  {
    id: 'q-2-choice',
    number: 2,
    title: 'Choice drivers',
    probes: ['What makes you pick?'],
    probe_count: 1,
    interview_count: 4,
    skipped_count: 1,
  },
  {
    id: 'q-3-close',
    number: 3,
    title: 'Close',
    probes: ['Anything else?'],
    probe_count: 1,
    interview_count: 2,
    skipped_count: 3,
  },
];

function pageFor(questionId: string, tab: 'overview' | 'quotes' = 'overview') {
  const question = QUESTIONS.find(row => row.id === questionId) || QUESTIONS[0]!;
  return {
    question_id: question.id,
    number: question.number,
    title: question.title,
    probes: question.probes,
    probe_count: question.probe_count,
    interview_count: question.interview_count,
    skipped_count: question.skipped_count,
    scope_label: `Only the parts of each interview where this was discussed · ${question.interview_count} interviews, ${question.skipped_count} skipped it`,
    themes:
      questionId === 'q-2-choice'
        ? [
            {
              label: 'Choice friction',
              people_count: 3,
              summary: 'Friction is about waiting and clarity.',
              sub_themes: [
                { label: 'Queue', people_count: 2 },
                { label: 'Clarity', people_count: 1 },
              ],
              people: [
                { id: 'a', label: 'Alex', segment: '18-34', segment_color: '#E3EEF9' },
                { id: 'b', label: 'Blair', segment: '18-34', segment_color: '#E3EEF9' },
                { id: 'c', label: 'Casey', segment: '35-54', segment_color: '#F6E7DA' },
              ],
            },
          ]
        : [],
    quotes:
      questionId === 'q-2-choice'
        ? [
            {
              text: 'The wait puts me off.',
              person_label: 'Alex',
              segment: '18-34',
              theme: 'Choice friction',
              checked: true,
            },
            {
              text: 'I leave if the line is long.',
              person_label: 'Casey',
              segment: '35-54',
              theme: 'Choice friction',
              checked: true,
            },
          ]
        : [],
    objectives: [{ id: 'o2', label: 'Map choice drivers' }],
    segment_legend: [
      { label: '18-34', color: '#E3EEF9' },
      { label: '35-54', color: '#F6E7DA' },
    ],
    tab,
    show_objectives: true,
  };
}

describe('interview content report C44', () => {
  beforeEach(() => {
    flowJsonMock.mockReset();
    flowFetchMock.mockReset();
  });

  it.each([
    [
      [
        { id: '1', label: 'A' },
        { id: '2', label: 'B' },
        { id: '3', label: 'C' },
      ],
      5,
      3,
      0,
    ],
    [
      [
        { id: '1', label: 'A' },
        { id: '2', label: 'B' },
        { id: '3', label: 'C' },
        { id: '4', label: 'D' },
        { id: '5', label: 'E' },
        { id: '6', label: 'F' },
        { id: '7', label: 'G' },
      ],
      5,
      5,
      2,
    ],
    [undefined, 5, 0, 0],
  ])('visiblePeople truncates %#', (people, limit, shown, overflow) => {
    const result = visiblePeople(people as ReportPerson[] | undefined, limit);
    expect(result.shown).toHaveLength(shown);
    expect(result.overflow).toBe(overflow);
  });

  it.each([
    [[{ label: 'Queue', people_count: 2 }], 'Queue · 2'],
    [
      [
        { label: 'Queue', people_count: 2 },
        { label: 'Clarity', people_count: 1 },
      ],
      'Queue · 2 · Clarity · 1',
    ],
    [[], ''],
  ])('subThemeLine formats %#', (subs, expected) => {
    expect(subThemeLine(subs as ReportSubTheme[])).toBe(expected);
  });

  it('opens Content report with every guide question and quotes tab', async () => {
    flowJsonMock.mockImplementation(async (url: string, init?: RequestInit) => {
      if (url.endsWith('/interview-content-report') && !init) {
        return { reports: [{ id: 'r1', title: 'Content analysis', question_count: 3 }] };
      }
      if (url.includes('/interview-content-report/r1')) {
        const params = new URL(url, 'http://local').searchParams;
        const questionId = params.get('question_id') || 'q-1-warm-up';
        const tab = (params.get('tab') as 'overview' | 'quotes') || 'overview';
        return {
          view: {
            id: 'r1',
            title: 'Content analysis',
            questions: QUESTIONS,
            question_count: 3,
            interview_count: 5,
            page: pageFor(questionId, tab),
          },
        };
      }
      return {};
    });

    render(<InterviewContentReportScreen projectId="proj1" guideText="## 1 Warm-up\nHi?" />);

    await waitFor(() => {
      expect(screen.getByTestId('interview-content-report-nav')).toBeInTheDocument();
    });
    expect(screen.getByTestId('interview-content-report-q-1')).toHaveTextContent('Warm-up');
    expect(screen.getByTestId('interview-content-report-q-2')).toHaveTextContent('Choice drivers');
    expect(screen.getByTestId('interview-content-report-q-3')).toHaveTextContent('Close');

    fireEvent.click(screen.getByTestId('interview-content-report-q-2'));
    await waitFor(() => {
      expect(screen.getByTestId('interview-content-report-theme-row')).toHaveTextContent(
        'Choice friction · 3'
      );
    });
    expect(screen.getByTestId('interview-content-report-objectives')).toHaveTextContent(
      'Map choice drivers'
    );
    expect(screen.getByText('Alex')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('interview-content-report-tab-quotes'));
    await waitFor(() => {
      expect(screen.getByTestId('interview-content-report-quotes-tab')).toHaveTextContent(
        'The wait puts me off.'
      );
    });
  });

  it('loads the project discussion guide when the screen is opened with no guide text', async () => {
    flowJsonMock.mockImplementation(async (url: string, init?: RequestInit) => {
      if (url.endsWith('/interview-content-report') && !init) {
        return { reports: [] };
      }
      if (url.endsWith('/discussion-guide') && !init) {
        return {
          guide: {
            sections: [
              {
                index: 1,
                title: 'Opening habits',
                questions: ['How do you start the day?'],
              },
            ],
          },
        };
      }
      return {};
    });

    render(<InterviewContentReportScreen projectId="proj-guide" />);

    await waitFor(() => {
      expect(
        (screen.getByTestId('interview-content-report-guide') as HTMLTextAreaElement).value
      ).toContain('How do you start the day?');
    });
    expect(screen.getByTestId('interview-content-report-create')).not.toBeDisabled();
  });

  it('creates a report when none exist and exports excel', async () => {
    let created = false;
    flowJsonMock.mockImplementation(async (url: string, init?: RequestInit) => {
      if (url.endsWith('/interview-content-report') && !init) {
        return { reports: created ? [{ id: 'r2', title: 'Content analysis' }] : [] };
      }
      if (url.endsWith('/interview-content-report') && init?.method === 'POST') {
        created = true;
        return {
          view: {
            id: 'r2',
            title: 'Content analysis',
            questions: QUESTIONS,
            question_count: 3,
            interview_count: 0,
            page: pageFor('q-1-warm-up'),
          },
        };
      }
      if (url.includes('/interview-content-report/r2')) {
        return {
          view: {
            id: 'r2',
            title: 'Content analysis',
            questions: QUESTIONS,
            question_count: 3,
            interview_count: 0,
            page: pageFor('q-1-warm-up'),
          },
        };
      }
      return {};
    });
    flowFetchMock.mockResolvedValue({
      blob: async () => new Blob(['PK'], { type: 'application/octet-stream' }),
    } as Response);

    render(
      <InterviewContentReportScreen
        projectId="proj2"
        guideText={'## 1 Warm-up\nStart?\n\n## 2 Choice\nPick?\n\n## 3 Close\nEnd?\n'}
      />
    );

    await waitFor(() => {
      expect(screen.getByTestId('interview-content-report-create')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId('interview-content-report-create'));
    await waitFor(() => {
      expect(screen.getByTestId('interview-content-report-nav')).toBeInTheDocument();
    });
    expect(screen.getAllByTestId(/interview-content-report-q-/)).toHaveLength(3);

    fireEvent.click(screen.getByTestId('interview-content-report-excel'));
    await waitFor(() => {
      expect(downloadStartedJob).toHaveBeenCalledWith(
        expect.stringContaining('/interview-content-report/r2/export.xlsx'),
        'content-analysis.xlsx',
        expect.objectContaining({ method: 'POST' })
      );
    });
  });
});

describe('interview content report C45 section scope', () => {
  beforeEach(() => {
    flowJsonMock.mockReset();
    flowFetchMock.mockReset();
  });

  it('shows the section scope line and keeps quotes on that page', async () => {
    flowJsonMock.mockImplementation(async (url: string, init?: RequestInit) => {
      if (url.endsWith('/interview-content-report') && !init) {
        return { reports: [{ id: 'r1', title: 'Content analysis', question_count: 3 }] };
      }
      if (url.includes('/interview-content-report/r1')) {
        const params = new URL(url, 'http://local').searchParams;
        const questionId = params.get('question_id') || 'q-2-choice';
        const tab = (params.get('tab') as 'overview' | 'quotes') || 'overview';
        const page = pageFor(questionId, tab);
        page.quotes = (page.quotes || []).map(quote => ({
          ...quote,
          section_id: 'q-2-choice',
          section_number: 2,
        }));
        return {
          view: {
            id: 'r1',
            title: 'Content analysis',
            questions: QUESTIONS,
            question_count: 3,
            interview_count: 5,
            page,
          },
        };
      }
      return {};
    });

    render(<InterviewContentReportScreen projectId="proj-c45" guideText="## 2 Choice\n?" />);
    await waitFor(() => {
      expect(screen.getByTestId('interview-content-report-nav')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId('interview-content-report-q-2'));
    await waitFor(() => {
      expect(
        screen.getByText(/Only the parts of each interview where this was discussed/)
      ).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId('interview-content-report-tab-quotes'));
    await waitFor(() => {
      expect(screen.getByTestId('interview-content-report-quotes-tab')).toHaveTextContent(
        'The wait puts me off.'
      );
    });
    expect(screen.queryByText(/Morning leak/i)).not.toBeInTheDocument();
  });
});
