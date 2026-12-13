import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  ParticipantQualityScreen,
  qualityWhy,
  recountQualitySummary,
  type ParticipantQualityRow,
} from './participant-quality-screen';

const flowJson = jest.fn();
const flowFetch = jest.fn();

jest.mock('@/lib/flow-api', () => ({
  flowJson: (...args: unknown[]) => flowJson(...args),
  flowFetch: (...args: unknown[]) => flowFetch(...args),
}));

const sampleRows: ParticipantQualityRow[] = [
  {
    person_id: 'p-bot',
    respondent_id: 'R-088',
    label: 'Bot Pattern',
    source_kind: 'chatbot',
    source_label: 'Chatbot',
    flags: ['bot', 'low_effort'],
    reasons: ['Likely bot or copy-pasted answers', 'One-word or low-effort answers'],
    why: 'Likely bot or copy-pasted answers · One-word or low-effort answers',
    decision: 'review',
    evidence: [{ question: 'What stood out?', text: 'Good good yes yes.' }],
  },
  {
    person_id: 'p-ai',
    respondent_id: 'R-117',
    label: 'Paste LLM',
    source_kind: 'chatbot',
    source_label: 'Chatbot',
    flags: ['ai_written'],
    reasons: ['Likely AI-written answer'],
    why: 'Likely AI-written answer',
    decision: 'review',
    evidence: [
      {
        question: 'What stood out?',
        text: "In today's rapidly evolving consumer landscape…",
      },
    ],
  },
  {
    person_id: 'p-tx',
    respondent_id: 'P07',
    label: 'Transcript seven',
    source_kind: 'transcript',
    source_label: 'Transcript',
    flags: ['survey_contradiction'],
    reasons: ['Interview contradicts own survey answers'],
    decision: 'review',
  },
];

