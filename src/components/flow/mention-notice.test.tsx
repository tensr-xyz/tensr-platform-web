import { render, screen, waitFor } from '@testing-library/react';
import { MentionNoticeHost } from './mention-notice';

const notify = jest.fn();

jest.mock('@/lib/flow-api', () => ({
  flowJson: jest.fn(async () => ({
    mentions: [
      {
        report_id: 'run-1',
        comment_id: 'c1',
        author_name: 'Ada',
        text: '@Bea check this base',
        created_at: '2026-12-17T21:40:00Z',
      },
    ],
  })),
}));

jest.mock('@/lib/comment-mentions', () => {
  const actual = jest.requireActual(
    '@/lib/comment-mentions'
  ) as typeof import('@/lib/comment-mentions');
  return {
    ...actual,
    notifyMentionReceived: (...args: unknown[]) => notify(...args),
  };
});

describe('MentionNoticeHost', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    notify.mockClear();
  });

  it('notifies the mentioned member', async () => {
    render(<MentionNoticeHost />);
    await waitFor(() => expect(notify).toHaveBeenCalled());
    expect(notify.mock.calls[0]?.[0]).toMatchObject({
      authorName: 'Ada',
      text: '@Bea check this base',
    });
  });

  it('shows the mention on screen while the tab is open', async () => {
    render(<MentionNoticeHost />);
    expect(await screen.findByRole('status')).toHaveTextContent('Ada mentioned you');
  });
});
