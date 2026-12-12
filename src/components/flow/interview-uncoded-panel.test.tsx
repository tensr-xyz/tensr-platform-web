import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { InterviewUncodedPanel } from './interview-uncoded-panel';

const flowJson = jest.fn();

jest.mock('@/lib/flow-api', () => ({
  flowJson: (...args: unknown[]) => flowJson(...args),
}));

describe('InterviewUncodedPanel (I7 / TEN-303 C10)', () => {
  beforeEach(() => {
    flowJson.mockReset();
  });

  it('shows uncoded percent and suggested codes from the API', async () => {
    flowJson.mockResolvedValue({
      interview_count: 12,
      uncoded_percent: 9,
      uncoded_summary: '9% of talk · 38 passages',
      note: 'Nothing is dropped.',
      suggestions: [
        {
          label: 'Moving house',
          keywords: ['moving', 'house'],
          person_count: 5,
          passage_count: 9,
          summary: '5 people · 9 passages',
          sample_quote: "We're moving in spring anyway.",
        },
        {
          label: 'Landlord pays bills',
          keywords: ['landlord', 'bills'],
          person_count: 3,
          passage_count: 4,
          summary: '3 people · 4 passages',
        },
      ],
      uncoded_in_interview: [{ passage_id: 'p1', label: '13:09 · moving in spring' }],
    });

    render(<InterviewUncodedPanel projectId="proj-1" sourceId="iv-7" />);

    await waitFor(() => {
      expect(screen.getByTestId('interview-uncoded-percent')).toHaveTextContent(
        '9% of talk · 38 passages'
      );
    });
    expect(screen.getByText('Moving house')).toBeInTheDocument();
    expect(screen.getByText('Landlord pays bills')).toBeInTheDocument();
    expect(screen.getByText(/13:09 · moving in spring/i)).toBeInTheDocument();
    expect(flowJson).toHaveBeenCalledWith('/api/projects/proj-1/interview-uncoded?source_id=iv-7');
  });

  it('Add to frame posts the suggestion and refreshes', async () => {
    flowJson
      .mockResolvedValueOnce({
        interview_count: 3,
        uncoded_summary: '12% of talk · 4 passages',
        suggestions: [
          {
            label: 'Moving house',
            keywords: ['moving', 'house'],
            sample_quote: 'moving soon',
            summary: '3 people · 4 passages',
          },
        ],
        uncoded_in_interview: [],
      })
      .mockResolvedValueOnce({
        ok: true,
        affected_passage_count: 2,
        label: 'Moving house',
      })
      .mockResolvedValueOnce({
        interview_count: 3,
        uncoded_summary: '4% of talk · 1 passages',
        suggestions: [],
        uncoded_in_interview: [],
      });

    const onChanged = jest.fn();
    render(<InterviewUncodedPanel projectId="proj-9" sourceId="iv-1" onChanged={onChanged} />);

    await waitFor(() => {
      expect(screen.getByText('Moving house')).toBeInTheDocument();
    });

    const add = screen.getByRole('button', { name: /Add to frame/i });
    fireEvent.pointerDown(add);
    fireEvent.click(add);

    await waitFor(() => {
      expect(onChanged).toHaveBeenCalled();
    });
    expect(flowJson).toHaveBeenCalledWith(
      '/api/projects/proj-9/interview-uncoded/add-suggestion',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          label: 'Moving house',
          keywords: ['moving', 'house'],
          sample_quote: 'moving soon',
          source_id: 'iv-1',
        }),
      })
    );
  });

  it('Skip hides a suggestion without calling add', async () => {
    flowJson.mockResolvedValue({
      interview_count: 2,
      uncoded_summary: '5% of talk · 2 passages',
      suggestions: [{ label: 'Temporary theme', keywords: ['temporary'] }],
    });

    render(<InterviewUncodedPanel projectId="proj-skip" />);
    await waitFor(() => {
      expect(screen.getByText('Temporary theme')).toBeInTheDocument();
    });
    fireEvent.pointerDown(screen.getByRole('button', { name: /^Skip$/i }));
    fireEvent.click(screen.getByRole('button', { name: /^Skip$/i }));
    expect(screen.queryByText('Temporary theme')).not.toBeInTheDocument();
    expect(flowJson).toHaveBeenCalledTimes(1);
  });

  it('Code → jumps to the uncoded passage', async () => {
    flowJson.mockResolvedValue({
      interview_count: 1,
      uncoded_summary: '8% of talk · 1 passages',
      suggestions: [],
      uncoded_in_interview: [{ passage_id: 'pass-9', label: '01:02 · unrelated' }],
    });
    const onJump = jest.fn();
    render(<InterviewUncodedPanel projectId="proj-j" sourceId="iv" onJumpToPassage={onJump} />);
    await waitFor(() => {
      expect(screen.getByText(/01:02 · unrelated/i)).toBeInTheDocument();
    });
    fireEvent.pointerDown(screen.getByRole('button', { name: /Code →/i }));
    fireEvent.click(screen.getByRole('button', { name: /Code →/i }));
    expect(onJump).toHaveBeenCalledWith('pass-9');
  });
});
