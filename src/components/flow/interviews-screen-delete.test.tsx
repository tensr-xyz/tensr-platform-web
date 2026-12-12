/**
 * @jest-environment jsdom
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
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

describe('InterviewsScreen delete entry (I13 / C22)', () => {
  beforeEach(() => {
    flowJson.mockReset();
    flowFetch.mockReset();
  });

  it('opens the delete dialog from the transcript side actions', async () => {
    flowJson.mockImplementation(async (path: string) => {
      const url = String(path);
      if (url.endsWith('/interviews')) {
        return {
          interviews: [
            {
              id: 'iv-a',
              filename: 'p05_tom.txt',
              passage_count: 2,
              passages_index: [
                { passage_id: 'p1', speaker: 'Tom', start: '0:01' },
                { passage_id: 'p2', speaker: 'Host', start: '0:05' },
              ],
              codes: [{ passage_id: 'p1', code: 'Price' }],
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
              speaker: 'Tom',
              start: '0:01',
              text: 'The bill was unclear.',
            },
          ],
        };
      }
      if (url.includes('/passages/')) {
        return {
          passage: {
            passage_id: 'p1',
            speaker: 'Tom',
            start: '0:01',
            text: 'The bill was unclear.',
          },
        };
      }
      if (url.includes('/delete-preview')) {
        return {
          title: "Delete P05 · Tom's interview?",
          confirm_token: 'P05',
          remaining_count: 0,
          impact: [{ label: 'Counts and grid', effect: 'recounted on 0', tone: 'warn' }],
          warning: "This can't be undone.",
        };
      }
      if (url.includes('/summary')) {
        return { summary: null };
      }
      if (url.includes('/interview-grids') || url.includes('/interview-content-report')) {
        return { grids: [], reports: [] };
      }
      return {};
    });

    render(<InterviewsScreen projectId="proj-del" />);

    await waitFor(() => {
      expect(screen.getByTestId('interview-grid-y')).toHaveTextContent('y = 1');
    });

    const open = await screen.findByTestId('delete-interview-toolbar');
    expect(open).toHaveAttribute('title', 'Delete interview');
    fireEvent.click(open);

    await waitFor(() => {
      expect(screen.getByTestId('delete-interview-dialog')).toBeInTheDocument();
      expect(screen.getByText(/recounted on 0/)).toBeInTheDocument();
    });
  });
});
