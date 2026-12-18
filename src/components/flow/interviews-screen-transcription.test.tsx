/**
 * @jest-environment jsdom
 */
import { render, screen, waitFor } from '@testing-library/react';
import { InterviewsScreen } from './interviews-screen';

const flowJson = jest.fn();
const flowFetch = jest.fn();

jest.mock('@/lib/flow-api', () => ({
  flowJson: (...args: unknown[]) => flowJson(...args),
  flowFetch: (...args: unknown[]) => flowFetch(...args),
}));

jest.mock('next/link', () => {
  return ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  );
});

describe('InterviewsScreen transcription progress (TEN-302 C5)', () => {
  beforeEach(() => {
    flowJson.mockReset();
    flowFetch.mockReset();
  });

  it('shows Ready when the interview finishes even if the job stays on Translate 92%', async () => {
    let interviewReady = false;
    flowJson.mockImplementation(async (path: string) => {
      const url = String(path);
      if (url.endsWith('/interviews') || url.includes('/interviews?')) {
        return {
          interviews: [
            {
              id: 'iv-pair',
              filename: 'pair_session.mp4',
              status: interviewReady ? 'ready' : 'transcribing',
              transcription_job_id: 'job-1',
              passage_count: interviewReady ? 4 : 0,
              passages_index: interviewReady
                ? [{ passage_id: 'p1', speaker: 'Quinn', start: '0:01' }]
                : [],
              language: 'en',
              speakers_found: interviewReady ? 2 : undefined,
            },
          ],
          themes: [],
          count_label: '1 of 1 interviews',
          interview_count: 1,
          y: 1,
        };
      }
      if (url.includes('/transcription')) {
        return {
          job_id: 'job-1',
          status: 'running',
          phase: 'translate',
          progress_pct: 92,
          message: 'Translate to English',
          region: 'EU',
          speakers_found: 2,
          stages: [
            { id: 'uploaded', label: 'Uploaded', done: true },
            { id: 'transcribe', label: 'Transcribe', done: true },
            { id: 'translate', label: 'Translate to English', done: true },
          ],
        };
      }
      if (/\/passages$/.test(url) || url.endsWith('/passages')) {
        return {
          passages: interviewReady
            ? [{ passage_id: 'p1', speaker: 'Quinn', start: '0:01', text: 'The queue was long.' }]
            : [],
        };
      }
      if (url.includes('/passages/')) {
        return {
          passage: {
            passage_id: 'p1',
            speaker: 'Quinn',
            start: '0:01',
            text: 'The queue was long.',
          },
        };
      }
      if (url.includes('/summary')) return { summary: null };
      if (url.includes('/interview-grids') || url.includes('/interview-content-report')) {
        return { grids: [], reports: [] };
      }
      return {};
    });

    render(<InterviewsScreen projectId="proj-tx" />);

    expect(await screen.findByTestId('interviews-tx-progress')).toHaveTextContent(
      'Translating 92%'
    );

    interviewReady = true;
    await waitFor(
      () => {
        expect(screen.getByTestId('interviews-tx-progress')).toHaveTextContent('Ready');
      },
      { timeout: 4000 }
    );
  });
});
