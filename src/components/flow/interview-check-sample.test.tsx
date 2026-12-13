import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { InterviewCheckSample } from './interview-check-sample';

const flowJson = jest.fn();

jest.mock('@/lib/flow-api', () => ({
  flowJson: (...args: unknown[]) => flowJson(...args),
}));

describe('InterviewCheckSample (I8 / TEN-303 C11)', () => {
  beforeEach(() => {
    flowJson.mockReset();
  });

  it('draws a sample and shows kappa after Agree', async () => {
    flowJson
      .mockResolvedValueOnce({
        sample_id: 's10-2',
        sample_size: 2,
        note: 'Random 10% of coded passages · drawn across all 12 interviews',
        passages: [
          {
            passage_key: 'iv1:p1',
            source_id: 'iv1',
            passage_id: 'p1',
            interview_label: 'P05 · Tom',
            text: 'I would switch if billing was simple.',
            start: '22:17',
            ai_codes: ['Switching hassle', 'Bill trust'],
            confidence: 0.62,
          },
          {
            passage_key: 'iv2:p2',
            source_id: 'iv2',
            passage_id: 'p2',
            interview_label: 'P09',
            text: 'Price felt high.',
            ai_codes: ['Price'],
            confidence: 0.9,
          },
        ],
      })
      .mockResolvedValueOnce({
        ok: true,
        sample_id: 's10-2',
        checked_count: 1,
        sample_size: 2,
        kappa: 1,
        exact_match_pct: 100,
        band: 'Above 0.8, good enough to report',
        by_code: [{ label: 'Bill trust', kappa: 1 }],
      });

    render(<InterviewCheckSample projectId="proj-1" open />);

    await waitFor(() => {
      expect(screen.getByTestId('interview-check-card')).toHaveTextContent(/switch if billing/i);
    });
    expect(screen.getByText(/Check the coding/i)).toBeInTheDocument();
    expect(flowJson).toHaveBeenCalledWith(
      '/api/projects/proj-1/interview-check-sample',
      expect.objectContaining({ method: 'POST' })
    );

    fireEvent.click(screen.getByTestId('interview-check-agree'));

    await waitFor(() => {
      expect(screen.getByTestId('interview-check-kappa')).toHaveTextContent('κ 1.00');
    });
    expect(screen.getByText(/100% exact match/i)).toBeInTheDocument();
    expect(flowJson).toHaveBeenCalledWith(
      '/api/projects/proj-1/interview-check-sample/hand-code',
      expect.objectContaining({ method: 'POST' })
    );
  });

  it('Change codes posts the edited labels', async () => {
    flowJson
      .mockResolvedValueOnce({
        sample_id: 's1',
        sample_size: 1,
        passages: [
          {
            passage_key: 'a:1',
            text: 'Service was slow.',
            ai_codes: ['Service'],
            confidence: 0.4,
          },
        ],
      })
      .mockResolvedValueOnce({
        ok: true,
        checked_count: 1,
        kappa: 0,
        exact_match_pct: 0,
        by_code: [],
      });

    render(<InterviewCheckSample projectId="p" open />);
    await waitFor(() => screen.getByText(/Service was slow/i));
    fireEvent.click(screen.getByText(/Change codes/i));
    fireEvent.click(screen.getByTestId('interview-check-save-change'));
    await waitFor(() => {
      expect(flowJson).toHaveBeenCalledWith(
        '/api/projects/p/interview-check-sample/hand-code',
        expect.objectContaining({
          body: expect.stringContaining('"decision":"change"'),
        })
      );
    });
  });

  it('shows κ not defined when agreement band says only one code', async () => {
    // Fails if (C11): single-code sample still shows κ 1.00 · good enough to report.
    flowJson
      .mockResolvedValueOnce({
        sample_id: 's-one',
        sample_size: 2,
        passages: [
          {
            passage_key: 'a:1',
            text: 'The room felt calm.',
            ai_codes: ['Atmosphere'],
            confidence: 0.4,
          },
          {
            passage_key: 'b:2',
            text: 'Seating was quiet.',
            ai_codes: ['Atmosphere'],
            confidence: 0.55,
          },
        ],
      })
      .mockResolvedValueOnce({
        ok: true,
        checked_count: 2,
        sample_size: 2,
        kappa: null,
        exact_match_pct: 100,
        band: 'κ not defined: only one code in the sample',
        summary: 'κ not defined: only one code in the sample · 100% exact match',
        by_code: [{ label: 'Atmosphere', kappa: null, note: 'κ not defined' }],
      });

    render(<InterviewCheckSample projectId="proj-kappa" open />);
    await waitFor(() => screen.getByText(/room felt calm/i));
    fireEvent.click(screen.getByTestId('interview-check-agree'));
    await waitFor(() => {
      expect(screen.getByTestId('interview-check-kappa')).toHaveTextContent('κ not defined');
    });
    expect(screen.getByTestId('interview-check-band')).toHaveTextContent(
      /only one code in the sample/i
    );
    expect(screen.queryByText(/good enough to report/i)).not.toBeInTheDocument();
  });

  it('renders progress for three synthetic sample sizes', async () => {
    for (const size of [1, 3, 5]) {
      flowJson.mockReset();
      flowJson.mockResolvedValue({
        sample_id: `s-${size}`,
        sample_size: size,
        passages: Array.from({ length: size }, (_, i) => ({
          passage_key: `x:${i}`,
          text: `Passage wording ${i} about billing.`,
          ai_codes: ['Bill trust'],
          confidence: 0.5 + i * 0.05,
        })),
      });
      const { unmount } = render(<InterviewCheckSample projectId="p" open />);
      await waitFor(() => {
        expect(screen.getByTestId('interview-check-progress')).toHaveTextContent(
          `0 of ${size} checked`
        );
      });
      unmount();
    }
  });
});
