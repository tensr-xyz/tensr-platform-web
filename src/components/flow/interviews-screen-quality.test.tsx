/**
 * @jest-environment jsdom
 *
 * TEN-306 C95: after Remove on Participant quality, the interview aside and y
 * refresh immediately (same entry path QA uses — not a helper).
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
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
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  ),
}));

const people = [
  { id: 'ok-1', filename: 'Participant Ok.txt', passage_count: 1, passages_index: [], codes: [] },
  { id: 'ok-2', filename: 'Participant Fine.txt', passage_count: 1, passages_index: [], codes: [] },
  { id: 'bot-1', filename: 'Bot Pattern.txt', passage_count: 1, passages_index: [], codes: [] },
  { id: 'ai-1', filename: 'Paste LLM.txt', passage_count: 1, passages_index: [], codes: [] },
];

describe('InterviewsScreen participant quality y refresh (C95)', () => {
  beforeEach(() => {
    flowJson.mockReset();
    flowFetch.mockReset();
  });

  it('reloads the interview list and y after Remove and Restore', async () => {
    let interviewY = 4;
    let listed = [...people];
    const removed = new Set<string>();
    const removedHas = (id: string) => removed.has(id);

    flowJson.mockImplementation(async (path: string, init?: { method?: string; body?: string }) => {
      const url = String(path);
      if (url.endsWith('/interviews') && (!init || !init.method || init.method === 'GET')) {
        return {
          interviews: listed,
          themes: [],
          count_label: `${listed.length} of 4 interviews`,
          interview_count: interviewY,
          y: interviewY,
        };
      }
      if (url.includes('/markets')) return { market_count: 0 };
      if (url.includes('/interview-privacy')) return { settings: {} };
      if (url.includes('/edge-states')) return { heading: '', edge_states: [] };
      if (url.includes('/passages')) {
        return { passages: [{ passage_id: 'p1', speaker: 'P', start: '0:01', text: 'hi' }] };
      }
      if (url.includes('/summary')) return { summary: null };
      if (
        url.endsWith('/participant-quality') &&
        (!init || !init.method || init.method === 'GET')
      ) {
        return {
          rows: [
            {
              person_id: 'bot-1',
              label: 'Bot Pattern',
              flags: ['bot'],
              reasons: ['Likely bot or copy-pasted answers'],
              decision: removedHas('bot-1') ? 'remove' : 'review',
              removed: removedHas('bot-1'),
              restorable: removedHas('bot-1'),
              evidence: [{ text: 'Good good yes.' }],
            },
            {
              person_id: 'ai-1',
              label: 'Paste LLM',
              flags: ['ai_written'],
              reasons: ['Likely AI-written answer'],
              decision: 'review',
              evidence: [{ text: 'In today rapidly evolving…' }],
            },
          ],
          summary: {
            checked: 4,
            flagged: 2,
            review: removedHas('bot-1') ? 1 : 2,
            removed: removedHas('bot-1') ? 1 : 0,
            survey_linked: 4,
          },
        };
      }
      if (url.endsWith('/participant-quality/decisions')) {
        const body = JSON.parse(String(init?.body || '{}'));
        const personId = body?.decisions?.[0]?.person_id as string;
        const decision = body?.decisions?.[0]?.decision as string;
        if (decision === 'remove') {
          removed.add(personId);
          interviewY = 3;
          listed = people.filter(row => row.id !== personId);
          return {
            y: 3,
            interview_count: 3,
            summary: { checked: 4, flagged: 2, review: 1, removed: 1, survey_linked: 4 },
          };
        }
        return { y: interviewY, summary: { removed: removed.size, review: 2 - removed.size } };
      }
      if (url.endsWith('/participant-quality/restore')) {
        const body = JSON.parse(String(init?.body || '{}'));
        const ids: string[] = body?.person_ids || [];
        for (const id of ids) removed.delete(id);
        interviewY = 4;
        listed = [...people];
        return {
          y: 4,
          interview_count: 4,
          summary: { checked: 4, flagged: 2, review: 2, removed: 0, survey_linked: 4 },
        };
      }
      return {};
    });

    render(<InterviewsScreen projectId="proj-q" />);
    await waitFor(() => {
      expect(screen.getByTestId('interview-grid-y')).toHaveTextContent('y = 4');
    });
    expect(screen.getAllByText(/Bot Pattern\.txt/).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByTestId('interviews-participant-quality-tab'));
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'Participant quality' })).toBeInTheDocument()
    );

    const interviewGetsBefore = flowJson.mock.calls.filter(
      ([path, init]) =>
        String(path).endsWith('/interviews') && (!init || !init.method || init.method === 'GET')
    ).length;

    fireEvent.click(screen.getByTestId('pq-row-bot-1'));
    fireEvent.click(await screen.findByTestId('pq-decision-remove-bot-1'));

    await waitFor(() => {
      const interviewGetsAfter = flowJson.mock.calls.filter(
        ([path, init]) =>
          String(path).endsWith('/interviews') && (!init || !init.method || init.method === 'GET')
      ).length;
      expect(interviewGetsAfter).toBeGreaterThan(interviewGetsBefore);
    });

    // Aside drops the removed person while still on the quality view
    // (quality table still shows the Bot Pattern label).
    await waitFor(() => {
      const asideNames = Array.from(document.querySelectorAll('.interviews-item-name')).map(
        node => node.textContent || ''
      );
      expect(asideNames.some(text => text.includes('Bot Pattern'))).toBe(false);
      expect(asideNames.length).toBe(3);
    });

    fireEvent.click(screen.getByRole('button', { name: 'Transcript' }));
    await waitFor(() => {
      expect(screen.getByTestId('interview-grid-y').textContent).toMatch(/y = 3/);
    });

    // Restore: quality → Restore → list and y return to 4.
    fireEvent.click(screen.getByTestId('interviews-participant-quality-tab'));
    await waitFor(() => expect(screen.getByText('Restore')).toBeInTheDocument());
    fireEvent.click(screen.getByText('Restore'));
    await waitFor(() => {
      const asideNames = Array.from(document.querySelectorAll('.interviews-item-name')).map(
        node => node.textContent || ''
      );
      expect(asideNames.some(text => text.includes('Bot Pattern'))).toBe(true);
      expect(asideNames.length).toBe(4);
    });
    fireEvent.click(screen.getByRole('button', { name: 'Transcript' }));
    await waitFor(() => {
      expect(screen.getByTestId('interview-grid-y').textContent).toMatch(/y = 4/);
    });
  });
});
