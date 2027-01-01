/**
 * @jest-environment jsdom
 *
 * TEN-302 C6: the open interview heading, transcript editor title, Word, Copy,
 * SRT, and summary must use the P-code. The French fixture stem p11_amelie_fr
 * contains the given name, so a filename title fails this case.
 */
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { InterviewsScreen } from './interviews-screen';

const flowJson = jest.fn();
const flowFetch = jest.fn();

jest.mock('@/lib/flow-api', () => ({
  flowJson: (...args: unknown[]) => flowJson(...args),
  flowFetch: (...args: unknown[]) => flowFetch(...args),
}));

jest.mock('@/lib/save-blob', () => ({
  saveBlobFile: jest.fn(),
}));

jest.mock('next/link', () => {
  return ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  );
});

const NEEDLES = [
  'p11_amelie_fr',
  'pair_session',
  'amelie',
  'amélie',
  'martin',
  'quinn',
  'ellis',
  'sarah',
];

function rendered(): string {
  return document.body.textContent || '';
}

function assertNoFixtureNames(where: string) {
  const blob = rendered().toLowerCase();
  for (const needle of NEEDLES) {
    expect(blob.includes(needle)).toBe(false);
    if (blob.includes(needle)) {
      throw new Error(`${where} still shows ${needle}`);
    }
  }
}

