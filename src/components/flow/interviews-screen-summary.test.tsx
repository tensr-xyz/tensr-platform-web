/**
 * @jest-environment jsdom
 *
 * TEN-306 C19 check: transcript summary uses the uploaded discussion guide
 * (Details), never asks to add a guide when one is already on the project.
 */
import { render, screen, waitFor } from '@testing-library/react';
import { InterviewsScreen } from './interviews-screen';

const flowJson = jest.fn();
const flowFetch = jest.fn();

jest.mock('@/lib/flow-api', () => ({
  flowJson: (...args: unknown[]) => flowJson(...args),
  flowFetch: (...args: unknown[]) => flowFetch(...args),
}));

jest.mock('@/components/flow/add-interviews-dialog', () => ({
  AddInterviewsDialog: () => null,
}));

jest.mock('next/link', () => ({
  __esModule: true,
  default: ({ children, href }: { children: React.ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}));

jest.mock('next/navigation', () => ({
  useSearchParams: () => ({ get: () => null }),
}));

jest.mock('@/components/ui/select', () => ({
  ChoiceSelect: ({
    value,
    onValueChange,
    options,
    'aria-label': ariaLabel,
  }: {
    value: string;
    onValueChange: (value: string) => void;
    options: { value: string; label: string }[];
    'aria-label'?: string;
  }) => (
    <select
      aria-label={ariaLabel}
      value={value}
      onChange={event => onValueChange(event.target.value)}
    >
      {options.map(option => (
        <option key={option.value || 'all'} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  ),
}));

const LEAD = 'Walks every morning. Prefers quiet seats.';

function mockApis(opts: {
  guideSections?: { index: number; title: string; questions?: string[] }[] | null;
  summaryLead?: string;
}) {
  flowJson.mockImplementation(async (path: string, init?: { method?: string; body?: string }) => {
    const url = String(path);
    if (url.includes('/discussion-guide') && !init?.method) {
      if (!opts.guideSections) {
        return { guide: null, coverage: [], concepts: [] };
      }
      return {
        guide: {
          filename: 'guide.md',
          sections: opts.guideSections,
        },
        coverage: [],
        concepts: [],
      };
    }
    if (url.includes('/summary') && init?.method === 'POST') {
      const body = JSON.parse(String(init.body || '{}')) as { guide_text?: string };
      // Route must work even when the client sends an empty paste.
      expect(typeof body.guide_text).toBe('string');
      if (!opts.guideSections && !(body.guide_text || '').trim()) {
        return { summary: null, guide_missing: true };
      }
      return {
        guide_missing: false,
        summary: {
          label: 'Casey',
          lead: opts.summaryLead || LEAD,
          eyebrow: 'Casey · by guide section',
          section_count: (opts.guideSections || []).length || 3,
          guide_section_count: (opts.guideSections || []).length || 3,
          asked_count: 2,
          skipped_count: 1,
          sections: (
            opts.guideSections || [
              { index: 1, title: 'Warm-up' },
              { index: 2, title: 'Drivers' },
              { index: 3, title: 'Close' },
            ]
          ).map(section => ({
            id: `q-${section.index}`,
            number: section.index,
            title: section.title,
            summary: section.index === 3 ? 'Not asked. Interviewer skipped this section.' : LEAD,
            asked: section.index !== 3,
            passage_ids: [],
            qa_pairs: [],
          })),
        },
      };
    }
    if (url.includes('/interviews/') && url.includes('/passages')) {
      return { passages: [] };
    }
    if (url.includes('/interviews') && !url.includes('edge-states') && !url.includes('summary')) {
      return {
        interviews: [
          {
            id: 'iv-1',
            filename: 'casey.txt',
            display_label: 'Casey',
            passage_count: 2,
            passages_index: [],
          },
        ],
        themes: [],
        count_label: '1 of 1 interviews',
        y: 1,
        segment_values: { 'Age band': [] },
      };
    }
    if (url.includes('edge-states')) {
      return { heading: 'When things go wrong', edge_states: [] };
    }
    if (url.includes('interview-privacy')) {
      return { settings: {} };
    }
    if (url.includes('/markets')) {
      return { market_count: 0 };
    }
    if (url.includes('interview-grids') || url.includes('interview-content-report')) {
      return { grids: [], reports: [] };
    }
    if (url.includes('code-counts') || url.includes('uncoded') || url.includes('frame')) {
      return {};
    }
    return {};
  });
}

describe('InterviewsScreen summary with uploaded guide (TEN-306 C19)', () => {
  beforeEach(() => {
    flowJson.mockReset();
    flowFetch.mockReset();
  });

  it('shows the agent lead from the uploaded guide — never asks to add one', async () => {
    mockApis({
      guideSections: [
        { index: 1, title: 'Warm-up', questions: ['How do you start?'] },
        { index: 2, title: 'Choice drivers', questions: ['What matters?'] },
        { index: 3, title: 'Concept A', questions: ['Quiet seats?'] },
        { index: 4, title: 'Concept B', questions: ['Fast lane?'] },
        { index: 5, title: 'Close', questions: ['Anything else?'] },
      ],
      summaryLead: LEAD,
    });

    render(<InterviewsScreen projectId="proj-c19" />);

    await waitFor(() => expect(screen.getByTestId('interview-summary-lead')).toBeInTheDocument());
    expect(screen.getByTestId('interview-summary-lead').textContent).toContain(
      'Walks every morning'
    );
    expect(screen.queryByText(/Add a discussion guide to summarise this interview/i)).toBeNull();
    expect(screen.queryByTestId('interview-summary-lead-empty')).toBeNull();

    const summaryPosts = flowJson.mock.calls.filter(
      call => String(call[0]).includes('/summary') && call[1]?.method === 'POST'
    );
    expect(summaryPosts.length).toBeGreaterThan(0);
  });

  it('asks for a guide only when the project has none', async () => {
    mockApis({ guideSections: null });

    render(<InterviewsScreen projectId="proj-c19-empty" />);

    await waitFor(() =>
      expect(screen.getByTestId('interview-summary-lead-empty')).toBeInTheDocument()
    );
    expect(screen.getByTestId('interview-summary-lead-empty').textContent).toMatch(
      /Add a discussion guide/i
    );
  });

  it('loads a second guide shape (numbered titles) without asking for paste', async () => {
    mockApis({
      guideSections: [
        { index: 1, title: 'Start', questions: ['Intro?'] },
        { index: 2, title: 'Journey', questions: ['Steps?'] },
        { index: 3, title: 'Barriers', questions: ['What puts you off?'] },
      ],
      summaryLead: 'Noise is the deal-breaker.',
    });

    render(<InterviewsScreen projectId="proj-c19-b" />);

    await waitFor(() => expect(screen.getByTestId('interview-summary-lead')).toBeInTheDocument());
    expect(screen.getByText(/Noise is the deal-breaker/)).toBeInTheDocument();
    expect(screen.queryByText(/Add a discussion guide/i)).toBeNull();
  });
});
