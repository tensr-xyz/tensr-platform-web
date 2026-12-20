/**
 * @jest-environment jsdom
 *
 * TEN-302 C6: after transcription the Interviews view must not show a real name
 * from the file stem. QA saw the French interview opened from the list; the
 * heading used the filename, which still carries the given name.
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

describe('InterviewsScreen C6 names', () => {
  beforeEach(() => {
    flowJson.mockReset();
    flowFetch.mockReset();
  });

  it('shows the P-code, not the given name inside the filename', async () => {
    flowJson.mockImplementation(async (path: string) => {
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
          ],
          themes: [],
          count_label: '1 of 1 interviews',
          interview_count: 1,
          y: 1,
        };
      }
      if (/\/passages$/.test(url) || url.endsWith('/passages')) {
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
      if (url.includes('/summary')) return { summary: null };
      if (url.includes('/interview-grids') || url.includes('/interview-content-report')) {
        return { grids: [], reports: [] };
      }
      if (url.includes('/interview-privacy')) {
        return {
          settings: { pseudonyms_in_reports_exports: true },
          participants: [
            {
              real_name: 'Amélie Martin',
              pseudonym: 'P11',
              display: 'P11',
              role: 'participant',
            },
          ],
          redaction_count: 1,
        };
      }
      return {};
    });

    render(<InterviewsScreen projectId="proj-c6" />);

    expect(await screen.findByText(/01 · P11/)).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('P11');
    });
    expect(await screen.findByTestId('interviews-privacy-pseudonym-list')).toHaveTextContent('P11');
    expect(screen.queryByText(/amelie/i)).toBeNull();
    expect(screen.queryByText(/Amélie/)).toBeNull();
  });
});
