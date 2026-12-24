/**
 * TEN-148: Interviews Coding history must list the coding run.
 * The transcript always highlights the first passage, which is often the
 * interviewer turn. Scoping history to that passage hid every assign row.
 */
import { readFileSync } from 'fs';
import { fireEvent, render, screen } from '@testing-library/react';
import { InterviewsScreen } from './interviews-screen';

const flowJson = jest.fn();
const flowFetch = jest.fn();

jest.mock('@/lib/flow-api', () => ({
  flowJson: (...args: unknown[]) => flowJson(...args),
  flowFetch: (...args: unknown[]) => flowFetch(...args),
}));

jest.mock('@/components/flow/add-interviews-dialog', () => ({
  AddInterviewsDialog: ({ open }: { open: boolean }) =>
    open ? <div data-testid="add-interviews-open">Add interviews</div> : null,
}));

jest.mock('next/link', () => ({
  __esModule: true,
  default: ({ children, href }: { children: React.ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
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

const LONG =
  'They remembered my order and the music stayed low, which is why I stayed long after the drink was finished and the queue outside had gone quiet.';

function mockInterview() {
  flowJson.mockImplementation(async (path: string) => {
    const url = String(path);
    if (url.includes('/coding-audit')) {
      if (url.includes('passage_id=')) return { entries: [] };
      return {
        entries: [
          {
            id: 'note-1',
            created_at: '2026-12-23T06:00:00Z',
            actor_kind: 'ai',
            actor_label: 'Coder · v1',
            action: 'note',
            what_changed: 'Coded 12 interviews with shared frame',
            effect: '19 codes on 39 passages',
          },
        ],
      };
    }
    if (url.includes('/passages')) {
      return {
        passages: [
          {
            passage_id: 'p-ask',
            speaker: 'Sarah',
            text: 'Tell me about the last visit.',
            start: '0:00',
          },
          {
            passage_id: 'p-answer',
            speaker: 'Sam',
            text: LONG,
            start: '0:12',
          },
        ],
      };
    }
    if (url.includes('/frame-versions')) {
      return { versions: [], locked: null, hint: 'Lock a frame first.' };
    }
    if (url.includes('/interview-code-counts')) {
      return { interview_count: 1, codes: [{ label: 'Atmosphere / seating', person_count: 1 }] };
    }
    if (url.includes('/edge-states')) {
      return { heading: 'When things go wrong', edge_states: [] };
    }
    return {
      interviews: [
        {
          id: 'iv-1',
          filename: 'p02_sam.txt',
          passage_count: 2,
          passages_index: [
            { passage_id: 'p-ask', speaker: 'Sarah', start: '0:00' },
            { passage_id: 'p-answer', speaker: 'Sam', start: '0:12' },
          ],
          codes: [{ passage_id: 'p-answer', code: 'Atmosphere / seating' }],
          speakers: [
            { id: 'v1', name: 'Sarah', role: 'interviewer' },
            { id: 'v2', name: 'Sam', role: 'participant' },
          ],
        },
      ],
      themes: ['Atmosphere / seating'],
      count_label: '1 of 1 interviews',
      segment_values: { 'Age band': [] },
    };
  });
}

describe('Interviews Coding history (TEN-148)', () => {
  beforeEach(() => {
    flowJson.mockReset();
    flowFetch.mockReset();
    mockInterview();
  });

  it('lists the coding run instead of the empty first passage', async () => {
    render(<InterviewsScreen projectId="proj-history" />);
    expect(await screen.findByText(LONG)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Coding history' }));

    expect(await screen.findByText('Coded 12 interviews with shared frame')).toBeInTheDocument();
    expect(screen.queryByText(/No code changes on this passage yet/i)).toBeNull();
    const auditCalls = flowJson.mock.calls
      .map(call => String(call[0]))
      .filter(path => path.includes('/coding-audit'));
    expect(auditCalls.some(path => path.includes('passage_id='))).toBe(false);
  });

  it('shows the full passage text', async () => {
    render(<InterviewsScreen projectId="proj-history" />);
    const quote = await screen.findByText(LONG);
    expect(quote.textContent).toBe(LONG);
    const css = readFileSync('src/app/flow/flow.css', 'utf8');
    expect(css).toMatch(/\.interviews-quote > span:first-child \{[^}]*overflow-wrap:\s*anywhere/s);
  });
});