describe('ParticipantQualityScreen (M5 / TEN-306 C95)', () => {
  beforeEach(() => {
    flowJson.mockReset();
    flowFetch.mockReset();
    flowJson.mockImplementation(async (path: string, init?: { method?: string }) => {
      if (
        path.endsWith('/participant-quality') &&
        (!init || !init.method || init.method === 'GET')
      ) {
        return {
          rows: sampleRows,
          summary: {
            checked: 3,
            flagged: 3,
            review: 3,
            remove: 0,
            removed: 0,
            keep: 0,
            survey_linked: 1,
          },
          hint: 'Nothing is removed without a decision.',
        };
      }
      if (path.endsWith('/participant-quality/scan')) {
        return {
          rows: sampleRows,
          summary: {
            checked: 3,
            flagged: 3,
            review: 3,
            remove: 0,
            removed: 0,
            keep: 0,
            survey_linked: 1,
          },
        };
      }
      if (path.endsWith('/participant-quality/decisions')) {
        return { y: 2, interview_count: 2, updated: [] };
      }
      if (path.endsWith('/participant-quality/restore')) {
        return { y: 3, interview_count: 3, updated: [] };
      }
      return {};
    });
  });

  function readStat(label: string): string {
    const labelNode = screen
      .getAllByText(label)
      .find(node => node.classList.contains('pq-stat-label'));
    return labelNode?.parentElement?.textContent || '';
  }

  it('shows flagged people with reasons and Keep/Remove/Review', async () => {
    const onYChange = jest.fn();
    render(<ParticipantQualityScreen projectId="proj-1" onYChange={onYChange} />);

    await waitFor(() => {
      expect(screen.getByText('Participant quality')).toBeInTheDocument();
    });
    // Person column shows labels, not respondent codes (C-201 / R-088).
    expect(screen.getByText('Bot Pattern')).toBeInTheDocument();
    expect(screen.getByText('Paste LLM')).toBeInTheDocument();
    expect(screen.queryByText('R-088')).not.toBeInTheDocument();
    expect(screen.getByText(/Likely AI-written/)).toBeInTheDocument();
    expect(screen.getAllByText('Good good yes yes.').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByTestId('pq-row-p-bot'));
    const remove = await screen.findByTestId('pq-decision-remove-p-bot');
    fireEvent.click(remove);

    await waitFor(() => {
      expect(flowJson).toHaveBeenCalledWith(
        '/api/projects/proj-1/participant-quality/decisions',
        expect.objectContaining({ method: 'POST' })
      );
      expect(onYChange).toHaveBeenCalledWith(2);
    });
  });

  it('updates Removed and To review cards in place after Remove then Restore (QA 13 Dec)', async () => {
    // Three decision shapes: remove a review row, restore it, keep another — cards must
    // move without a page reload (Fails if: Removed stays 0 / To review stays stale).
    const onYChange = jest.fn();
    flowJson.mockImplementation(async (path: string, init?: { method?: string }) => {
      if (
        path.endsWith('/participant-quality') &&
        (!init || !init.method || init.method === 'GET')
      ) {
        return {
          rows: sampleRows,
          summary: {
            checked: 3,
            flagged: 3,
            review: 3,
            remove: 0,
            removed: 0,
            keep: 0,
            survey_linked: 1,
          },
        };
      }
      if (path.endsWith('/participant-quality/decisions')) {
        const body = JSON.parse(String(init && 'body' in init ? init.body : '{}'));
        const decision = body?.decisions?.[0]?.decision;
        if (decision === 'remove') {
          return {
            y: 2,
            interview_count: 2,
            summary: {
              checked: 3,
              flagged: 3,
              review: 2,
              remove: 0,
              removed: 1,
              keep: 0,
              survey_linked: 1,
            },
          };
        }
        if (decision === 'keep') {
          return {
            y: 3,
            interview_count: 3,
            summary: {
              checked: 3,
              flagged: 3,
              review: 1,
              remove: 0,
              removed: 1,
              keep: 1,
              survey_linked: 1,
            },
          };
        }
        return { y: 3, interview_count: 3 };
      }
      if (path.endsWith('/participant-quality/restore')) {
        return {
          y: 3,
          interview_count: 3,
          summary: {
            checked: 3,
            flagged: 3,
            review: 3,
            remove: 0,
            removed: 0,
            keep: 0,
            survey_linked: 1,
          },
        };
      }
      return {};
    });

    render(<ParticipantQualityScreen projectId="proj-1" onYChange={onYChange} />);
    await waitFor(() => expect(screen.getByText('Bot Pattern')).toBeInTheDocument());
    expect(readStat('To review')).toMatch(/To review\s*3/);
    expect(readStat('Removed')).toMatch(/Removed\s*0/);

    fireEvent.click(screen.getByTestId('pq-row-p-bot'));
    fireEvent.click(await screen.findByTestId('pq-decision-remove-p-bot'));
    await waitFor(() => {
      expect(onYChange).toHaveBeenCalledWith(2);
      expect(readStat('Removed')).toMatch(/Removed\s*1/);
      expect(readStat('To review')).toMatch(/To review\s*2/);
    });
    expect(screen.getByText('Restore')).toBeInTheDocument();
    expect(
      screen.getAllByText('Removed').some(node => node.classList.contains('pq-decision-status'))
    ).toBe(true);

    fireEvent.click(screen.getByText('Restore'));
    await waitFor(() => {
      expect(onYChange).toHaveBeenCalledWith(3);
      expect(readStat('Removed')).toMatch(/Removed\s*0/);
      expect(readStat('To review')).toMatch(/To review\s*3/);
    });

    // Second shape: Keep on another flagged person also recounts To review.
    fireEvent.click(screen.getByTestId('pq-row-p-ai'));
    fireEvent.click(await screen.findByTestId('pq-decision-remove-p-ai'));
    await waitFor(() => expect(readStat('Removed')).toMatch(/Removed\s*1/));
    fireEvent.click(screen.getByTestId('pq-row-p-tx'));
    fireEvent.click(await screen.findByTestId('pq-decision-keep-p-tx'));
    await waitFor(() => {
      expect(readStat('To review')).toMatch(/To review\s*1/);
      expect(readStat('Removed')).toMatch(/Removed\s*1/);
    });
  });

  it('re-checks all via the toolbar button', async () => {
    render(<ParticipantQualityScreen projectId="proj-1" />);
    await waitFor(() => expect(screen.getByTestId('pq-recheck')).toBeInTheDocument());
    fireEvent.click(screen.getByTestId('pq-recheck'));
    await waitFor(() => {
      expect(flowJson).toHaveBeenCalledWith(
        '/api/projects/proj-1/participant-quality/scan',
        expect.objectContaining({ method: 'POST' })
      );
    });
  });

  it('Re-check all replaces stale low-effort rows with the fresh scan', async () => {
    const staleRows = [
      {
        person_id: 'ok',
        label: 'Participant Ok',
        source_kind: 'chatbot',
        source_label: 'Chatbot',
        flags: ['low_effort'],
        reasons: ['One-word or low-effort answers'],
        decision: 'review',
      },
      {
        person_id: 'fine',
        label: 'Participant Fine',
        source_kind: 'chatbot',
        source_label: 'Chatbot',
        flags: ['low_effort'],
        reasons: ['One-word or low-effort answers'],
        decision: 'review',
      },
      {
        person_id: 'bot',
        label: 'Bot Pattern',
        source_kind: 'chatbot',
        source_label: 'Chatbot',
        flags: ['low_effort', 'bot'],
        reasons: ['One-word or low-effort answers', 'Likely bot or copy-pasted answers'],
        decision: 'review',
      },
      {
        person_id: 'paste',
        label: 'Paste LLM',
        source_kind: 'chatbot',
        source_label: 'Chatbot',
        flags: ['low_effort'],
        reasons: ['One-word or low-effort answers'],
        decision: 'review',
      },
    ];
    const freshRows = [
      {
        person_id: 'bot',
        respondent_id: 'C-203',
        label: 'Bot Pattern',
        source_kind: 'chatbot',
        source_label: 'Chatbot',
        flags: ['low_effort', 'bot'],
        reasons: ['One-word or low-effort answers', 'Likely bot or copy-pasted answers'],
        decision: 'review',
        evidence: [{ question: 'What stood out?', text: 'Good good good yes yes.' }],
      },
      {
        person_id: 'paste',
        respondent_id: 'C-204',
        label: 'Paste LLM',
        source_kind: 'chatbot',
        source_label: 'Chatbot',
        flags: ['ai_written', 'bot'],
        reasons: ['Likely AI-written answer', 'Likely bot or copy-pasted answers'],
        decision: 'review',
        evidence: [
          {
            question: 'What stood out?',
            text: "In today's rapidly evolving consumer landscape, it is imperative.",
          },
        ],
      },
    ];
    flowJson.mockImplementation(async (path: string, init?: { method?: string }) => {
      if (
        path.endsWith('/participant-quality') &&
        (!init || !init.method || init.method === 'GET')
      ) {
        return {
          rows: staleRows,
          summary: { checked: 4, flagged: 4, review: 4, survey_linked: 4 },
        };
      }
      if (path.endsWith('/participant-quality/scan')) {
        return {
          rows: freshRows,
          summary: { checked: 4, flagged: 2, review: 2, survey_linked: 4 },
          scanned_at: '2026-12-12T23:10:00Z',
        };
      }
      return {};
    });
    render(<ParticipantQualityScreen projectId="proj-1" />);
    await waitFor(() => expect(screen.getByText('Participant Ok')).toBeInTheDocument());
    fireEvent.click(screen.getByTestId('pq-recheck'));
    await waitFor(() => {
      expect(screen.queryByText('Participant Ok')).not.toBeInTheDocument();
      expect(screen.getByText('Paste LLM')).toBeInTheDocument();
      expect(screen.getByText(/Likely AI-written/)).toBeInTheDocument();
    });
    // Labels over respondent codes; evidence quotes the answer (QA 13 Dec).
    expect(screen.getAllByText('Bot Pattern').length).toBeGreaterThan(0);
    expect(screen.queryByText('C-203')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('pq-row-bot'));
    await waitFor(() => {
      expect(screen.getAllByText('Good good good yes yes.').length).toBeGreaterThan(0);
    });
    expect(
      screen.queryByText(/Open the transcript or chatbot answers to inspect/)
    ).not.toBeInTheDocument();
    const reviewLabel = screen
      .getAllByText('To review')
      .find(node => node.classList.contains('pq-stat-label'));
    expect(reviewLabel?.parentElement?.textContent).toMatch(/To review\s*2/);
  });

  it('qualityWhy joins reasons with a middle dot for three shapes', () => {
    const shapes: ParticipantQualityRow[] = [
      { person_id: 'a', why: 'Custom why line' },
      { person_id: 'b', reasons: ['One-word or low-effort answers', 'Off-topic answers'] },
      { person_id: 'c', reasons: [] },
    ];
    expect(qualityWhy(shapes[0]!)).toBe('Custom why line');
    expect(qualityWhy(shapes[1]!)).toContain('·');
    expect(qualityWhy(shapes[2]!)).toBe('No quality flags');
  });

  it('recountQualitySummary tracks remove / restore / keep across three shapes', () => {
    const base: ParticipantQualityRow[] = [
      { person_id: 'a', flags: ['bot'], decision: 'review' },
      { person_id: 'b', flags: ['ai_written'], decision: 'review' },
      { person_id: 'c', flags: ['low_effort'], decision: 'review' },
    ];
    expect(recountQualitySummary(base).review).toBe(3);
    expect(recountQualitySummary(base).removed).toBe(0);

    const afterRemove = base.map(row =>
      row.person_id === 'a' ? { ...row, decision: 'remove' as const, removed: true } : row
    );
    expect(recountQualitySummary(afterRemove).removed).toBe(1);
    expect(recountQualitySummary(afterRemove).review).toBe(2);

    const afterKeep = afterRemove.map(row =>
      row.person_id === 'b' ? { ...row, decision: 'keep' as const } : row
    );
    expect(recountQualitySummary(afterKeep)).toMatchObject({
      removed: 1,
      review: 1,
      keep: 1,
    });
  });

  it('shows Flagged in survey linked count from summary.survey_linked', async () => {
    flowJson.mockImplementation(async (path: string) => {
      if (path.endsWith('/participant-quality')) {
        return {
          rows: sampleRows,
          summary: {
            checked: 4,
            flagged: 2,
            review: 2,
            survey_linked: 4,
          },
        };
      }
      return {};
    });
    render(<ParticipantQualityScreen projectId="proj-1" />);
    await waitFor(() => {
      expect(screen.getByText('Flagged in survey')).toBeInTheDocument();
    });
    expect(screen.getByText('4 linked')).toBeInTheDocument();
  });

  it('shows To review count matching flagged rows awaiting a decision', async () => {
    render(<ParticipantQualityScreen projectId="proj-1" />);
    await waitFor(() => {
      expect(screen.getByText('Participant quality')).toBeInTheDocument();
    });
    const reviewLabel = screen
      .getAllByText('To review')
      .find(node => node.classList.contains('pq-stat-label'));
    expect(reviewLabel).toBeTruthy();
    expect(reviewLabel?.parentElement?.textContent).toMatch(/To review\s*3/);
    expect(screen.getByTestId('pq-row-p-bot')).toBeInTheDocument();
    expect(screen.getByTestId('pq-row-p-ai')).toBeInTheDocument();
    expect(screen.getByTestId('pq-row-p-tx')).toBeInTheDocument();
  });

  it('keeps Source as its own column when the person label is a long filename', async () => {
    const longName = 'p02_sam_name_line_very_long_transcript_filename.txt';
    flowJson.mockImplementation(async () => ({
      rows: [
        {
          person_id: 'long-1',
          label: longName,
          source_kind: 'transcript',
          source_label: 'Transcript',
          flags: ['off_topic'],
          reasons: ['Off-topic answers'],
          decision: 'review',
        },
      ],
      summary: { checked: 1, flagged: 1, review: 1, removed: 0, keep: 0 },
    }));
    const { container } = render(<ParticipantQualityScreen projectId="proj-1" />);
    await waitFor(() => expect(screen.getByTestId('pq-row-long-1')).toBeInTheDocument());
    const person = container.querySelector('.pq-row .pq-col-person') as HTMLElement;
    const source = screen.getByTestId('pq-source-long-1');
    expect(person).toHaveAttribute('title', longName);
    expect(person.className).toContain('pq-col-person');
    expect(source.textContent).toBe('Transcript');
    // Source cell is a sibling column, not concatenated into the person cell.
    expect(person.textContent).not.toContain('Transcript');
    expect(person.nextElementSibling).toBe(source);
  });
});
