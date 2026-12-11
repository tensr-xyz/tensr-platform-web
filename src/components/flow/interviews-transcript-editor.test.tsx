/**
 * @jest-environment jsdom
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  InterviewsTranscriptEditor,
  activePassageAt,
  formatPlayhead,
  parseClock,
} from './interviews-transcript-editor';

jest.mock('@/lib/flow-api', () => ({
  flowJson: jest.fn(),
}));

import { flowJson } from '@/lib/flow-api';

const mockedFlowJson = flowJson as jest.MockedFunction<typeof flowJson>;

const passages = [
  {
    passage_id: 'p1',
    speaker: 'Sarah · Researcher',
    start: '00:21:52',
    end: '00:22:16',
    text: 'And what happened the last time you switched?',
  },
  {
    passage_id: 'p2',
    speaker: 'Tom · Participant',
    start: '00:22:17',
    end: '00:22:48',
    text: 'I’d switch if it was simple. And the octopus app said something different.',
  },
  {
    passage_id: 'p3',
    speaker: 'Sarah · Researcher',
    start: '00:22:49',
    end: '00:23:01',
    text: 'Would a fixed price change that?',
  },
];

describe('TEN-302 C29 transcript editor (J11)', () => {
  beforeEach(() => {
    mockedFlowJson.mockReset();
    mockedFlowJson.mockImplementation(async (path: string, init?: RequestInit) => {
      if (String(path).endsWith('/editor') && (!init || !init.method || init.method === 'GET')) {
        return {
          codes: [
            { passage_id: 'p1', code: 'A', text_hash: 'h1' },
            { passage_id: 'p2', code: 'B', text_hash: 'h2' },
            { passage_id: 'p3', code: 'C', text_hash: 'h3' },
          ],
          highlights: [
            {
              id: 'hl1',
              passage_id: 'p2',
              quote: 'three weeks',
              note: 'use in the switching-pain slide',
              author: 'Sam',
            },
          ],
          scrub: {
            duration_seconds: 2284,
            segments: [
              {
                title: '1 Warm up',
                start_frac: 0,
                end_frac: 0.2,
                start_seconds: 0,
                passage_ids: ['p1'],
              },
              {
                title: '2 Bills',
                start_frac: 0.2,
                end_frac: 0.5,
                start_seconds: 1300,
                passage_ids: ['p2'],
              },
              {
                title: '3 Concepts',
                start_frac: 0.5,
                end_frac: 1,
                start_seconds: 1600,
                passage_ids: ['p3'],
              },
            ],
          },
          speakers: ['Sarah · Researcher', 'Tom · Participant'],
        };
      }
      if (String(path).endsWith('/edits') && init?.method === 'PATCH') {
        return {
          message: '1 passage text fixed · codes on edited passages re-checked, others untouched',
          rechecked_passage_ids: ['p2'],
          untouched_passage_ids: ['p1', 'p3'],
        };
      }
      if (String(path).endsWith('/highlights') && init?.method === 'POST') {
        return { highlight: { id: 'n1', quote: 'x', note: 'y' } };
      }
      return {};
    });
  });

  it('formats playhead clocks for three shapes', () => {
    expect(formatPlayhead(0)).toBe('0:00');
    expect(formatPlayhead(22 * 60 + 17)).toBe('22:17');
    expect(formatPlayhead(1 * 3600 + 5 * 60 + 4)).toBe('1:05:04');
    expect(parseClock('00:22:17')).toBe(22 * 60 + 17);
    expect(parseClock('22:17')).toBe(22 * 60 + 17);
  });

  it('jumps to the active speaker at the playhead', () => {
    const hit = activePassageAt(passages, 22 * 60 + 20);
    expect(hit?.passage_id).toBe('p2');
    expect(hit?.speaker).toContain('Tom');
  });

  it('shows scrub bar by guide section, hover play, and highlights', async () => {
    render(
      <InterviewsTranscriptEditor
        projectId="proj-1"
        interviewId="iv-1"
        title="P05 · Tom, 44"
        language="English"
        passages={passages}
      />
    );
    await waitFor(() => {
      expect(screen.getByTestId('tx-editor-scrub')).toBeInTheDocument();
    });
    expect(screen.getByText('1 Warm up')).toBeInTheDocument();
    expect(screen.getByText('2 Bills')).toBeInTheDocument();
    expect(screen.getByTestId('tx-editor-highlights')).toHaveTextContent(/switching-pain/);
    fireEvent.mouseEnter(screen.getByTestId('tx-turn-p2'));
    expect(screen.getByTestId('tx-turn-p2')).toHaveAttribute('data-active', 'true');
    expect(screen.getByTestId('tx-turn-p2')).toHaveTextContent(/▶ play/);
  });

  it('saves a text fix through the edits route and shows recheck copy', async () => {
    render(
      <InterviewsTranscriptEditor
        projectId="proj-1"
        interviewId="iv-1"
        title="Session"
        passages={passages}
      />
    );
    await waitFor(() => expect(screen.getByTestId('transcript-editor')).toBeInTheDocument());
    const area = screen.getByLabelText(/Passage text 00:22:17/);
    fireEvent.change(area, {
      target: {
        value: 'I’d switch if it was simple. And the Octopus app said something different.',
      },
    });
    expect(screen.getByTestId('tx-editor-save')).not.toBeDisabled();
    fireEvent.click(screen.getByTestId('tx-editor-save'));
    await waitFor(() => {
      expect(mockedFlowJson).toHaveBeenCalledWith(
        '/api/projects/proj-1/interviews/iv-1/edits',
        expect.objectContaining({ method: 'PATCH' })
      );
    });
    const call = mockedFlowJson.mock.calls.find(row => String(row[0]).endsWith('/edits'));
    const body = JSON.parse(String((call?.[1] as RequestInit)?.body || '{}'));
    expect(body.text_edits).toHaveLength(1);
    expect(body.text_edits[0].passage_id).toBe('p2');
    expect(body.text_edits[0].text).toContain('Octopus');
    await waitFor(() => {
      expect(screen.getByTestId('tx-editor-message')).toHaveTextContent(/others untouched/i);
    });
  });

  it('shows Speaking now chip that jumps to the active turn', async () => {
    render(
      <InterviewsTranscriptEditor
        projectId="proj-1"
        interviewId="iv-1"
        title="Session"
        passages={passages}
      />
    );
    await waitFor(() => expect(screen.getByTestId('tx-editor-scrub')).toBeInTheDocument());
    fireEvent.click(screen.getByTitle('2 Bills'));
    await waitFor(() => {
      expect(screen.getByTestId('tx-editor-active-speaker')).toHaveTextContent(/Tom/);
    });
    fireEvent.click(screen.getByTestId('tx-editor-active-speaker'));
    expect(screen.getByTestId('tx-turn-p2')).toHaveAttribute('data-active', 'true');
  });
});
