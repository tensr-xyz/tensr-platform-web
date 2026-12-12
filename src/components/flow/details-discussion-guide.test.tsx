/**
 * @jest-environment jsdom
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { DetailsDiscussionGuide, conceptAlsoLine, coverageTone } from './details-discussion-guide';

jest.mock('@/lib/flow-api', () => {
  const actual = jest.requireActual('@/lib/flow-api') as typeof import('@/lib/flow-api');
  return {
    ...actual,
    flowJson: jest.fn(),
    flowFetch: jest.fn(),
  };
});

import { flowFetch, flowJson } from '@/lib/flow-api';

const flowJsonMock = flowJson as jest.MockedFunction<typeof flowJson>;
const flowFetchMock = flowFetch as jest.MockedFunction<typeof flowFetch>;

describe('TEN-302 C7 details discussion guide (Q3)', () => {
  beforeEach(() => {
    flowJsonMock.mockReset();
    flowFetchMock.mockReset();
  });

  it('marks skipped coverage as warn tone', () => {
    expect(coverageTone('skipped in 2 interviews')).toBe('warn');
    expect(coverageTone('covered in 12 of 12')).toBe('ok');
    expect(coverageTone('covered in 11 of 12')).toBe('ok');
  });

  it('formats concept synonyms for the reader', () => {
    expect(conceptAlsoLine({ synonyms: ['the calm one', 'quiet booth'] })).toBe(
      'Also: "the calm one", "quiet booth"'
    );
    expect(conceptAlsoLine({ synonyms: [] })).toBe('');
  });

  it('renders five sections with skipped-in-2 warn on section 3', async () => {
    flowJsonMock.mockResolvedValue({
      guide: {
        filename: 'Guide_v3.docx',
        sections: [
          { id: 's1', index: 1, title: 'Warm up', questions: ['a'] },
          { id: 's2', index: 2, title: 'Switch', questions: ['b', 'c'] },
          { id: 's3', index: 3, title: 'Reactions to the three tariff concepts' },
          { id: 's4', index: 4, title: 'Price' },
          { id: 's5', index: 5, title: 'Wrap up' },
        ],
        concepts: [
          { id: 'c1', name: 'A · Fixed & Clear', synonyms: ['the fixed one', 'concept A'] },
          { id: 'c2', name: 'B · Track It', synonyms: ['the app one'] },
          { id: 'c3', name: 'C · Green Saver', synonyms: ['the green one'] },
        ],
      },
      coverage: [
        { index: 1, coverage_label: 'covered in 12 of 12' },
        { index: 2, coverage_label: 'covered in 12 of 12' },
        { index: 3, coverage_label: 'skipped in 2 interviews', skipped_count: 2 },
        { index: 4, coverage_label: 'covered in 11 of 12' },
        { index: 5, coverage_label: 'covered in 12 of 12' },
      ],
    });

    render(<DetailsDiscussionGuide projectId="proj-1" />);

    await waitFor(() => {
      expect(screen.getByText(/Discussion guide · 5 sections/)).toBeInTheDocument();
    });
    expect(screen.getByTestId('guide-section-3')).toHaveTextContent('skipped in 2 interviews');
    expect(
      screen.getByTestId('guide-section-3').querySelector('[data-tone="warn"]')
    ).not.toBeNull();
    expect(screen.getAllByTestId('guide-concept')).toHaveLength(3);
    expect(screen.getByText(/Also: "the fixed one"/)).toBeInTheDocument();
  });

  it('uploads a guide file through the Details control', async () => {
    flowJsonMock.mockResolvedValue({ guide: null, coverage: [], concepts: [] });
    flowFetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        guide: {
          filename: 'new_guide.md',
          sections: [
            { id: 's1', index: 1, title: 'Warm-up' },
            { id: 's2', index: 2, title: 'Drivers' },
            { id: 's3', index: 3, title: 'Concept Alpha' },
            { id: 's4', index: 4, title: 'Concept Beta' },
            { id: 's5', index: 5, title: 'Close' },
          ],
          concepts: [
            {
              id: 'c1',
              name: 'Concept Alpha',
              synonyms: ['calm seating'],
              description: 'Quiet offer',
            },
            { id: 'c2', name: 'Concept Beta', synonyms: ['speed lane'], description: 'Fast offer' },
          ],
        },
        concepts: [
          {
            id: 'c1',
            name: 'Concept Alpha',
            synonyms: ['calm seating'],
            description: 'Quiet offer',
          },
          { id: 'c2', name: 'Concept Beta', synonyms: ['speed lane'], description: 'Fast offer' },
        ],
        coverage: [
          { index: 1, coverage_label: 'no interviews yet' },
          { index: 2, coverage_label: 'no interviews yet' },
          { index: 3, coverage_label: 'skipped in 2 interviews' },
          { index: 4, coverage_label: 'no interviews yet' },
          { index: 5, coverage_label: 'no interviews yet' },
        ],
      }),
    } as Response);

    render(<DetailsDiscussionGuide projectId="proj-1" />);
    await waitFor(() => expect(screen.getByLabelText('Discussion guide file')).toBeInTheDocument());

    const file = new File(['# Guide\n## Section 3: Concept Alpha\nHi'], 'new_guide.md', {
      type: 'text/markdown',
    });
    fireEvent.change(screen.getByLabelText('Discussion guide file'), {
      target: { files: [file] },
    });

    await waitFor(() => {
      expect(flowFetchMock).toHaveBeenCalled();
      expect(screen.getByText(/new_guide.md/)).toBeInTheDocument();
      // Concepts tested fills from Concept/Offer section titles (API), not empty copy.
      const cards = screen.getAllByTestId('guide-concept');
      expect(cards).toHaveLength(2);
      expect(cards[0]).toHaveTextContent('Concept Alpha');
      expect(cards[1]).toHaveTextContent('Concept Beta');
      expect(screen.getByText(/skipped in 2 interviews/)).toBeInTheDocument();
    });
  });

  it('shows a plain sentence when guide upload returns FastAPI JSON', async () => {
    flowJsonMock.mockResolvedValue({ guide: null, coverage: [], concepts: [] });
    flowFetchMock.mockResolvedValue({
      ok: false,
      status: 404,
      statusText: 'Not Found',
      text: async () => '{"detail":"Not Found"}',
    } as Response);

    render(<DetailsDiscussionGuide projectId="proj-1" />);
    await waitFor(() => expect(screen.getByLabelText('Discussion guide file')).toBeInTheDocument());

    const file = new File(['# Guide'], 'guide.md', { type: 'text/markdown' });
    fireEvent.change(screen.getByLabelText('Discussion guide file'), {
      target: { files: [file] },
    });

    await waitFor(() => {
      expect(screen.getByText('Not Found')).toBeInTheDocument();
    });
    expect(screen.queryByText(/\{"detail"/)).not.toBeInTheDocument();
  });

  it('edits a concept name and synonyms via PATCH', async () => {
    flowJsonMock
      .mockResolvedValueOnce({
        guide: {
          filename: 'g.md',
          sections: [{ id: 's1', index: 1, title: 'One' }],
          concepts: [{ id: 'c1', name: 'Calm seating', synonyms: ['the calm one'] }],
        },
        coverage: [{ index: 1, coverage_label: 'covered in 1 of 1' }],
      })
      .mockResolvedValueOnce({
        guide: {
          filename: 'g.md',
          sections: [{ id: 's1', index: 1, title: 'One' }],
          concepts: [{ id: 'c1', name: 'Calm booth', synonyms: ['quiet booth'] }],
        },
        coverage: [{ index: 1, coverage_label: 'covered in 1 of 1' }],
      });

    render(<DetailsDiscussionGuide projectId="proj-1" />);
    await waitFor(() => expect(screen.getByText('Calm seating')).toBeInTheDocument());
    fireEvent.click(screen.getByText('Edit'));
    fireEvent.change(screen.getByLabelText('Concept name'), {
      target: { value: 'Calm booth' },
    });
    fireEvent.change(screen.getByLabelText('Concept synonyms'), {
      target: { value: 'quiet booth' },
    });
    fireEvent.click(screen.getByText('Save'));
    await waitFor(() => {
      expect(flowJsonMock).toHaveBeenCalledWith(
        '/api/projects/proj-1/discussion-guide',
        expect.objectContaining({ method: 'PATCH' })
      );
      expect(screen.getByText('Calm booth')).toBeInTheDocument();
    });
  });
});