describe('InterviewsScreen C6 names', () => {
  beforeEach(() => {
    flowJson.mockReset();
    flowFetch.mockReset();
    Object.assign(navigator, {
      clipboard: { writeText: jest.fn(async () => undefined) },
    });
    Object.assign(global, {
      fetch: jest.fn(async () => ({
        ok: true,
        blob: async () => new Blob(['docx']),
        text: async () => 'P11: Le goût doit être stable.\n',
      })),
    });
    flowFetch.mockResolvedValue({
      ok: true,
      text: async () => 'P11: Le goût doit être stable.\n',
    });
    flowJson.mockImplementation(async (path: string, init?: RequestInit) => {
      const url = String(path);
      if (url.endsWith('/interviews') || url.includes('/interviews?')) {
        return {
          interviews: [
            {
              id: 'iv-fr',
              filename: 'p11_amelie_fr.docx',
              display_label: 'P11',
              pseudonym: 'P11',
              status: 'ready',
              passage_count: 1,
              passages_index: [{ passage_id: 'p1', speaker: 'P11', start: '0:01' }],
              language: 'fr',
            },
            {
              id: 'iv-pair',
              filename: 'pair_session.mp4',
              display_label: 'P01',
              pseudonym: 'P01',
              status: 'ready',
              passage_count: 1,
              passages_index: [{ passage_id: 'p2', speaker: 'P01', start: '0:08' }],
              language: 'en',
            },
          ],
          themes: [],
          count_label: '2 of 2 interviews',
          interview_count: 2,
          y: 1,
        };
      }
      if (/\/passages$/.test(url) || url.endsWith('/passages')) {
        if (url.includes('iv-pair')) {
          return {
            passages: [
              {
                passage_id: 'p2',
                speaker: 'P01',
                start: '0:08',
                text: 'I pre-order when I can.',
              },
            ],
          };
        }
        return {
          passages: [
            {
              passage_id: 'p1',
              speaker: 'P11',
              start: '0:01',
              text: 'Le goût doit être stable.',
              text_en: 'The taste has to stay stable.',
            },
          ],
        };
      }
      if (url.includes('/summary')) {
        const body = JSON.parse(String(init?.body || '{}')) as { interview_label?: string };
        return {
          summary: {
            label: body.interview_label,
            eyebrow: `${body.interview_label || 'Interview'} · by guide section`,
            lead: 'The taste has to stay stable.',
            sections: [],
          },
        };
      }
      if (url.endsWith('/editor')) {
        const pair = url.includes('iv-pair');
        return {
          codes: [],
          highlights: [],
          scrub: { duration_seconds: 12, segments: [] },
          speakers: ['Interviewer', pair ? 'P01' : 'P11'],
        };
      }
      if (url.includes('/quality')) {
        return { low_confidence_words: [], low_confidence_count: 0, corrections: [] };
      }
      if (url.includes('/interview-grids') || url.includes('/interview-content-report')) {
        return { grids: [], reports: [] };
      }
      if (url.includes('/interview-privacy')) {
        return {
          settings: { pseudonyms_in_reports_exports: true },
          participants: [{ pseudonym: 'P11', display: 'P11', role: 'participant' }],
          redaction_count: 1,
        };
      }
      if (url.includes('/export/') || url.includes('/jobs/')) {
        return {
          job_id: 'job-export',
          status: 'complete',
          download_url: 'https://files.test/export',
          filename: 'P11.docx',
        };
      }
      return {};
    });
  });

  it('titles the open interview, editor, Word, Copy, SRT, and summary with the P-code', async () => {
    render(<InterviewsScreen projectId="proj-c6" />);

    expect(await screen.findByText(/01 · P11/)).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/^P11$/);
    });
    expect(screen.getByRole('heading', { level: 1 })).not.toHaveTextContent(/p11_amelie_fr/i);
    fireEvent.click(screen.getByRole('button', { name: 'Evidence' }));
    await waitFor(() => {
      expect(screen.getByTestId('interview-summary-panel')).toHaveTextContent('P11');
    });
    expect(screen.getByTestId('interview-summary-panel')).not.toHaveTextContent(/p11_amelie_fr/i);
    assertNoFixtureNames('open interview');

    const summaryCall = flowJson.mock.calls.find(call => String(call[0]).includes('/summary'));
    expect(summaryCall).toBeTruthy();
    const summaryBody = JSON.parse(
      String((summaryCall?.[1] as RequestInit | undefined)?.body || '{}')
    ) as {
      interview_label?: string;
    };
    expect(summaryBody.interview_label).toBe('P11');

    fireEvent.click(await screen.findByTestId('open-transcript-editor'));
    const title = await screen.findByText('P11', { selector: '.tx-editor-toolbar-title' });
    expect(title).toHaveTextContent(/^P11$/);
    expect(screen.queryByText('p11_amelie_fr')).toBeNull();

    fireEvent.click(screen.getByText('Word with timestamps'));
    await waitFor(() => {
      expect(flowJson).toHaveBeenCalledWith('/api/projects/proj-c6/interviews/iv-fr/export/docx');
    });

    fireEvent.click(screen.getByText('.srt'));
    await waitFor(() => {
      expect(flowJson).toHaveBeenCalledWith('/api/projects/proj-c6/interviews/iv-fr/export/srt');
    });

    fireEvent.click(within(screen.getByTestId('tx-editor-export')).getByText('Summary'));
    await waitFor(() => {
      expect(flowJson).toHaveBeenCalledWith(
        '/api/projects/proj-c6/interviews/iv-fr/export/summary'
      );
    });

    fireEvent.click(screen.getByText('Copy'));
    await waitFor(() => {
      expect(flowJson).toHaveBeenCalledWith('/api/projects/proj-c6/interviews/iv-fr/export/copy');
    });
    const copied = String((navigator.clipboard.writeText as jest.Mock).mock.calls[0]?.[0] || '');
    expect(copied.toLowerCase()).not.toMatch(/amelie|p11_amelie_fr|sarah|quinn/);
    assertNoFixtureNames('editor');

    fireEvent.click(screen.getByText('← Interviews'));
    fireEvent.click(await screen.findByText(/02 · P01/));
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/^P01$/);
    });
    expect(screen.getByRole('heading', { level: 1 })).not.toHaveTextContent(/pair_session/i);
    fireEvent.click(screen.getByRole('button', { name: 'Evidence' }));
    await waitFor(() => {
      expect(screen.getByTestId('interview-summary-panel')).toHaveTextContent('P01');
    });
    fireEvent.click(await screen.findByTestId('open-transcript-editor'));
    expect(
      await screen.findByText('P01', { selector: '.tx-editor-toolbar-title' })
    ).toHaveTextContent(/^P01$/);
    fireEvent.click(
      within(screen.getByTestId('tx-editor-export')).getByText('Word with timestamps')
    );
    await waitFor(() => {
      expect(flowJson).toHaveBeenCalledWith('/api/projects/proj-c6/interviews/iv-pair/export/docx');
    });
    assertNoFixtureNames('pair interview');
  });
});
